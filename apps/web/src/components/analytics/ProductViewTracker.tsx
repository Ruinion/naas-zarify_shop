'use client';

import { useEffect } from 'react';
import { trackProductView, useAnalyticsConsent, type EcommerceProductSource } from '@/lib/analytics';

/**
 * Metrica's "product viewed" event, sent once per product page (and again if
 * the visitor allows analytics while on it). Rendered by the product layout
 * with what the server already read, so both shells share it.
 */
export function ProductViewTracker({
  product,
  rubPerCny,
}: {
  product: EcommerceProductSource;
  rubPerCny: number | null;
}) {
  const consent = useAnalyticsConsent();

  useEffect(() => {
    if (consent === 'granted') trackProductView(product, rubPerCny);
    // One event per product: a re-render with the same product sends nothing.
  }, [product.id, consent]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
