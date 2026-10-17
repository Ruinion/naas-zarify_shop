import '../helpers/disable-expo-lazy-fetch';
import { AxiosError, AxiosHeaders } from 'axios';
import { checkoutErrorKey } from '@/lib/errors';

/** An axios error as the API answers it: status + JSON body. */
function apiError(status: number, data: unknown): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', { headers }, null, {
    status,
    statusText: '',
    headers: {},
    config: { headers },
    data,
  });
}

describe('checkoutErrorKey', () => {
  it('names a quantity between lots, which the buyer fixes in the cart', () => {
    const error = apiError(400, { message: 'Quantity must be a multiple of 12', code: 'NOT_WHOLE_LOTS', lot: 12 });

    expect(checkoutErrorKey(error, 'checkout.orderFailed')).toBe('checkout.lotsError');
  });

  it('names a missing exchange rate, which passes in a few minutes', () => {
    const error = apiError(503, { message: 'There is no CNY exchange rate yet', code: 'NO_EXCHANGE_RATE' });

    expect(checkoutErrorKey(error, 'checkout.orderFailed')).toBe('checkout.noRate');
  });

  it('falls back for any other failure', () => {
    expect(checkoutErrorKey(apiError(500, { message: 'boom' }), 'checkout.orderFailed')).toBe('checkout.orderFailed');
    expect(checkoutErrorKey(new Error('offline'), 'checkout.checkConnection')).toBe('checkout.checkConnection');
  });
});
