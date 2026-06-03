import { Prisma } from '@prisma/client';
import type {
  Country,
  DeliveryType,
  OrderBuyerInfo,
  OrderDetail,
  OrderItemView,
  OrderListItem,
  OrderStatus,
} from '@zarify/shared-types';

// Prisma's generated `$Enums.OrderStatus` is nominally distinct from the
// `OrderStatus` declared in shared-types, even though the string values are
// identical at runtime. These casts bridge the two without copying values.

// Row shape returned by Orders list endpoint — includes items (for itemCount)
// and the buyer summary (always populated; consumers may ignore it).
type OrderListRow = Prisma.OrderGetPayload<{
  include: {
    items: true;
    user: { select: { id: true; email: true; fullName: true; companyName: true } };
  };
}>;

// Row shape returned by Orders detail endpoint — same as list plus address.
type OrderDetailRow = Prisma.OrderGetPayload<{
  include: {
    items: true;
    user: { select: { id: true; email: true; fullName: true; companyName: true } };
    address: true;
  };
}>;

function toBuyerInfo(u: OrderListRow['user']): OrderBuyerInfo {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    companyName: u.companyName,
  };
}

function toOrderItemView(i: OrderListRow['items'][number]): OrderItemView {
  return {
    id: i.id,
    productId: i.productId,
    variantId: i.variantId,
    name: i.name,
    sku: i.sku,
    variantLabel: i.variantLabel,
    quantity: i.quantity,
    unitPrice: Number(i.unitPrice),
    total: Number(i.total),
  };
}

export function toOrderListItem(o: OrderListRow): OrderListItem {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status as OrderStatus,
    total: Number(o.total),
    createdAt: o.createdAt.toISOString(),
    itemCount: o.items.length,
    buyer: toBuyerInfo(o.user),
  };
}

export function toOrderDetail(o: OrderDetailRow): OrderDetail {
  return {
    ...toOrderListItem(o),
    subtotal: Number(o.subtotal),
    deliveryCost: Number(o.deliveryCost),
    country: o.country as Country,
    deliveryType: o.deliveryType as DeliveryType,
    trackingNumber: o.trackingNumber,
    paidAt: o.paidAt ? o.paidAt.toISOString() : null,
    items: o.items.map(toOrderItemView),
  };
}
