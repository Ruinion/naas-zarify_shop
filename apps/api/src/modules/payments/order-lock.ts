import type { Prisma } from '@prisma/client';

/**
 * Row-locks an order for the rest of the transaction. Every write to an order's
 * money (a payment settling, a manual record, a manager confirmation) takes this
 * lock first, so two of them can never interleave and leave paid_amount,
 * payment_status and status disagreeing.
 */
export async function lockOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "orders" WHERE "id" = ${orderId} FOR UPDATE`;
}
