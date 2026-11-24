import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { RegistrationStatus, Role } from '@prisma/client';
import type {
  AdminUserListItem,
  AdminUserDetail,
  AdminUserCartItem,
  Country,
  OrderListItem,
  RegistrationStatus as SharedRegistrationStatus,
} from '@zarify/shared-types';
import { OrderStatus, PaymentStatus } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { StaffScopeService, regionOf } from '../access/staff-scope.service';
import { CHAT_SESSIONS, type ChatSessions } from '../chat/chat-sessions';
import { derivePaymentState } from '../payments/payment-state';
import type { JwtUser } from '../auth/decorators/current-user.decorator';
import { ReviewRegistrationDto, SetBlockedDto } from './dto/users.dto';

/**
 * Who may block, unblock or reset whom. Managers handle buyers; only the owner
 * handles managers; nobody acts on the owner or on themselves. Without this a
 * manager could lock the owner out or take over the owner's account through a
 * password reset.
 */
function mayManage(actor: JwtUser, target: { id: string; role: string }): boolean {
  if (actor.sub === target.id) return false;
  if (target.role === 'BUYER') return actor.role === 'MANAGER' || actor.role === 'OWNER';
  if (target.role === 'MANAGER') return actor.role === 'OWNER';
  return false;
}

/** The admin contract calls a legal entity COMPANY; the database says LEGAL. */
function adminAccountType(accountType: string): AdminUserListItem['accountType'] {
  return accountType === 'LEGAL' ? 'COMPANY' : 'INDIVIDUAL';
}

const ADMIN_USER_SELECT = {
  id: true,
  email: true,
  role: true,
  accountType: true,
  fullName: true,
  companyName: true,
  phone: true,
  inn: true,
  isBlocked: true,
  registrationStatus: true,
  createdAt: true,
  country: true,
  addresses: { where: { isPrimary: true }, select: { country: true }, take: 1 },
} as const;

const REGISTRATION_STATUSES = new Set<string>(Object.values(RegistrationStatus));

