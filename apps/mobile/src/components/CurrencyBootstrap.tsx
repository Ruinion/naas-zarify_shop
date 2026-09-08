import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { currencyApi } from '@/lib/api';
import { useCurrencyStore } from '@/store/currency';

const RATES_STALE_MS = 6 * 60 * 60 * 1000;

export const CURRENCY_RATES_QUERY_KEY = ['currency', 'cbr'] as const;

/**
 * Loads CBR exchange rates once per session (6h stale window) and pushes
 * them into the currency store so `usePrice()` converts display prices.
 * Renders nothing. A failed fetch is non-fatal: the store keeps its last
 * persisted rates and falls back to RUB for any missing code.
 */
export function CurrencyBootstrap() {
  const { data, error } = useQuery({
    queryKey: CURRENCY_RATES_QUERY_KEY,
    queryFn: currencyApi.cbr,
    staleTime: RATES_STALE_MS,
    retry: 1,
  });

  useEffect(() => {
    if (!data) return;
    useCurrencyStore.getState().setRates(
      data.rates.map((rate) => ({
        code: rate.code,
        name: rate.name,
        rateToRub: rate.rateToRub,
        payable: rate.payable,
      })),
      data.updatedAt ?? null
    );
  }, [data]);

  useEffect(() => {
    if (error && __DEV__) {
      console.warn('[currency] CBR rates unavailable, keeping cached rates:', error);
    }
  }, [error]);

  return null;
}
