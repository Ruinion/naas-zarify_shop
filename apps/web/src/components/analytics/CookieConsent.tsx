'use client';

import Link from 'next/link';
import { METRIKA_ID, grantAnalytics, revokeAnalytics, useAnalyticsConsent } from '@/lib/analytics';
import { useI18n } from '@/lib/i18n';

/**
 * The analytics consent prompt (152-ФЗ: Metrica cookies are personal data, so
 * the counter waits for an explicit "Allow"). Shown until the visitor answers;
 * the answer can be changed later in Settings. Declining is one tap, like
 * allowing. Phones: above the tab bar and any sticky footer; desktop: a card
 * in the bottom-left corner.
 */
export function CookieConsent() {
  const consent = useAnalyticsConsent();
  const { t } = useI18n();
  // undefined = server render or hydration; a saved answer = nothing to ask.
  if (!METRIKA_ID || consent !== null) return null;

  return (
    <section
      aria-label={t('cookies.title')}
      data-testid="cookie-consent"
      className="fixed inset-x-3 bottom-[calc(var(--shell-bottom-inset)+12px)] z-50 mx-auto max-w-xl rounded-2xl border border-border bg-surface-elevated p-4 shadow-2xl md:bottom-6 md:left-6 md:right-auto md:mx-0 md:max-w-md"
    >
      <p className="t-body text-[14px] leading-relaxed text-cream-dim">
        {t('cookies.text')}{' '}
        <Link href="/privacy" className="text-primary underline underline-offset-2">
          {t('cookies.policyLink')}
        </Link>
        .
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          data-testid="consent-decline"
          onClick={revokeAnalytics}
          className="t-strong h-11 flex-1 rounded-xl border border-border-strong px-4 text-[15px] text-cream transition-colors hover:bg-surface active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          {t('cookies.decline')}
        </button>
        <button
          type="button"
          data-testid="consent-accept"
          onClick={grantAnalytics}
          className="t-strong h-11 flex-1 rounded-xl bg-primary px-4 text-[15px] text-ink transition-opacity hover:opacity-90 active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          {t('cookies.accept')}
        </button>
      </div>
    </section>
  );
}
