'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { productsApi, type Product, type ProductListParams } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface ProductsState {
  products: Product[];
  total: number;
  isLoading: boolean;
  isError: boolean;
}

const EMPTY: ProductsState = { products: [], total: 0, isLoading: true, isError: false };

/**
 * A product list for the given query, re-fetched when the query or the
 * locale changes (names are resolved server-side). The previous page's rows
 * stay on screen while the next query loads, like the app's placeholderData,
 * and `loadMore` appends the next page for the "Load more" button.
 */
export function useProducts(params: ProductListParams, enabled = true) {
  const { locale } = useI18n();
  const [state, setState] = useState<ProductsState>(EMPTY);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(params);
  // The latest request wins: a slow earlier response must not overwrite it.
  const requestId = useRef(0);

  useEffect(() => {
    setPage(1);
  }, [key, locale]);

  useEffect(() => {
    if (!enabled) {
      setState({ ...EMPTY, isLoading: false });
      return;
    }
    const id = (requestId.current += 1);
    setState((prev) => ({ ...prev, isLoading: true, isError: false }));
    productsApi
      .list({ ...params, page })
      .then((res) => {
        if (id !== requestId.current) return;
        setState((prev) => ({
          products: page === 1 ? res.products : [...prev.products, ...res.products],
          total: res.total,
          isLoading: false,
          isError: false,
        }));
      })
      .catch(() => {
        if (id !== requestId.current) return;
        setState((prev) => ({ ...prev, isLoading: false, isError: true }));
      });
    // `params` is captured through `key`; `page` and `locale` drive refetches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, locale, enabled, attempt]);

  const hasMore = state.products.length < state.total;
  const loadMore = useCallback(() => {
    if (!state.isLoading && hasMore) setPage((p) => p + 1);
  }, [state.isLoading, hasMore]);
  const refetch = useCallback(() => {
    setPage(1);
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, hasMore, loadMore, refetch, isLoadingMore: state.isLoading && page > 1 };
}
