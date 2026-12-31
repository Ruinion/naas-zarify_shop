'use client';

import { REGISTRATION_COUNTRIES, isSignupCountry, type SignupCountry } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';
import { CountryFlag } from '@/components/ui/CountryFlag';

interface CountryStepProps {
  onSelect: (country: SignupCountry) => void;
}

const open = REGISTRATION_COUNTRIES.filter((c) => c.enabled);
const soon = REGISTRATION_COUNTRIES.filter((c) => !c.enabled);

/** First sign-up step: where the buyer does business. */
export function CountryStep({ onSelect }: CountryStepProps) {
  const { t, locale } = useI18n();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3">
        {open.map((c) => (
          <button
            key={c.code}
            type="button"
            onClick={() => isSignupCountry(c.code) && onSelect(c.code)}
            className="group flex flex-col items-start gap-3 rounded-xl border border-primary/25 bg-surface-deep p-4 text-left transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <CountryFlag code={c.code} size="lg" />
            <span className="text-base font-semibold text-cream group-hover:text-primary">{c.names[locale]}</span>
          </button>
        ))}
      </div>

      <div>
        <p className="mb-2 text-[11px] uppercase tracking-widest text-cream/35">{t('auth.comingSoon')}</p>
        <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {soon.map((c) => (
            <li
              key={c.code}
              aria-disabled="true"
              className="flex items-center gap-2 rounded-lg border border-cream/5 px-2.5 py-1.5 text-sm text-cream/35"
            >
              <CountryFlag code={c.code} className="opacity-50 grayscale-[40%]" />
              <span className="truncate">{c.names[locale]}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
