import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CartService } from '../cart/cart.service';
import { DeliveryService } from '../delivery/delivery.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto, UpdateOrderStatusDto } from './dto/order.dto';

// Valid status transitions
const STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  NEW: [OrderStatus.PAID, OrderStatus.CANCELLED],
  PAID: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
  PROCESSING: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  SHIPPED: [OrderStatus.DELIVERED],
  DELIVERED: [],
  CANCELLED: [],
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
    private readonly deliveryService: DeliveryService,
    private readonly notifications: NotificationsService,
  ) {}

  // ─── Create order from cart ───

  async create(userId: string, dto: CreateOrderDto) {
    const cart = await this.cartService.getCart(userId);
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
    const total = subtotal + delivery.cost;
    const orderNumber = await this.generateOrderNumber();

    // Create order with snapshot of cart items
    const order = await this.prisma.order.create({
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
            productId: item.productId,
            name: item.name,
            sku: item.sku,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: item.total,
          })),
        },
      },
      include: { items: true },
    });

    // Clear cart after order creation
    await this.cartService.clearCart(userId);

    // Send notification
    await this.notifications.create(userId, {
      title: 'Заказ создан',
      body: `Заказ ${orderNumber} на сумму ${total.toFixed(2)} создан. Ожидает оплаты.`,
      type: 'order_status',
      metadata: { orderId: order.id, orderNumber, status: 'NEW' },
    });

    // Notify manager(s)
    const managers = await this.prisma.user.findMany({
      where: { role: { in: [Role.MANAGER, Role.OWNER] } },
      select: { id: true },
    });
    for (const mgr of managers) {
      await this.notifications.create(mgr.id, {
        title: 'Новый заказ',
        body: `Получен заказ ${orderNumber} на сумму ${total.toFixed(2)}`,
        type: 'new_order',
        metadata: { orderId: order.id, orderNumber },
      });
    }

    return order;
  }

  // ─── List orders ───

  async findAll(userId: string, role: string) {
    const where = role === Role.BUYER ? { userId } : {};

    return this.prisma.order.findMany({
      where,
      include: {
        items: true,
        user: { select: { id: true, email: true, fullName: true, companyName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(orderId: string, userId: string, role: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        address: true,
        user: { select: { id: true, email: true, fullName: true, companyName: true } },
      },
    });

    if (!order) throw new NotFoundException('Order not found');
    if (role === Role.BUYER && order.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    return order;
  }

  // ─── Update status (manager) ───

  async updateStatus(orderId: string, dto: UpdateOrderStatusDto) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    const allowed = STATUS_TRANSITIONS[order.status];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot transition from ${order.status} to ${dto.status}. Allowed: ${allowed.join(', ') || 'none'}`,
      );
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: dto.status,
        ...(dto.trackingNumber && { trackingNumber: dto.trackingNumber }),
        ...(dto.status === OrderStatus.PAID && { paidAt: new Date() }),
      },
      include: { items: true },
    });

    // Notify buyer
    await this.notifications.create(order.userId, {
      title: 'Статус заказа изменён',
      body: `Заказ ${order.orderNumber}: ${order.status} → ${dto.status}`,
      type: 'order_status',
      metadata: { orderId, orderNumber: order.orderNumber, status: dto.status },
    });

    return updated;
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
