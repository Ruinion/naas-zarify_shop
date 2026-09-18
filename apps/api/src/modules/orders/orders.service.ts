import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Currency, OrderStatus, PaymentStatus, Prisma, Role } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import {
  SOURCE_LANG,
  type ApiResponse,
  type OrderDetail,
  type OrderListItem,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CartService } from '../cart/cart.service';
import { DeliveryService } from '../delivery/delivery.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto, QueryOrdersDto, UpdateOrderStatusDto } from './dto/order.dto';
import { toOrderDetail, toOrderListItem } from './orders.mapper';
import { ORDER_DETAIL_INCLUDE, ORDER_LIST_INCLUDE } from './orders.includes';

// Admin can move an order to any status from any state.
// Workflow direction is enforced by the UI, not the API.
const ALL_ORDER_STATUSES = Object.values(OrderStatus);
const STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = Object.fromEntries(
  ALL_ORDER_STATUSES.map((s) => [s, ALL_ORDER_STATUSES.filter((t) => t !== s)]),
) as Record<OrderStatus, OrderStatus[]>;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
    private readonly deliveryService: DeliveryService,
    private readonly notifications: NotificationsService,
  ) {}

  // ─── Create order from cart ───

  async create(userId: string, dto: CreateOrderDto): Promise<OrderDetail> {
    // Deliberately the source language, not the shopper's. The order lines below
    // snapshot `item.product.name`, and that snapshot is what managers read,
    // what invoices carry, and what the dashboard groups by — `groupBy(['productId',
    // 'name'])` in dashboard.service.ts would split one product into four rows
    // if buyers in four languages ordered it.
    const cart = await this.cartService.getCart(userId, SOURCE_LANG);
    if (cart.items.length === 0) {
      throw new BadRequestException('Cart is empty');
    }

    // Calculate delivery
    const delivery = await this.deliveryService.calculate({
      country: dto.country,
      deliveryType: dto.deliveryType,
      totalWeightKg: cart.totalWeight,
      totalVolumeM3: cart.totalVolume,
    });

    const subtotal = cart.subtotal;
    // Sum with Decimal to avoid float drift; Prisma stores it in the Decimal
    // column and `.toFixed(2)` below yields the same string as before.
    const total = new Decimal(subtotal).add(delivery.cost);

    // `generateOrderNumber` derives the sequence from count(today)+1 outside any
    // lock, so two concurrent creates can compute the same number and collide on
    // the unique constraint. Retry on that collision with a freshly generated
    // number before surfacing the error.
    const MAX_ORDER_NUMBER_ATTEMPTS = 5;
    let order!: OrderDetail;
    let orderNumber!: string;
    for (let attempt = 1; ; attempt++) {
      orderNumber = await this.generateOrderNumber();
      try {
        // Create order (with cart-item snapshot) and clear the cart atomically.
        // Previously these were two independent writes: a failure between them left
        // an order whose cart was never cleared (or vice versa).
        order = await this.prisma.$transaction(async (tx) => {
          const created = await tx.order.create({
            data: {
              orderNumber,
              userId,
              addressId: dto.addressId,
              status: OrderStatus.NEW,
              country: dto.country,
              deliveryType: dto.deliveryType,
              subtotal,
              deliveryCost: delivery.cost,
              total,
              items: {
                create: cart.items.map((item) => ({
                  // Snapshot product + variant identifiers and display strings so the
                  // order remains readable even after the variant is renamed/deleted.
                  productId: item.product.id,
                  variantId: item.variant?.id ?? null,
                  name: item.variant
                    ? `${item.product.name} — ${item.variantLabel ?? ''}`.trim()
                    : item.product.name,
                  sku: item.variant?.sku ?? item.product.sku,
                  variantLabel: item.variantLabel ?? null,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                  total: item.total,
                })),
              },
            },
            include: ORDER_DETAIL_INCLUDE,
          });

          await tx.cartItem.deleteMany({ where: { userId } });
          return toOrderDetail(created);
        });
        break;
      } catch (err) {
        // P2002 = unique constraint violation (the orderNumber collided).
        const isCollision =
          err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
        if (isCollision && attempt < MAX_ORDER_NUMBER_ATTEMPTS) {
          continue;
        }
        throw err;
      }
    }

    // Notifications are post-commit side effects (push delivery), not part of the
    // order ledger — kept outside the transaction so a notification hiccup never
    // rolls back a paid-for order.

    // Snapshot the buyer's currency at order creation time so the notification
    // always shows the currency that was active when they placed the order,
    // regardless of later currency-selector changes.
    const buyer = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { currency: true },
    });
    const currency: string = buyer?.currency ?? Currency.RUB;

    // Send notification
    await this.notifications.create(userId, {
      title: 'Заказ создан',
      body: `Заказ ${orderNumber} на сумму ${total.toFixed(2)} ${currency} создан. Ожидает оплаты.`,
      type: 'order_status',
      metadata: { orderId: order.id, orderNumber, status: 'NEW', currency, total: Number(total), titleKey: 'notifications.orderStatusTitle' },
    });

    // Notify manager(s). Fan out concurrently rather than awaiting each in series:
    // with M managers the sequential loop added M round-trips after every order.
    // Per-notification side effects (push delivery) are preserved — only the
    // round-trips are parallelised.
    const managers = await this.prisma.user.findMany({
      where: { role: { in: [Role.MANAGER, Role.OWNER] } },
      select: { id: true },
    });
    await Promise.all(
      managers.map((mgr) =>
        this.notifications.create(mgr.id, {
          title: 'Новый заказ',
          body: `Получен заказ ${orderNumber} на сумму ${total.toFixed(2)} ${currency}`,
          type: 'new_order',
          metadata: { orderId: order.id, orderNumber, currency, total: Number(total), titleKey: 'notifications.newOrderTitle' },
        }),
      ),
    );

    return order;
  }

  // ─── List orders ───

  async findAll(
    userId: string,
    role: string,
    query: QueryOrdersDto = {},
  ): Promise<ApiResponse<OrderListItem[]>> {
    const where = role === Role.BUYER ? { userId } : {};

    // Paginate only when the caller opts in; otherwise return the full list so
    // the admin's full-dataset filtering/aggregations keep working unchanged.
    const paginate = query.page !== undefined || query.pageSize !== undefined;
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: ORDER_LIST_INCLUDE,
        orderBy: { createdAt: 'desc' },
        ...(paginate ? { take: pageSize, skip: (page - 1) * pageSize } : {}),
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders.map(toOrderListItem),
      meta: {
        total,
        page: paginate ? page : 1,
        pageSize: paginate ? pageSize : total,
        totalPages: paginate ? Math.ceil(total / pageSize) : 1,
      },
    };
  }

  async findOne(orderId: string, userId: string, role: string): Promise<OrderDetail> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_DETAIL_INCLUDE,
    });

    if (!order) throw new NotFoundException('Order not found');
    if (role === Role.BUYER && order.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    return toOrderDetail(order);
  }

  // ─── Update status (manager) ───

  async updateStatus(orderId: string, dto: UpdateOrderStatusDto): Promise<OrderDetail> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    // Detect whether the caller is changing the payment status or the order status.
    const PAYMENT_STATUS_VALUES = Object.values(PaymentStatus) as string[];
    const isPaymentUpdate = PAYMENT_STATUS_VALUES.includes(dto.status as string);

    if (isPaymentUpdate) {
      const updated = await this.prisma.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: dto.status as PaymentStatus,
          ...(dto.status === PaymentStatus.PAID && { paidAt: new Date() }),
        },
        include: ORDER_DETAIL_INCLUDE,
      });
      await this.notifications.create(order.userId, {
        title: 'Статус оплаты изменён',
        body: `Заказ ${order.orderNumber}: статус оплаты → ${dto.status}`,
        type: 'order_status',
        metadata: { orderId, orderNumber: order.orderNumber, status: dto.status, titleKey: 'notifications.paymentStatusTitle', isPaymentUpdate: true },
      });
      return toOrderDetail(updated);
    }

    const allowed = STATUS_TRANSITIONS[order.status];
    if (!allowed.includes(dto.status as OrderStatus)) {
      throw new BadRequestException(
        `Cannot transition from ${order.status} to ${dto.status}. Allowed: ${allowed.join(', ') || 'none'}`,
      );
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: dto.status as OrderStatus,
        ...(dto.trackingNumber && { trackingNumber: dto.trackingNumber }),
      },
      include: ORDER_DETAIL_INCLUDE,
    });

    // Notify buyer
    await this.notifications.create(order.userId, {
      title: 'Статус заказа изменён',
      body: `Заказ ${order.orderNumber}: ${order.status} → ${dto.status}`,
      type: 'order_status',
      metadata: { orderId, orderNumber: order.orderNumber, fromStatus: order.status, status: dto.status, titleKey: 'notifications.orderStatusTitle' },
    });

    return toOrderDetail(updated);
  }

  // ─── Order number generation ───

  private async generateOrderNumber(): Promise<string> {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');

    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const count = await this.prisma.order.count({
      where: { createdAt: { gte: todayStart } },
    });

    return `ZS-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }
}