/**
 * Buyers as the admin panel sees them. Managers work with the buyers of their
 * countries (StaffScopeService); anyone else is "not found" to them, so a
 * guessed id reveals nothing. The owner sees everyone.
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly scope: StaffScopeService,
    @Inject(CHAT_SESSIONS) private readonly sessions: ChatSessions,
  ) {}

  /**
   * The target user, if the actor may change their account: 403 for the wrong
   * role, 404 when the manager cannot see them, 403 when they see the buyer
   * only through an order (changing an account takes the buyer's region).
   */
  private async managedUser(actor: JwtUser, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!mayManage(actor, user)) {
      throw new ForbiddenException('You cannot manage this account');
    }
    // Erased by its owner: nothing left to block, unblock or reset.
    if (user.deletedAt) throw new ConflictException('This account was deleted by its owner');
    await this.assertCanChange(actor, user);
    return user;
  }

  private async assertCanChange(actor: JwtUser, user: { id: string; role: string }): Promise<void> {
    if (actor.role === Role.OWNER) return;
    if (!(await this.canOpen(actor, user))) throw new NotFoundException('User not found');
    const scope = await this.scope.scopeOf(actor);
    if (!(await this.scope.coversBuyerRegion(scope, user.id))) {
      throw new ForbiddenException("Only the managers of the buyer's country can change this account");
    }
  }

  /** 404 unless the actor may open this user. */
  private async visibleUser(actor: JwtUser, userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });
    if (!user || !(await this.canOpen(actor, user))) throw new NotFoundException('User not found');
  }

  /** The owner opens anyone; a manager the buyers of their countries, never other staff. */
  private async canOpen(actor: JwtUser, user: { id: string; role: string }): Promise<boolean> {
    if (actor.role === Role.OWNER) return true;
    if (user.role !== Role.BUYER) return false;
    return this.scope.canSeeBuyer(await this.scope.scopeOf(actor), user.id);
  }

  async findBuyers(actor: JwtUser): Promise<AdminUserListItem[]> {
    const scope = await this.scope.scopeOf(actor);
    const rows = await this.prisma.user.findMany({
      where: this.scope.buyerWhere(scope),
      select: {
        ...ADMIN_USER_SELECT,
        // A manager's totals count the orders of their countries only.
        orders: { where: this.scope.orderWhere(scope), select: { total: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((u) => ({
      id: u.id,
      email: u.email,
      role: u.role as AdminUserListItem['role'],
      accountType: adminAccountType(u.accountType),
      fullName: u.fullName,
      companyName: u.companyName,
      phone: u.phone,
      inn: u.inn,
      isBlocked: u.isBlocked,
      registrationStatus: u.registrationStatus as SharedRegistrationStatus,
      createdAt: u.createdAt.toISOString(),
      ordersCount: u.orders.length,
      ordersTotal: u.orders.reduce((sum, o) => sum + Number(o.total), 0),
      region: regionOf(u) as Country | null,
    }));
  }

  /**
   * Registrations for the caller’s countries. Default filter is PENDING so the
   * admin queue shows work to do; pass status=ALL for every buyer in scope.
   */
  async findRegistrations(actor: JwtUser, statusRaw?: string): Promise<AdminUserListItem[]> {
    const scope = await this.scope.scopeOf(actor);
    const statusFilter =
      !statusRaw || statusRaw === 'PENDING'
        ? RegistrationStatus.PENDING
        : statusRaw === 'ALL'
          ? undefined
          : REGISTRATION_STATUSES.has(statusRaw)
            ? (statusRaw as RegistrationStatus)
            : (() => {
                throw new BadRequestException('Unknown registration status filter');
              })();

    const rows = await this.prisma.user.findMany({
      where: {
        ...this.scope.buyerWhere(scope),
        ...(statusFilter ? { registrationStatus: statusFilter } : {}),
      },
      select: {
        ...ADMIN_USER_SELECT,
        orders: { where: this.scope.orderWhere(scope), select: { total: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((u) => ({
      id: u.id,
      email: u.email,
      role: u.role as AdminUserListItem['role'],
      accountType: adminAccountType(u.accountType),
      fullName: u.fullName,
      companyName: u.companyName,
      phone: u.phone,
      inn: u.inn,
      isBlocked: u.isBlocked,
      registrationStatus: u.registrationStatus as SharedRegistrationStatus,
      createdAt: u.createdAt.toISOString(),
      ordersCount: u.orders.length,
      ordersTotal: u.orders.reduce((sum, o) => sum + Number(o.total), 0),
      region: regionOf(u) as Country | null,
    }));
  }

  /**
   * Approve / reject / request resubmit. Managers only for buyers in their
   * country; owner for any. Always revokes tokens so a previously approved
   * buyer cannot keep a session after REJECT / RESUBMIT.
   */
  async reviewRegistration(
    actor: JwtUser,
    userId: string,
    dto: ReviewRegistrationDto,
  ): Promise<{
    id: string;
    registrationStatus: SharedRegistrationStatus;
    registrationNote: string | null;
    registrationReviewedAt: string | null;
  }> {
    const target = await this.managedUser(actor, userId);
    if (target.role !== Role.BUYER) {
      throw new BadRequestException('Only buyer registrations can be reviewed');
    }

    const note = dto.note?.trim() || null;
    let next: RegistrationStatus;
    if (dto.action === 'APPROVE') {
      next = RegistrationStatus.APPROVED;
    } else if (dto.action === 'REJECT') {
      next = RegistrationStatus.REJECTED;
    } else {
      next = RegistrationStatus.RESUBMIT_REQUIRED;
    }

    if ((dto.action === 'REJECT' || dto.action === 'REQUEST_RESUBMIT') && !note) {
      // Soft requirement: note helps the buyer; allow empty but log.
      this.logger.warn(`Registration ${dto.action} without note for user ${userId} by ${actor.sub}`);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        registrationStatus: next,
        registrationNote: note,
        registrationReviewedAt: new Date(),
        registrationReviewedById: actor.sub,
      },
      select: {
        id: true,
        registrationStatus: true,
        registrationNote: true,
        registrationReviewedAt: true,
      },
    });

    if (next !== RegistrationStatus.APPROVED) {
      await this.redis.revokeAccessTokens(userId);
      await this.redis.deleteAllRefreshTokens(userId);
      this.sessions.endSessions(userId);
    }

    this.logger.log(
      `${actor.role} ${actor.sub} ${dto.action} registration of ${userId} → ${next}`,
    );

    return {
      id: updated.id,
      registrationStatus: updated.registrationStatus as SharedRegistrationStatus,
      registrationNote: updated.registrationNote,
      registrationReviewedAt: updated.registrationReviewedAt?.toISOString() ?? null,
    };
  }

  async setBlocked(
    actor: JwtUser,
    userId: string,
    dto: SetBlockedDto,
  ): Promise<{ id: string; isBlocked: boolean }> {
    await this.managedUser(actor, userId);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { isBlocked: dto.isBlocked },
      select: { id: true, isBlocked: true },
    });
    // A blocked user's open sessions end now, not when their tokens expire:
    // access and refresh tokens and live chat sockets alike.
    if (dto.isBlocked) {
      await this.redis.revokeAccessTokens(userId);
      await this.redis.deleteAllRefreshTokens(userId);
      this.sessions.endSessions(userId);
    }
    this.logger.log(`${actor.role} ${actor.sub} ${dto.isBlocked ? 'blocked' : 'unblocked'} user ${userId}`);
    return updated;
  }

  async getUserDetail(actor: JwtUser, userId: string): Promise<AdminUserDetail> {
    await this.visibleUser(actor, userId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        accountType: true,
        fullName: true,
        companyName: true,
        legalName: true,
        phone: true,
        inn: true,
        kpp: true,
        country: true,
        ogrn: true,
        legalAddress: true,
        companyStatus: true,
        companySource: true,
        companyVerifiedAt: true,
        isBlocked: true,
        registrationStatus: true,
        registrationNote: true,
        registrationReviewedAt: true,
        deletedAt: true,
        createdAt: true,
        language: true,
        currency: true,
        shopPhotos: {
          select: { id: true, url: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
        addresses: {
          select: {
            id: true,
            country: true,
            city: true,
            street: true,
            building: true,
            apartment: true,
            zipCode: true,
            label: true,
            isPrimary: true,
            latitude: true,
            longitude: true,
          },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const deleted = user.deletedAt != null;
    return {
      id: user.id,
      // An erased account's placeholder address means nothing to staff.
      email: deleted ? '' : user.email,
      role: user.role as AdminUserDetail['role'],
      deletedAt: user.deletedAt?.toISOString() ?? null,
      accountType: adminAccountType(user.accountType),
      fullName: user.fullName,
      companyName: user.companyName,
      legalName: user.legalName,
      phone: user.phone,
      inn: user.inn,
      kpp: user.kpp,
      country: (user.country as AdminUserDetail['country']) ?? null,
      ogrn: user.ogrn,
      legalAddress: user.legalAddress,
      companyStatus: user.companyStatus as AdminUserDetail['companyStatus'],
      companySource: user.companySource as AdminUserDetail['companySource'],
      companyVerifiedAt: user.companyVerifiedAt?.toISOString() ?? null,
      isBlocked: user.isBlocked,
      registrationStatus: user.registrationStatus as SharedRegistrationStatus,
      registrationNote: user.registrationNote,
      registrationReviewedAt: user.registrationReviewedAt?.toISOString() ?? null,
      shopPhotos: user.shopPhotos.map((p) => ({
        id: p.id,
        url: p.url,
        sortOrder: p.sortOrder,
      })),
      createdAt: user.createdAt.toISOString(),
      language: user.language,
      currency: user.currency,
      addresses: user.addresses.map((a) => ({
        id: a.id,
        country: a.country,
        city: a.city,
        street: a.street,
        building: a.building,
        apartment: a.apartment,
        zipCode: a.zipCode,
        label: a.label,
        isPrimary: a.isPrimary,
        latitude: a.latitude,
        longitude: a.longitude,
      })),
    };
  }

  async getUserCart(actor: JwtUser, userId: string): Promise<AdminUserCartItem[]> {
    await this.visibleUser(actor, userId);

    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      select: {
        id: true,
        productId: true,
        variantId: true,
        quantity: true,
        product: { select: { name: true, sku: true, basePrice: true } },
        variant: { select: { sku: true, priceOverride: true, thumbnailUrl: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return items.map((item) => {
      const unitPrice = Number(item.variant?.priceOverride ?? item.product.basePrice);
      return {
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        productSku: item.variant?.sku ?? item.product.sku,
        variantId: item.variantId,
        variantLabel: null,
        thumbnailUrl: item.variant?.thumbnailUrl ?? null,
        quantity: item.quantity,
        unitPrice,
        total: unitPrice * item.quantity,
      };
    });
  }

  /** The buyer's orders; a manager sees those delivered to their countries. */
  async getUserOrders(actor: JwtUser, userId: string): Promise<OrderListItem[]> {
    await this.visibleUser(actor, userId);
    const scope = await this.scope.scopeOf(actor);

    const orders = await this.prisma.order.findMany({
      where: { userId, ...this.scope.orderWhere(scope) },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        total: true,
        createdAt: true,
        depositAmount: true,
        finalTotal: true,
        paidAmount: true,
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((o) => {
      const money = derivePaymentState(o);
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status as OrderStatus,
        paymentStatus: o.paymentStatus as PaymentStatus,
        paymentStage: money.stage,
        amountDue: Number(money.amountDue.toFixed(2)),
        total: Number(o.total),
        createdAt: o.createdAt.toISOString(),
        itemCount: o._count.items,
      };
    });
  }

  async setAddressCoordinates(
    actor: JwtUser,
    addressId: string,
    latitude: number | null,
    longitude: number | null,
  ): Promise<void> {
    const address = await this.prisma.address.findUnique({
      where: { id: addressId },
      select: { user: { select: { id: true, role: true } } },
    });
    if (!address || !(await this.canOpen(actor, address.user))) {
      throw new NotFoundException('Address not found');
    }
    await this.assertCanChange(actor, address.user);
    await this.prisma.address.update({
      where: { id: addressId },
      data: { latitude, longitude },
    });
  }

  async resetPassword(actor: JwtUser, userId: string): Promise<{ message: string }> {
    await this.managedUser(actor, userId);

    // Generate a random temporary password and hash it
    const { randomBytes } = await import('crypto');
    const { hash } = await import('bcrypt');
    const tempPassword = randomBytes(6).toString('hex'); // 12 hex chars
    const hashed = await hash(tempPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashed },
    });
    // Whoever held the old password must not keep a live session.
    await this.redis.revokeAccessTokens(userId);
    await this.redis.deleteAllRefreshTokens(userId);
    this.sessions.endSessions(userId);
    this.logger.log(`${actor.role} ${actor.sub} reset the password of user ${userId}`);

    // In production wire this to an email service; for now return the temp
    // password so the admin can relay it manually.
    return { message: `Temporary password set: ${tempPassword}` };
  }
}
