import { Prisma } from '@prisma/client';

/**
 * Shared Prisma `include` shapes for order queries.
 *
 * Previously the same literal was pasted into create/findAll/findOne/updateStatus
 * (5 copies). One typo'd copy would silently diverge from the mappers that consume
 * it. These constants are the single source of truth; `satisfies` keeps the literal
 * types precise so Prisma still infers the exact payload the mappers expect.
 */

const ORDER_ITEMS_INCLUDE = {
  items: {
    include: {
      variant: {
        select: { thumbnailUrl: true, weightKgOverride: true, volumeM3Override: true },
      },
      product: {
        include: {
          media: { where: { type: 'photo' }, orderBy: { sortOrder: 'asc' }, take: 1 },
        },
      },
    },
  },
} satisfies Prisma.OrderInclude;

const ORDER_USER_SELECT = {
  user: {
    select: {
      id: true,
      email: true,
      fullName: true,
      companyName: true,
      legalName: true,
      phone: true,
      inn: true,
      kpp: true,
      deletedAt: true,
    },
  },
} satisfies Prisma.OrderInclude;

/** Full order shape (single order / mutations) — full address relation and the
 *  payments ledger, oldest first, for the payment summary. */
export const ORDER_DETAIL_INCLUDE = {
  ...ORDER_ITEMS_INCLUDE,
  ...ORDER_USER_SELECT,
  address: true,
  payments: {
    include: { method: { select: { code: true } } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.OrderInclude;

/** List shape — only the address fields the list mapper renders. */
export const ORDER_LIST_INCLUDE = {
  ...ORDER_ITEMS_INCLUDE,
  ...ORDER_USER_SELECT,
  address: { select: { city: true, street: true, building: true } },
} satisfies Prisma.OrderInclude;
