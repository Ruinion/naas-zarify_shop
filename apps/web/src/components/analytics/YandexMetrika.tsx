'use client';

import { Suspense, useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { METRIKA_ID, metrikaHit, revokeAnalytics, startMetrika, useAnalyticsConsent } from '@/lib/analytics';

/**
 * Starts the counter on the first page and reports every later client-side
 * navigation as a page view: the storefront never reloads between pages, so
 * Metrica would otherwise count one view per visit.
 */
function PageViews({ counter }: { counter: number }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const lastUrl = useRef<string | null>(null);

  useEffect(() => {
    const url = window.location.href;
    if (lastUrl.current === null) {
      // init sends the view of the page it starts on.
      startMetrika(counter);
      lastUrl.current = url;
      return;
    }
    if (url === lastUrl.current) return;
    metrikaHit(url, lastUrl.current);
    lastUrl.current = url;
  }, [counter, pathname, search]);

  return null;
}

/** Yandex Metrica, once the visitor has allowed analytics (CookieConsent). */
export function YandexMetrika() {
  const consent = useAnalyticsConsent();

  // Withdrawn in another tab: the counter already running in this one keeps
  // recording until the page reloads without it.
  useEffect(() => {
    if (consent === 'denied' && window.ym) revokeAnalytics();
  }, [consent]);

  if (!METRIKA_ID || consent !== 'granted') return null;
  return (
    // useSearchParams needs a boundary, or every static page would render on the client only.
    <Suspense fallback={null}>
      <PageViews counter={METRIKA_ID} />
    </Suspense>
  );
}
