'use client';

import { useEffect, useRef, useState } from 'react';
import type { AddressSuggestion, Country } from '@zarify/shared-types';
import { addressApi } from '@/lib/api';

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 3;

export type SuggestStatus = 'idle' | 'loading' | 'ok' | 'empty' | 'unavailable';

interface SuggestState {
  status: SuggestStatus;
  suggestions: AddressSuggestion[];
}

const IDLE: SuggestState = { status: 'idle', suggestions: [] };

/**
 * Debounced address suggestions for the address form. Each keystroke costs
 * a DaData request on the server, so the hook waits for a pause in typing,
 * ignores queries shorter than three characters and drops answers that
 * arrive out of order. `unavailable` covers an outage, an exhausted quota
 * and a rate limit alike: the form then falls back to manual entry.
 */
export function useAddressSuggest(query: string, country: Country, enabled: boolean): SuggestState {
  const [state, setState] = useState<SuggestState>(IDLE);
  const seq = useRef(0);

  useEffect(() => {
    const q = query.trim();
    seq.current += 1;
    const mine = seq.current;

    if (!enabled || q.length < MIN_QUERY_LENGTH) {
      setState(IDLE);
      return;
    }

    setState((prev) => ({ ...prev, status: 'loading' }));
    const timer = window.setTimeout(async () => {
      try {
        const res = await addressApi.suggest(country, q);
        if (mine !== seq.current) return;
        if (res.status !== 'OK') {
          setState({ status: 'unavailable', suggestions: [] });
          return;
        }
        setState({ status: res.suggestions.length > 0 ? 'ok' : 'empty', suggestions: res.suggestions });
      } catch {
        if (mine !== seq.current) return;
        setState({ status: 'unavailable', suggestions: [] });
      }
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [query, country, enabled]);

  return state;
}
