'use client';

import Link from 'next/link';
import { LEGAL_OPERATOR } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="border-t border-primary/10 bg-surface-deep">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-medium tracking-wider text-cream/60">Naas-Zarify</span>
          </div>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[11px] uppercase tracking-widest text-cream/30">
            <Link href="/catalog" className="hover:text-primary transition-colors">{t('footer.catalog')}</Link>
            <Link href="/orders" className="hover:text-primary transition-colors">{t('footer.orders')}</Link>
            <Link href="/profile" className="hover:text-primary transition-colors">{t('footer.profile')}</Link>
            <Link href="/privacy" className="hover:text-primary transition-colors">{t('footer.privacy')}</Link>
            <Link href="/offer" className="hover:text-primary transition-colors">{t('legal.docs.offer')}</Link>
            <Link href="/legal" className="hover:text-primary transition-colors">{t('legal.title')}</Link>
          </nav>
          <p className="text-[10px] tracking-wider text-cream/15">&copy; {new Date().getFullYear()} Naas-Zarify. {t('footer.rights')}</p>
        </div>
        {/* The operator and agent behind the shop, as every document names it. */}
        <p lang="ru" className="mt-6 text-center text-[11px] tracking-wide text-cream/30">
          {LEGAL_OPERATOR.shortName} · ИНН {LEGAL_OPERATOR.inn} · ОГРНИП {LEGAL_OPERATOR.ogrnip} · {LEGAL_OPERATOR.email}
        </p>
      </div>
    </footer>
  );
}
