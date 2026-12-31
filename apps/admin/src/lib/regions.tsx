'use client';

import { Alert, Tag } from 'antd';
import { Country } from '@zarify/shared-types';
import { useAuth } from './auth';
import { useAdminI18n } from './i18n';

/** Every country the shop serves, in display order. */
export const ALL_COUNTRIES: Country[] = Object.values(Country);

export const COUNTRY_FLAG: Record<Country, string> = {
  [Country.RU]: '🇷🇺',
  [Country.BY]: '🇧🇾',
  [Country.TR]: '🇹🇷',
  [Country.AF]: '🇦🇫',
  [Country.CN]: '🇨🇳',
};

export interface MyScope {
  isOwner: boolean;
  /** The countries the signed-in staff member works with (the owner: all). */
  countries: Country[];
}

/**
 * The signed-in staff member's countries. The API enforces them on every
 * request; the panel only uses them to explain what is shown and to avoid
 * offering what would be refused.
 */
export function useMyScope(): MyScope {
  const user = useAuth((s) => s.user);
  const isOwner = user?.role === 'OWNER';
  return { isOwner, countries: isOwner ? ALL_COUNTRIES : (user?.managedCountries ?? []) };
}

/** Does the scope include this region? Unassigned buyers are the owner's alone. */
export function scopeCovers(scope: MyScope, region: Country | null | undefined): boolean {
  if (scope.isOwner) return true;
  return region != null && scope.countries.includes(region);
}

export function CountryTag({ country }: { country: Country | null | undefined }) {
  const { t } = useAdminI18n();
  if (!country) return <Tag style={{ marginInlineEnd: 0 }}>{t('regions.unassigned')}</Tag>;
  return (
    <Tag style={{ marginInlineEnd: 0 }}>
      {COUNTRY_FLAG[country]} {t(`regions.countries.${country}`)}
    </Tag>
  );
}

/** For managers: which countries this page is limited to (or that none are assigned yet). */
export function ScopeNotice() {
  const { t } = useAdminI18n();
  const scope = useMyScope();
  if (scope.isOwner) return null;

  if (scope.countries.length === 0) {
    return (
      <Alert
        type="warning"
        showIcon
        message={t('regions.noCountries')}
        style={{ marginBottom: 16 }}
      />
    );
  }
  return (
    <Alert
      type="info"
      showIcon
      style={{ marginBottom: 16 }}
      message={
        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {t('regions.notice')}
          {scope.countries.map((c) => <CountryTag key={c} country={c} />)}
        </span>
      }
    />
  );
}
