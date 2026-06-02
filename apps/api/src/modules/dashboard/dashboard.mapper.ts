import type { DashboardMetrics, TopProductItem } from '@zarify/shared-types';

type Period = DashboardMetrics['period'];

type RawTopProduct = {
  productId: string;
  name: string;
  totalSold: number;
  revenue: number;
};

export function toTopProductItem(p: RawTopProduct): TopProductItem {
  return {
    productId: p.productId,
    name: p.name,
    totalSold: p.totalSold,
    revenue: p.revenue,
  };
}

export function toDashboardMetrics(args: {
  period: Period;
  since: Date;
  revenue: number;
  ordersCount: number;
  uniqueBuyers: number;
  newBuyers: number;
  topProducts: RawTopProduct[];
}): DashboardMetrics {
  return {
    period: args.period,
    since: args.since.toISOString(),
    revenue: args.revenue,
    ordersCount: args.ordersCount,
    uniqueBuyers: args.uniqueBuyers,
    newBuyers: args.newBuyers,
    topProducts: args.topProducts.map(toTopProductItem),
  };
}
