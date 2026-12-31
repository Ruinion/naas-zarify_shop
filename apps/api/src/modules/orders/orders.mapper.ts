import { Prisma } from '@prisma/client';
import type {
  Country,
  DeliveryBreakdown,
  DeliveryType,
  OrderBuyerInfo,
  OrderDetail,
  OrderItemView,
  OrderListItem,
  OrderStatus,
  PaymentStatus,
} from '@zarify/shared-types';
import { derivePaymentState } from '../payments/payment-state';
import { toOrderPaymentSummary } from '../payments/payments.mapper';

// Prisma's generated `$Enums.OrderStatus` is nominally distinct from the
// `OrderStatus` declared in shared-types, even though the string values are
// identical at runtime. These casts bridge the two without copying values.

// Row shape returned by Orders list endpoint — includes items (for itemCount),
// the buyer summary, and a partial address snapshot for the list column.
type OrderListRow = Prisma.OrderGetPayload<{
  include: {
    items: {
      include: {
        variant: { select: { thumbnailUrl: true; weightKgOverride: true; volumeM3Override: true } };
        product: { include: { media: { where: { type: 'photo' }; orderBy: { sortOrder: 'asc' }; take: 1 } } };
      };
    };
    user: { select: { id: true; email: true; fullName: true; companyName: true; legalName: true; phone: true; inn: true; kpp: true; deletedAt: true } };
    address: { select: { city: true; street: true; building: true } };
  };
}>;

// Row shape returned by Orders detail endpoint — same as list plus the full
// address and the payments ledger.
type OrderDetailRow = Prisma.OrderGetPayload<{
  include: {
    items: {
      include: {
        variant: { select: { thumbnailUrl: true; weightKgOverride: true; volumeM3Override: true } };
        product: { include: { media: { where: { type: 'photo' }; orderBy: { sortOrder: 'asc' }; take: 1 } } };
      };
    };
    user: { select: { id: true; email: true; fullName: true; companyName: true; legalName: true; phone: true; inn: true; kpp: true; deletedAt: true } };
    address: true;
    payments: { include: { method: { select: { code: true } } } };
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
  const deleted = u.deletedAt != null;
  return {
    id: u.id,
    // An erased account's placeholder address means nothing to staff.
    email: deleted ? '' : u.email,
    fullName: u.fullName,
    companyName: u.companyName,
    legalName: u.legalName,
    phone: u.phone,
    inn: u.inn,
    kpp: u.kpp,
    ...(deleted ? { deleted: true } : {}),
  };
}

/** What only the order's buyer sees: their own ratings and whether they can rate now. */
export interface OrderViewerContext {
  /** The buyer's ratings by product id. */
  myRatings?: ReadonlyMap<string, number>;
  /** The viewer is the buyer and the order is delivered. */
  canRate?: boolean;
}

function toOrderItemView(i: OrderListRow['items'][number], ctx?: OrderViewerContext): OrderItemView {
  const thumbnailUrl = i.variant?.thumbnailUrl ?? i.product.media[0]?.url ?? null;
  const weightKg = i.variant?.weightKgOverride != null
    ? Number(i.variant.weightKgOverride)
    : i.product.weightKg != null ? Number(i.product.weightKg) : null;
  const volumeM3 = i.variant?.volumeM3Override != null
    ? Number(i.variant.volumeM3Override)
    : i.product.volumeM3 != null ? Number(i.product.volumeM3) : null;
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
    weightKg,
    volumeM3,
    ...(ctx?.myRatings ? { myRating: ctx.myRatings.get(i.productId) ?? null } : {}),
  };
}

export function toOrderListItem(o: OrderListRow): OrderListItem {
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
    itemCount: o.items.length,
    deliveryAddress: formatListAddress(o.address),
    buyer: toBuyerInfo(o.user),
  };
}

export function toOrderDetail(o: OrderDetailRow, ctx?: OrderViewerContext): OrderDetail {
  return {
    ...toOrderListItem(o),
    subtotal: Number(o.subtotal),
    deliveryCost: Number(o.deliveryCost),
    country: o.country as Country,
    deliveryType: o.deliveryType as DeliveryType,
    trackingNumber: o.trackingNumber,
    paidAt: o.paidAt ? o.paidAt.toISOString() : null,
    items: o.items.map((i) => toOrderItemView(i, ctx)),
    addressFull: o.address
      ? {
          city: o.address.city,
          street: o.address.street,
          building: o.address.building,
          apartment: o.address.apartment,
          zipCode: o.address.zipCode,
          label: o.address.label,
          latitude: o.address.latitude ?? null,
          longitude: o.address.longitude ?? null,
        }
      : null,
    payment: toOrderPaymentSummary(o),
    // Written by OrdersService.create from the planner's output; JSON in the DB.
    deliveryBreakdown: (o.deliveryBreakdown as unknown as DeliveryBreakdown | null) ?? null,
    catalogRate: o.catalogRate != null ? Number(o.catalogRate) : null,
    canRate: ctx?.canRate ?? false,
  };
}
