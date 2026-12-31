import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Currency, OrderStatus, PaymentStatus, Prisma, Role } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import {
  CATALOG_CURRENCY,
  SOURCE_LANG,
  type ApiResponse,
  type OrderDetail,
  type OrderListItem,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CartService, assertWholeLots } from '../cart/cart.service';
import { settleCart } from '../cart/settlement';
import { CurrencyService } from '../currency/currency.service';
import { DeliveryService } from '../delivery/delivery.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentSettingsService } from '../payments/payment-settings.service';
import { RatingsService } from '../ratings/ratings.service';
import { StaffScopeService } from '../access/staff-scope.service';
import type { JwtUser } from '../auth/decorators/current-user.decorator';
import {
  computeDepositAmount,
  computeFinalTotal,
  derivePaymentState,
  settleOrder,
} from '../payments/payment-state';
import { lockOrder } from '../payments/order-lock';
import { voidStaleAttempts } from '../payments/stale-attempts';
import {
  ConfirmOrderDto,
  CreateOrderDto,
  QueryOrdersDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { toOrderDetail, toOrderListItem } from './orders.mapper';
import { ORDER_DETAIL_INCLUDE, ORDER_LIST_INCLUDE } from './orders.includes';

// Statuses a manager sets by hand. NEW, CONFIRMED and PAID follow from order
// creation, POST /orders/:id/confirm and the payments ledger. Between the
// manual ones the manager moves freely (corrections included), with two
// exceptions: a NEW order has no final price yet, so fulfilment waits for the
// confirmation; and a cancelled order stays cancelled — its attempts were
// voided and any money it holds is under refund review.
const MANUAL_TARGETS: OrderStatus[] = [
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
  OrderStatus.CANCELLED,
];
const manualTargetsFrom = (from: OrderStatus): OrderStatus[] =>
  MANUAL_TARGETS.filter((to) => to !== from);
const STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.NEW]: [OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: manualTargetsFrom(OrderStatus.CONFIRMED),
  [OrderStatus.PAID]: manualTargetsFrom(OrderStatus.PAID),
  [OrderStatus.PROCESSING]: manualTargetsFrom(OrderStatus.PROCESSING),
  [OrderStatus.SHIPPED]: manualTargetsFrom(OrderStatus.SHIPPED),
  [OrderStatus.DELIVERED]: manualTargetsFrom(OrderStatus.DELIVERED),
  [OrderStatus.CANCELLED]: [],
};

const PAYMENT_STATUS_VALUES = Object.values(PaymentStatus) as string[];

// A manager may fix — or re-fix — the final price until fulfilment starts.
const CONFIRMABLE_STATUSES: OrderStatus[] = [OrderStatus.NEW, OrderStatus.CONFIRMED];

