import { Prisma } from '@prisma/client';
import type {
  Country,
  DeliveryType,
  OrderBuyerInfo,
  OrderDetail,
  OrderItemView,
  OrderListItem,
  OrderStatus,
  PaymentStatus,
} from '@zarify/shared-types';

// Prisma's generated `$Enums.OrderStatus` is nominally distinct from the
// `OrderStatus` declared in shared-types, even though the string values are
// identical at runtime. These casts bridge the two without copying values.

// Row shape returned by Orders list endpoint — includes items (for itemCount),
// the buyer summary, and a partial address snapshot for the list column.
type OrderListRow = Prisma.OrderGetPayload<{
  include: {
    items: {
      include: {
        variant: { select: { thumbnailUrl: true } };
        product: { include: { media: { where: { type: 'photo' }; orderBy: { sortOrder: 'asc' }; take: 1 } } };
      };
    };
    user: { select: { id: true; email: true; fullName: true; companyName: true } };
    address: { select: { city: true; street: true; building: true } };
  };
}>;

// Row shape returned by Orders detail endpoint — same as list plus address.
type OrderDetailRow = Prisma.OrderGetPayload<{
  include: {
    items: {
      include: {
        variant: { select: { thumbnailUrl: true } };
        product: { include: { media: { where: { type: 'photo' }; orderBy: { sortOrder: 'asc' }; take: 1 } } };
      };
    };
    user: { select: { id: true; email: true; fullName: true; companyName: true } };
    address: true;
  };
}>;

function formatListAddress(
  addr: { city: string; street: string | null; building: string | null } | null,
): string | null {
  if (!addr) return null;
  const parts = [addr.city, addr.street, addr.building].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

function toBuyerInfo(u: OrderListRow['user']): OrderBuyerInfo {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    companyName: u.companyName,
  };
}

function toOrderItemView(i: OrderListRow['items'][number]): OrderItemView {
  const thumbnailUrl = i.variant?.thumbnailUrl ?? i.product.media[0]?.url ?? null;
  return {
    id: i.id,
    productId: i.productId,
    variantId: i.variantId,
    name: i.name,
    sku: i.sku,
    variantLabel: i.variantLabel,
    thumbnailUrl,
    quantity: i.quantity,
    unitPrice: Number(i.unitPrice),
    total: Number(i.total),
  };
}

function derivePaymentStatus(o: OrderListRow): PaymentStatus {
  if (o.paidAt !== null || (o.status as string) === 'PAID') {
    return 'PAID' as PaymentStatus;
  }
  return 'UNPAID' as PaymentStatus;
}

export function toOrderListItem(o: OrderListRow): OrderListItem {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status as OrderStatus,
    paymentStatus: derivePaymentStatus(o),
    total: Number(o.total),
    createdAt: o.createdAt.toISOString(),
    itemCount: o.items.length,
    deliveryAddress: formatListAddress(o.address),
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
    addressFull: o.address
      ? {
          city: o.address.city,
          street: o.address.street,
          building: o.address.building,
          apartment: o.address.apartment,
          zipCode: o.address.zipCode,
          label: o.address.label,
        }
      : null,
  };
}
