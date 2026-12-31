'use client';

import { useEffect, useState } from 'react';
import { categoriesApi, type Category } from '@/lib/api';
import { useI18n, type Locale } from '@/lib/i18n';

interface CategoriesState {
  categories: Category[] | undefined;
  isLoading: boolean;
  isError: boolean;
}

// One in-flight / resolved promise per locale for the whole session, like the
// app's staleTime: Infinity categories query: every catalog screen reads the
// same 3-level tree, and names are resolved per language by the API.
const cache = new Map<Locale, Promise<Category[]>>();

function loadCategories(locale: Locale): Promise<Category[]> {
  const cached = cache.get(locale);
  if (cached) return cached;
  const request = categoriesApi.list().catch((error: unknown) => {
    // A failed request must not poison the cache; the next mount retries.
    cache.delete(locale);
    throw error;
  });
  cache.set(locale, request);
  return request;
}

/** The categories tree for the active locale, shared across screens. */
export function useCategories(): CategoriesState & { refetch: () => void } {
  const { locale } = useI18n();
  const [state, setState] = useState<CategoriesState>({
    categories: undefined,
    isLoading: true,
    isError: false,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, isLoading: true, isError: false }));
    loadCategories(locale)
      .then((categories) => {
        if (active) setState({ categories, isLoading: false, isError: false });
      })
      .catch(() => {
        if (active) setState((prev) => ({ ...prev, isLoading: false, isError: true }));
      });
    return () => {
      active = false;
    };
  }, [locale, attempt]);

  return { ...state, refetch: () => setAttempt((n) => n + 1) };
}
