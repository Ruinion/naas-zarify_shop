import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  AdminUserListItem,
  AdminUserDetail,
  AdminUserCartItem,
  OrderListItem,
} from '@zarify/shared-types';
import { OrderStatus, PaymentStatus } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { derivePaymentState } from '../payments/payment-state';
import { SetBlockedDto } from './dto/users.dto';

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
  createdAt: true,
  orders: { select: { total: true } },
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findBuyers(): Promise<AdminUserListItem[]> {
    const rows = await this.prisma.user.findMany({
      where: { role: 'BUYER' },
      select: ADMIN_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((u) => ({
      id: u.id,
      email: u.email,
      role: u.role as AdminUserListItem['role'],
      accountType: u.accountType as AdminUserListItem['accountType'],
      fullName: u.fullName,
      companyName: u.companyName,
      phone: u.phone,
      inn: u.inn,
      isBlocked: u.isBlocked,
      createdAt: u.createdAt.toISOString(),
      ordersCount: u.orders.length,
      ordersTotal: u.orders.reduce((sum, o) => sum + Number(o.total), 0),
    }));
  }

  async setBlocked(userId: string, dto: SetBlockedDto): Promise<{ id: string; isBlocked: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { isBlocked: dto.isBlocked },
      select: { id: true, isBlocked: true },
    });
    return updated;
  }

  async getUserDetail(userId: string): Promise<AdminUserDetail> {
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
        isBlocked: true,
        createdAt: true,
        language: true,
        currency: true,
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

    return {
      id: user.id,
      email: user.email,
      role: user.role as AdminUserDetail['role'],
      accountType: user.accountType as AdminUserDetail['accountType'],
      fullName: user.fullName,
      companyName: user.companyName,
      legalName: user.legalName,
      phone: user.phone,
      inn: user.inn,
      kpp: user.kpp,
      isBlocked: user.isBlocked,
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

  async getUserCart(userId: string): Promise<AdminUserCartItem[]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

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

  async getUserOrders(userId: string): Promise<OrderListItem[]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const orders = await this.prisma.order.findMany({
      where: { userId },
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
    addressId: string,
    latitude: number | null,
    longitude: number | null,
  ): Promise<void> {
    const address = await this.prisma.address.findUnique({ where: { id: addressId } });
    if (!address) throw new NotFoundException('Address not found');
    await this.prisma.address.update({
      where: { id: addressId },
      data: { latitude, longitude },
    });
  }

  async resetPassword(userId: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Generate a random temporary password and hash it
    const { randomBytes } = await import('crypto');
    const { hash } = await import('bcrypt');
    const tempPassword = randomBytes(6).toString('hex'); // 12 hex chars
    const hashed = await hash(tempPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashed },
    });

    // In production wire this to an email service; for now return the temp
    // password so the admin can relay it manually.
    return { message: `Temporary password set: ${tempPassword}` };
  }
}
