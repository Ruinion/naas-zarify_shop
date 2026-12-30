import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AccountType,
  OrderStatus,
  PaymentTxStatus,
  Prisma,
  RegistrationStatus,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import {
  ACCOUNT_DELETION_CODES,
  FINAL_ORDER_STATUSES,
  type RegistrationCancelledResponse,
  type RegistrationErrorCode,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { StorageService } from '../storage/storage.service';
import { LOGIN_RATE_LIMIT, loginRateLimitKey } from '../auth/login-rate-limit';
import { isPendingShopPhotoKey } from '../auth/shop-photos-pending';
import { CHAT_SESSIONS, type ChatSessions } from '../chat/chat-sessions';
import { derivePaymentState } from '../payments/payment-state';

// A wrong password is the only thing standing between a stolen session and a
// deleted account: few tries, then a pause.
const DELETE_RATE_LIMIT = { maxAttempts: 5, windowSeconds: 15 * 60 };
// The unusable password of an erased account: a random secret nobody holds.
const PLACEHOLDER_BCRYPT_ROUNDS = 10;

const FINAL_STATUSES: readonly string[] = FINAL_ORDER_STATUSES;

export interface AccountDeleted {
  deleted: true;
  /** Past orders kept for accounting (no longer linked to any personal data). */
  ordersKept: number;
}

/** The account to erase, as both entry points load it. */
interface ErasableAccount {
  id: string;
  accountType: AccountType;
  avatarUrl: string | null;
}

/** A refusal the clients translate: the body carries `code` (ACCOUNT_DELETION_CODES, REGISTRATION_ERRORS). */
function refusal(status: HttpStatus, code: string, message: string, extra: Record<string, unknown> = {}) {
  const body = { statusCode: status, message, code, ...extra };
  if (status === HttpStatus.FORBIDDEN) return new ForbiddenException(body);
  if (status === HttpStatus.CONFLICT) return new ConflictException(body);
  return new BadRequestException(body);
}

/**
 * A buyer deletes their own account (App Store 5.1.1(v), Google Play, 152-ФЗ
 * withdrawal of consent). Everything personal goes: profile, shop photos,
 * addresses, cart, chat, notifications, sessions. An applicant who is not
 * approved yet has no session and does the same by cancelling the registration.
 *
 * - No orders: the user row is deleted outright.
 * - Past orders (all delivered or cancelled): orders must keep a buyer for
 *   accounting, so the row stays with the personal data erased, an unusable
 *   email and password, and `deletedAt` set; a business account keeps its
 *   requisites (company name, tax numbers, legal address), which accounting law
 *   requires for its deals.
 * - Orders in progress refuse the deletion: the buyer still needs to be
 *   reachable until they are delivered or cancelled.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
    @Inject(CHAT_SESSIONS) private readonly sessions: ChatSessions,
  ) {}

  async deleteOwnAccount(userId: string, password: string): Promise<AccountDeleted> {
    await this.limitAttempts(`ratelimit:account-delete:${userId}`, DELETE_RATE_LIMIT);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, password: true, accountType: true, deletedAt: true, avatarUrl: true },
    });
    if (!user || user.deletedAt) throw new NotFoundException('Account not found');
    if (user.role !== Role.BUYER) {
      throw refusal(HttpStatus.FORBIDDEN, ACCOUNT_DELETION_CODES.STAFF_ACCOUNT, 'Staff accounts are removed by the owner');
    }
    // 400, not 401: a 401 would make the clients try to refresh the session.
    if (!(await bcrypt.compare(password, user.password))) {
      throw refusal(HttpStatus.BAD_REQUEST, ACCOUNT_DELETION_CODES.WRONG_PASSWORD, 'The password is incorrect');
    }

    const ordersKept = await this.erase(user);
    return { deleted: true, ordersKept };
  }

  /**
   * An applicant withdraws a registration that is not approved: waiting, sent
   * back for new photos, or rejected. They cannot sign in, so email and
   * password identify them, as in /auth/resubmit. The email and the phone
   * become free for a new registration.
   */
  async cancelRegistration(emailRaw: string, password: string): Promise<RegistrationCancelledResponse> {
    const email = emailRaw.trim().toLowerCase();
    await this.limitAttempts(loginRateLimitKey(email), LOGIN_RATE_LIMIT);

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        role: true,
        password: true,
        accountType: true,
        deletedAt: true,
        avatarUrl: true,
        isBlocked: true,
        registrationStatus: true,
      },
    });
    // One answer for every miss, so nobody learns which emails are registered.
    if (
      !user ||
      user.deletedAt ||
      user.role !== Role.BUYER ||
      !(await bcrypt.compare(password, user.password))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.isBlocked) throw new ForbiddenException('Account is blocked');
    if (user.registrationStatus === RegistrationStatus.APPROVED) {
      const code: RegistrationErrorCode = 'CANCEL_NOT_ALLOWED';
      throw refusal(HttpStatus.BAD_REQUEST, code, 'The registration is approved: sign in to delete the account');
    }

    await this.erase(user);
    this.logger.log(`Registration cancelled by the applicant: ${user.id} (was ${user.registrationStatus})`);
    return { status: 'CANCELLED' };
  }

  /**
   * Erases an account whose owner has just proved it is theirs. Returns how
   * many past orders were kept for accounting; unfinished ones refuse it.
   */
  private async erase(user: ErasableAccount): Promise<number> {
    const userId = user.id;
    // Prepared outside the transaction: hashing is slow and holds no lock.
    const placeholderPassword = await bcrypt.hash(randomBytes(32).toString('hex'), PLACEHOLDER_BCRYPT_ROUNDS);

    const { ordersKept, photoUrls } = await this.prisma.$transaction(async (tx) => {
      // Lock the account first: an order placed meanwhile waits for this
      // transaction (its foreign key needs the row), so the check below sees
      // every order, and a second click finds the account already gone.
      const locked = await tx.$queryRaw<Array<{ deleted_at: Date | null }>>`
        SELECT deleted_at FROM users WHERE id = ${userId} FOR UPDATE`;
      if (locked.length === 0 || locked[0].deleted_at) throw new NotFoundException('Account not found');

      const orders = await tx.order.findMany({
        where: { userId },
        select: {
          orderNumber: true,
          status: true,
          depositAmount: true,
          finalTotal: true,
          paidAmount: true,
          payments: { where: { status: PaymentTxStatus.PENDING }, select: { id: true } },
        },
      });
      const open = orders.filter(isUnfinished).map((o) => o.orderNumber);
      if (open.length > 0) {
        throw refusal(
          HttpStatus.CONFLICT,
          ACCOUNT_DELETION_CODES.ACTIVE_ORDERS,
          `Unfinished orders: ${open.join(', ')}. They have to be delivered or cancelled, and paid, first.`,
          { orders: open },
        );
      }

      // Every message of the buyer's conversation, the shop's replies included.
      await tx.chatMessage.deleteMany({ where: { OR: [{ buyerId: userId }, { senderId: userId }] } });
      await tx.notification.deleteMany({ where: { userId } });
      // Staff "new message" notifications quote the buyer's name and words.
      await tx.notification.deleteMany({
        where: {
          type: 'new_message',
          OR: [
            { metadata: { path: ['buyerId'], equals: userId } },
            { metadata: { path: ['senderId'], equals: userId } },
          ],
        },
      });
      await tx.cartItem.deleteMany({ where: { userId } });
      await tx.refreshToken.deleteMany({ where: { userId } });
      // Orders keep their delivery snapshot; the address link becomes NULL (FK).
      await tx.address.deleteMany({ where: { userId } });
      const photos = await tx.shopPhoto.findMany({ where: { userId }, select: { url: true } });
      await tx.shopPhoto.deleteMany({ where: { userId } });

      if (orders.length === 0) {
        await tx.user.delete({ where: { id: userId } });
      } else {
        await tx.user.update({
          where: { id: userId },
          data: erasedAccount(user.id, user.accountType, placeholderPassword),
        });
      }
      return { ordersKept: orders.length, photoUrls: photos.map((p) => p.url) };
    });

    // Drop the public pictures after no row points at them any more.
    await this.discardAvatar(user.avatarUrl);
    await this.discardShopPhotos(photoUrls);

    // Sessions end now: access and refresh tokens, live chat sockets. If Redis
    // fails here the deletion stands: refreshing is refused anyway (the account
    // is gone or blocked) and access tokens expire within minutes.
    try {
      await this.redis.revokeAccessTokens(userId);
      await this.redis.deleteAllRefreshTokens(userId);
    } catch (err) {
      this.logger.warn(`Account ${userId} deleted but its sessions were not revoked in Redis: ${errMsg(err)}`);
    }
    this.sessions.endSessions(userId);

    this.logger.log(
      ordersKept === 0
        ? `Buyer ${userId} deleted their account (removed outright)`
        : `Buyer ${userId} deleted their account (personal data erased, ${ordersKept} orders kept for accounting)`,
    );
    return ordersKept;
  }

  private async discardAvatar(url: string | null | undefined): Promise<void> {
    const key = url ? this.storage.keyFromUrl(url) : null;
    if (!key) return;
    try {
      await this.storage.deleteFile(key);
    } catch (err) {
      this.logger.warn(`Could not delete avatar ${key} after account deletion: ${errMsg(err)}`);
    }
  }

  /**
   * The photo addresses came from the client at sign-up, so they prove nothing:
   * only files of the sign-up folder go, and only those no other account shows.
   * One that fails to go is unreferenced now, and the hourly cleanup
   * (ShopPhotosOrphanCleanupService) takes it.
   */
  private async discardShopPhotos(urls: string[]): Promise<void> {
    for (const url of new Set(urls)) {
      try {
        const key = this.storage.keyFromUrl(url);
        if (!key || !isPendingShopPhotoKey(key)) continue;
        // By key, not by address: the same file can be written as several URLs.
        if ((await this.prisma.shopPhoto.count({ where: { url: { contains: key } } })) > 0) continue;
        await this.storage.deleteFile(key);
      } catch (err) {
        this.logger.warn(`Could not delete a shop photo after account deletion: ${errMsg(err)}`);
      }
    }
  }

  /**
   * Fails closed: without the limit a password could be guessed freely, and
   * nothing about a deletion is urgent enough to skip it.
   */
  private async limitAttempts(
    key: string,
    { maxAttempts, windowSeconds }: { maxAttempts: number; windowSeconds: number },
  ): Promise<void> {
    let allowed: boolean;
    try {
      ({ allowed } = await this.redis.checkRateLimit(key, maxAttempts, windowSeconds));
    } catch (err) {
      this.logger.warn(`Account deletion refused: rate limit unavailable: ${errMsg(err)}`);
      throw new ServiceUnavailableException('Account deletion is unavailable right now. Please try again later.');
    }
    if (!allowed) {
      throw new HttpException('Too many attempts. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}

/**
 * An order that still needs the buyer: not delivered or cancelled yet, money
 * still owed on it, or a payment attempt that may still succeed. (Money the
 * shop owes the buyer — a refund, an overpayment — does not block: it may have
 * been settled outside the app, and the buyer chose to leave.)
 */
function isUnfinished(order: {
  status: OrderStatus;
  depositAmount: Prisma.Decimal;
  finalTotal: Prisma.Decimal | null;
  paidAmount: Prisma.Decimal;
  payments: Array<{ id: string }>;
}): boolean {
  return (
    !FINAL_STATUSES.includes(order.status) ||
    derivePaymentState(order).amountDue.gt(0) ||
    order.payments.length > 0
  );
}

/**
 * The row an erased account keeps: no personal data, an email and a password
 * nobody can use, blocked so no path lets it act again.
 */
export function erasedAccount(
  id: string,
  accountType: AccountType,
  placeholderPassword: string,
): Prisma.UserUpdateInput {
  const keepsRequisites = accountType === AccountType.LEGAL;
  return {
    email: `deleted-${id}@deleted.invalid`,
    password: placeholderPassword,
    firstName: null,
    lastName: null,
    middleName: null,
    fullName: null,
    phone: null,
    avatarUrl: null,
    country: null,
    // What staff wrote about the applicant when reviewing the registration.
    registrationNote: null,
    isBlocked: true,
    deletedAt: new Date(),
    // A business's requisites are the counterparty of its deals in accounting;
    // the register check stays with them as their evidence.
    ...(keepsRequisites
      ? {}
      : {
          companyName: null,
          legalName: null,
          inn: null,
          kpp: null,
          ogrn: null,
          legalAddress: null,
          companyStatus: null,
          companySource: null,
          companyVerifiedAt: null,
        }),
  };
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
