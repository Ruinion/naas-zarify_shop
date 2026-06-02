import { Injectable } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import type { DashboardMetrics } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { toDashboardMetrics } from './dashboard.mapper';

type Period = DashboardMetrics['period'];

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getMetrics(period: Period): Promise<DashboardMetrics> {
    const since = this.getPeriodStart(period);

    const [revenue, ordersCount, uniqueBuyers, newBuyers, topProducts] = await Promise.all([
      this.getRevenue(since),
      this.getOrdersCount(since),
      this.getUniqueBuyers(since),
      this.getNewBuyers(since),
      this.getTopProducts(since),
    ]);

    return toDashboardMetrics({
      period,
      since,
      revenue,
      ordersCount,
      uniqueBuyers,
      newBuyers,
      topProducts,
    });
  }

  private async getRevenue(since: Date): Promise<number> {
    const result = await this.prisma.order.aggregate({
      where: {
        createdAt: { gte: since },
        status: { notIn: [OrderStatus.CANCELLED, OrderStatus.NEW] },
      },
      _sum: { total: true },
    });
    return Number(result._sum.total ?? 0);
  }

  private async getOrdersCount(since: Date): Promise<number> {
    return this.prisma.order.count({
      where: { createdAt: { gte: since } },
    });
  }

  private async getUniqueBuyers(since: Date): Promise<number> {
    const result = await this.prisma.order.findMany({
      where: { createdAt: { gte: since } },
      select: { userId: true },
      distinct: ['userId'],
    });
    return result.length;
  }

  private async getNewBuyers(since: Date): Promise<number> {
    return this.prisma.user.count({
      where: {
        role: 'BUYER',
        createdAt: { gte: since },
      },
    });
  }

  private async getTopProducts(since: Date, limit = 5) {
    const items = await this.prisma.orderItem.groupBy({
      by: ['productId', 'name'],
      where: {
        order: {
          createdAt: { gte: since },
          status: { notIn: [OrderStatus.CANCELLED] },
        },
      },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { total: 'desc' } },
      take: limit,
    });

    return items.map((item) => ({
      productId: item.productId,
      name: item.name,
      totalSold: item._sum.quantity ?? 0,
      revenue: Number(item._sum.total ?? 0),
    }));
  }

  private getPeriodStart(period: Period): Date {
    const now = new Date();
    switch (period) {
      case 'day':
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      case 'week': {
        const d = new Date(now);
        d.setDate(d.getDate() - 7);
        return d;
      }
      case 'month': {
        const d = new Date(now);
        d.setMonth(d.getMonth() - 1);
        return d;
      }
    }
  }
}
