import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Mock payment callback — simulates a payment gateway webhook.
   * In production, this would be called by the real gateway.
   */
  async mockCallback(orderNumber: string, success: boolean, delay = 0) {
    // Simulate network delay
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
    });

    if (!order) throw new NotFoundException(`Order ${orderNumber} not found`);

    if (order.status !== OrderStatus.NEW) {
      this.logger.warn(`Payment callback for non-NEW order: ${orderNumber} (${order.status})`);
      return { orderNumber, status: order.status, message: 'Order is not awaiting payment' };
    }

    if (success) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PAID, paidAt: new Date() },
      });
      this.logger.log(`✅ Payment success for order ${orderNumber}`);
      return { orderNumber, status: 'PAID', message: 'Payment confirmed' };
    } else {
      this.logger.log(`❌ Payment failed for order ${orderNumber}`);
      return { orderNumber, status: 'NEW', message: 'Payment failed, order remains NEW' };
    }
  }
}