/** Fail-closed: anyone who is not explicitly staff is treated as a buyer. */
const isStaff = (role: string): boolean => role === Role.MANAGER || role === Role.OWNER;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
    private readonly deliveryService: DeliveryService,
    private readonly notifications: NotificationsService,
    private readonly paymentSettings: PaymentSettingsService,
    private readonly ratings: RatingsService,
    private readonly scope: StaffScopeService,
    private readonly currency: CurrencyService,
  ) {}

  /**
   * Staff only reach orders delivered to their countries (the owner reaches
   * all). Another region's order answers 404, like a missing one.
   */
  async assertStaffAccess(actor: JwtUser, orderId: string): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { country: true } });
    if (!order || !this.scope.covers(await this.scope.scopeOf(actor), order.country)) {
      throw new NotFoundException('Order not found');
    }
  }

  // ─── Create order from cart ───

  async create(userId: string, dto: CreateOrderDto): Promise<OrderDetail> {
    // The destination decides the payment region (which methods are offered),
    // so it is taken from the buyer's own address rather than trusted from the
    // client. The ownership check also stops an order pointing at — and later
    // displaying — another user's address.
    const address = await this.prisma.address.findFirst({
      where: { id: dto.addressId, userId },
    });
    if (!address) {
      throw new BadRequestException('Delivery address not found');
    }
    if (dto.country && dto.country !== address.country) {
      throw new BadRequestException('country does not match the delivery address');
    }
    const country = address.country;

    // Deliberately the source language, not the shopper's. The order lines below
    // snapshot `item.product.name`, and that snapshot is what managers read,
    // what invoices carry, and what the dashboard groups by — `groupBy(['productId',
    // 'name'])` in dashboard.service.ts would split one product into four rows
    // if buyers in four languages ordered it.
    const cart = await this.cartService.getCart(userId, SOURCE_LANG);
    if (cart.items.length === 0) {
      throw new BadRequestException('Cart is empty');
    }
    // Lines saved before lots were enforced may sit between lots; the buyer
    // fixes the quantity in the cart rather than getting an order of 13 of 12.
    for (const item of cart.items) {
      assertWholeLots(
        item.quantity,
        item.variant?.minOrderQty ?? item.product.minOrderQty,
        `The quantity of ${item.variant?.sku ?? item.product.sku} (${item.product.name})`,
      );
    }

    // The cart is priced in yuan; the order is charged in roubles. Every line
    // converts at the rate the cart was just priced at (asking again only when
    // that failed), which the order keeps (`catalogRate`) so its figures stay
    // explainable after the rate moves. No rate → 503, no order.
    const catalogRate = cart.settlement?.rate ?? (await this.currency.rateToRub(CATALOG_CURRENCY));
    const settled = settleCart(cart.items, catalogRate);

    // Price delivery the way the checkout quote did: one shipment per
    // warehouse to the address's zone. Throws when the transport cannot reach
    // the address, so no order is created with a guessed cost.
    const delivery = await this.deliveryService.priceForOrder(
      userId,
      { country, city: address.city },
      dto.deliveryType,
    );

    const subtotal = settled.subtotal;
    // Sum with Decimal to avoid float drift.
    const total = subtotal.add(delivery.cost);

    // Snapshot the deposit: a later settings change must not alter this order.
    const depositPercent = await this.paymentSettings.depositPercent();
    const depositAmount = computeDepositAmount(total, depositPercent);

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
              country,
              deliveryType: dto.deliveryType,
              subtotal,
              deliveryCost: delivery.cost,
              deliveryBreakdown: delivery.breakdown as unknown as Prisma.InputJsonValue,
              total,
              currency: Currency.RUB,
              catalogRate,
              depositPercent,
              depositAmount,
              items: {
                create: cart.items.map((item, index) => ({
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
                  // Roubles, like every other order amount.
                  unitPrice: settled.lines[index].unitPrice,
                  total: settled.lines[index].total,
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

    // Order money is RUB, so that is the label next to the amount. It used to
    // carry the buyer's display currency, which put "USD" beside a RUB figure;
    // clients that want another currency convert the RUB amount themselves.
    const currency: string = order.payment.currency ?? Currency.RUB;

    // Send notification
    const nextStep = depositAmount.gt(0)
      ? `Внесите предоплату ${depositAmount.toFixed(2)} RUB, чтобы передать заказ менеджеру.`
      : 'Менеджер подтвердит итоговую стоимость.';
    await this.notifications.create(userId, {
      title: 'Заказ создан',
      body: `Заказ ${orderNumber} на сумму ${total.toFixed(2)} ${currency} создан. ${nextStep}`,
      type: 'order_status',
      metadata: {
        orderId: order.id,
        orderNumber,
        status: 'NEW',
        currency,
        total: Number(total),
        depositAmount: Number(depositAmount),
        titleKey: 'notifications.orderStatusTitle',
      },
    });

    // Notify the managers of the order's country and the owner. Fan out
    // concurrently rather than awaiting each in series: with M managers the
    // sequential loop added M round-trips after every order.
    const staffIds = await this.scope.staffIdsFor(order.country);
    await Promise.all(
      staffIds.map((staffId) =>
        this.notifications.create(staffId, {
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
    // Fail-closed: buyers see their own orders, staff the orders of their
    // countries (the owner all of them).
    const where: Prisma.OrderWhereInput = isStaff(role)
      ? this.scope.orderWhere(await this.scope.scopeOf({ sub: userId, role }))
      : { userId };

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
    if (!isStaff(role) && order.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }
    // Another region's order is invisible to a manager, like a missing one.
    if (isStaff(role) && !this.scope.covers(await this.scope.scopeOf({ sub: userId, role }), order.country)) {
      throw new NotFoundException('Order not found');
    }

    // Ratings are the buyer's own: staff looking at someone's order see none.
    if (order.userId !== userId) return toOrderDetail(order);
    const myRatings = await this.ratings.myRatings(userId, order.items.map((i) => i.productId));
    return toOrderDetail(order, { myRatings, canRate: order.status === OrderStatus.DELIVERED });
  }

  // ─── Update status (manager) ───

  async updateStatus(orderId: string, dto: UpdateOrderStatusDto): Promise<OrderDetail> {
    // Money-derived statuses have their own, auditable paths. Note 'PAID' is
    // both a PaymentStatus and an OrderStatus value; either way it now follows
    // from the payments ledger.
    if (PAYMENT_STATUS_VALUES.includes(dto.status as string)) {
      throw new BadRequestException(
        'Payment status follows the payments ledger: record money with ' +
          'POST /orders/:id/payments/manual (orders become PAID once fully paid)',
      );
    }
    if (dto.status === OrderStatus.CONFIRMED) {
      throw new BadRequestException('Confirm an order with POST /orders/:id/confirm');
    }
    if (dto.status === OrderStatus.NEW) {
      throw new BadRequestException('NEW is where an order starts; it cannot be set by hand');
    }

    // Under the order lock: cancelling must not interleave with a payment settling.
    const { order, updated } = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const current = await tx.order.findUnique({ where: { id: orderId } });
      if (!current) throw new NotFoundException('Order not found');

      const allowed = STATUS_TRANSITIONS[current.status];
      if (!allowed.includes(dto.status as OrderStatus)) {
        throw new BadRequestException(
          `Cannot transition from ${current.status} to ${dto.status}. Allowed: ${allowed.join(', ') || 'none'}`,
        );
      }
      if (dto.status === OrderStatus.CANCELLED) {
        await voidStaleAttempts(tx, orderId, 'order_cancelled');
      }

      const next = await tx.order.update({
        where: { id: orderId },
        data: {
          status: dto.status as OrderStatus,
          ...(dto.trackingNumber && { trackingNumber: dto.trackingNumber }),
        },
        include: ORDER_DETAIL_INCLUDE,
      });
      return { order: current, updated: next };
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

  // ─── Confirm & set the final price (manager) ───

  /**
   * Fixes the final price — final delivery cost plus a signed adjustment — once
   * the deposit is in, which makes the balance payable. A CONFIRMED order can be
   * re-priced until fulfilment starts. If what was already paid covers the final
   * total, the order goes straight to PAID.
   */
  async confirm(orderId: string, managerId: string, dto: ConfirmOrderDto): Promise<OrderDetail> {
    const adjustment = new Decimal(dto.priceAdjustment ?? 0);
    const note = dto.adjustmentNote?.trim() ?? '';
    if (!adjustment.isZero() && note === '') {
      throw new BadRequestException('adjustmentNote is required when priceAdjustment is not zero');
    }

    const confirmed = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new NotFoundException('Order not found');
      if (!CONFIRMABLE_STATUSES.includes(order.status)) {
        throw new ConflictException(`A ${order.status} order can no longer be re-priced`);
      }
      if (derivePaymentState(order).stage === 'AWAITING_DEPOSIT') {
        throw new ConflictException('The deposit has not been received yet');
      }

      const finalDeliveryCost = new Decimal(
        dto.finalDeliveryCost ?? order.finalDeliveryCost ?? order.deliveryCost,
      );
      const finalTotal = computeFinalTotal(order.subtotal, finalDeliveryCost, adjustment);
      if (finalTotal.lte(0)) {
        throw new BadRequestException('The final total must be positive');
      }

      // Invoices and test checkouts for the old amounts must not stay payable.
      await voidStaleAttempts(tx, orderId, 'superseded');
      return tx.order.update({
        where: { id: orderId },
        data: {
          finalDeliveryCost,
          priceAdjustment: adjustment,
          adjustmentNote: adjustment.isZero() ? null : note,
          finalTotal,
          confirmedAt: new Date(),
          confirmedById: managerId,
          ...settleOrder({ ...order, status: OrderStatus.CONFIRMED, finalTotal }),
        },
        include: ORDER_DETAIL_INCLUDE,
      });
    });

    const detail = toOrderDetail(confirmed);
    await this.notifyConfirmed(confirmed.userId, detail);
    return detail;
  }

  private async notifyConfirmed(buyerId: string, order: OrderDetail): Promise<void> {
    const { finalTotal, amountDue } = order.payment;
    const money = (n: number | null) => `${(n ?? 0).toFixed(2)} RUB`;
    try {
      await this.notifications.create(buyerId, {
        title: 'Заказ подтверждён',
        body:
          `Заказ ${order.orderNumber} подтверждён. Итоговая сумма ${money(finalTotal)}` +
          (amountDue > 0 ? `, к доплате ${money(amountDue)}.` : ' — оплачено полностью.'),
        type: 'order_status',
        // Clients render the body from these in the reader's language.
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          finalTotal,
          amountDue,
          currency: order.payment.currency,
          titleKey: 'notifications.orderStatusTitle',
        },
      });
    } catch (err) {
      this.logger.warn(
        `Order ${order.orderNumber} confirmed but notifying failed: ${err instanceof Error ? err.message : err}`,
      );
    }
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
