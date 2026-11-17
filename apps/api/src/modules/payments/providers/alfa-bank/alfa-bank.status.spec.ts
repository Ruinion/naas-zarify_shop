import { PaymentTxStatus } from '@prisma/client';
import { mapAlfaOrderStatus } from './alfa-bank.status';

describe('mapAlfaOrderStatus', () => {
  test.each([
    [0, PaymentTxStatus.PENDING],
    [1, PaymentTxStatus.PENDING],
    [5, PaymentTxStatus.PENDING],
    [99, PaymentTxStatus.PENDING],
  ])('orderStatus %i → PENDING', (code, status) => {
    expect(mapAlfaOrderStatus(code).status).toBe(status);
  });

  test('2 → SUCCEEDED', () => {
    expect(mapAlfaOrderStatus(2)).toEqual({
      status: PaymentTxStatus.SUCCEEDED,
      providerStatus: '2',
    });
  });

  test('3 → CANCELED', () => {
    expect(mapAlfaOrderStatus(3)).toEqual({
      status: PaymentTxStatus.CANCELED,
      providerStatus: '3',
      failureReason: 'canceled',
    });
  });

  test('4 → CANCELED (refunded)', () => {
    expect(mapAlfaOrderStatus(4).failureReason).toBe('refunded');
  });

  test('6 → FAILED', () => {
    expect(mapAlfaOrderStatus(6)).toEqual({
      status: PaymentTxStatus.FAILED,
      providerStatus: '6',
      failureReason: 'declined',
    });
  });
});
