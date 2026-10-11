'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ordersApi, type SortOption } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { interpolate } from '@/lib/format';
import { normalizeSearchQuery } from '@/lib/search';
import { useAuthStore } from '@/store/auth';
import { useFavoritesStore } from '@/store/favorites';
import { useSearchStore } from '@/store/search';
import { useNotifications } from '@/hooks/useNotifications';
import { useProducts } from '@/hooks/useProducts';
import { Flag } from '@/components/layout/LocaleControls';
import { ProductCard } from '@/components/catalog/ProductCard';
import { ProductCardSkeleton, ProductGrid } from '@/components/catalog/ProductCardSkeleton';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon } from '@/components/shell/IonIcon';
import { SectionTitle } from '@/components/shell/ScreenTitle';
import { QuickTile, SelectorPill } from '@/components/shell/SelectorPill';
import { CurrencySheet, LanguageSheet } from '@/components/shell/SelectorSheets';
import { SortPills } from '@/components/shell/SortPills';
import { LOCALES } from '@/lib/i18n';

const SEARCH_DEBOUNCE_MS = 400;
const FEED_LIMIT = 20;
const SKELETON_ROWS = Array.from({ length: 6 }, (_, i) => i);

/** First word of the buyer's name (or company) for the greeting; '' for guests. */
function greetingName(fullName?: string | null, companyName?: string | null): string {
  const source = (fullName ?? '').trim() || (companyName ?? '').trim();
  return source.split(/\s+/)[0] ?? '';
}

/**
 * The app's Home tab: greeting + currency/language pills + bell, a 50 px
 * search pill with the recent-searches overlay, three quick tiles and the
 * "Freshest arrivals" grid. Typing switches the grid to search results with
 * sort pills, exactly as in the app.
 */
export function HomeMobile() {
  const { t, locale, currency, currencies } = useI18n();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const favoritesCount = useFavoritesStore((s) => s.items.length);
  const { recent, addRecent, removeRecent, clearAll } = useSearchStore();
  const { unread } = useNotifications(isAuthenticated);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [sort, setSort] = useState<SortOption>('newest');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [ordersCount, setOrdersCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isAuthenticated) {
      setOrdersCount(undefined);
      return;
    }
    let active = true;
    ordersApi
      .list()
      .then((orders) => {
        if (active) setOrdersCount(orders.length);
      })
      .catch(() => {
        if (active) setOrdersCount(undefined);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  // The input keeps whatever the user typed; the query runs on the normalized
  // form so stray spaces never produce an empty result.
  const normalizedSearch = normalizeSearchQuery(debouncedSearch);
  const isSearching = normalizeSearchQuery(search).length > 0;
  // Sort applies to search results only; the "Freshest" feed is always newest.
  const feedQuery = useMemo(
    () => ({
      search: normalizedSearch || undefined,
      sort: normalizedSearch ? sort : ('newest' as SortOption),
      pageSize: FEED_LIMIT,
    }),
    [normalizedSearch, sort],
  );
  const { products, isLoading } = useProducts(feedQuery);
  const showSkeleton = isLoading && products.length === 0;

  const name = greetingName(user?.fullName, user?.companyName);
  const greeting = name
    ? interpolate(t('shell.greeting'), { name })
    : t('shell.greetingGuest');

  const handleSearchSubmit = () => {
    const normalized = normalizeSearchQuery(search);
    if (normalized) addRecent(normalized);
    setFocused(false);
  };

  const handleRecentSelect = (term: string) => {
    setSearch(term);
    addRecent(term);
    setFocused(false);
  };

  const showRecent = focused && search === '' && recent.length > 0;
  const currentLocale = LOCALES.find((l) => l.code === locale) ?? LOCALES[0];
  const currentCurrency = currencies.find((c) => c.code === currency) ?? currencies[0];

  return (
    <div className="flex flex-1 flex-col">
      {/* Greeting + selector pills + bell */}
      <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-[calc(env(safe-area-inset-top)+10px)]">
        {/* "Добро пожаловать!" does not fit beside the pills on a 375 px
            phone: the greeting may take two lines rather than truncate. */}
        <h1 className="t-strong line-clamp-2 min-w-0 flex-1 text-lg leading-[22px] tracking-tight text-cream">
          {greeting}
        </h1>
        <div className="flex shrink-0 items-center gap-[7px]">
          {currentCurrency ? (
            <SelectorPill
              leading={<Flag countryCode={currentCurrency.countryCode} alt="" width={16} />}
              label={currentCurrency.code}
              suffix={currentCurrency.symbol}
              ariaLabel={`${t('shell.sheetCurrency')}: ${currentCurrency.code}`}
              onClick={() => setCurrencyOpen(true)}
            />
          ) : null}
          <SelectorPill
            leading={<Flag countryCode={currentLocale.countryCode} alt="" width={16} />}
            label={currentLocale.label}
            ariaLabel={`${t('shell.sheetLanguage')}: ${currentLocale.label}`}
            onClick={() => setLanguageOpen(true)}
          />
          <Link
            href="/orders"
            aria-label={
              unread > 0
                ? interpolate(t('shell.a11yLabelValue'), { label: t('shell.quickOrders'), value: unread })
                : t('shell.quickOrders')
            }
            className="relative -me-1.5 flex h-11 w-11 items-center justify-center active:opacity-70"
          >
            <IonIcon
              name={unread > 0 ? 'notifications' : 'notifications-outline'}
              size={24}
              className={unread > 0 ? 'text-primary-light' : 'text-cream'}
            />
            {unread > 0 ? (
              <span className="absolute end-2 top-2 h-[9px] w-[9px] rounded-full border-[1.5px] border-surface-deep bg-primary" />
            ) : null}
          </Link>
        </div>
      </div>

      {/* Search pill — the recent-searches panel overlays whatever sits
          below instead of pushing it down, so focusing never reflows. */}
      <div className="relative z-20 px-[14px] pb-2 pt-3">
        <div className="flex h-[50px] items-center gap-3 rounded-[14px] bg-surface-elevated px-4">
          <IonIcon name="search" size={20} className="shrink-0 text-cream-dim" />
          <input
            type="search"
            role="searchbox"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            placeholder={t('shell.search')}
            aria-label={t('shell.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => setFocused(true)}
            // Delay so a tap on a recent row lands before the panel closes.
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleSearchSubmit();
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="t-body min-w-0 flex-1 bg-transparent text-base text-cream outline-none placeholder:text-cream-dim [&::-webkit-search-cancel-button]:hidden"
          />
          {search.length > 0 ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('shell.clearSearch')}
              className="-me-2 flex h-11 w-11 shrink-0 items-center justify-center text-cream-dim"
            >
              <IonIcon name="close-circle" size={18} />
            </button>
          ) : null}
        </div>

        {showRecent ? (
          <div className="absolute inset-x-[14px] top-[66px] z-20 overflow-hidden rounded-xl border border-border-strong bg-surface shadow-xl shadow-black/40">
            <div className="flex items-center justify-between px-[14px] pb-1.5 pt-2.5">
              <span className="t-title text-xs text-cream-dim">{t('shell.recentSearches')}</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={clearAll}
                className="t-title -my-2 py-2 text-xs text-primary-light"
              >
                {t('shell.clearHistory')}
              </button>
            </div>
            {recent.map((term) => (
              <div key={term} className="flex min-h-11 items-center gap-2.5 border-t border-border px-[14px]">
                <IonIcon name="time-outline" size={16} className="shrink-0 text-muted" />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleRecentSelect(term)}
                  className="t-body min-w-0 flex-1 truncate py-3 text-start text-sm text-cream"
                >
                  {term}
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => removeRecent(term)}
                  aria-label={t('shell.delete')}
                  className="-me-3 flex h-11 w-11 shrink-0 items-center justify-center text-muted"
                >
                  <IonIcon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {isSearching ? (
        <>
          <SortPills value={sort} onChange={setSort} />
          <div className="flex items-center px-4 pb-2.5 pt-1">
            <span className="t-label text-[13px] text-cream-dim">{t('shell.results')}</span>
          </div>
        </>
      ) : (
        <>
          {/* Quick tiles: Categories · Favorites · Orders */}
          <div className="flex gap-2.5 px-[14px] pb-1 pt-1.5">
            <QuickTile href="/catalog" icon="grid-outline" label={t('shell.quickCategories')} />
            <QuickTile
              href="/favorites"
              icon="heart-outline"
              label={t('shell.quickFavorites')}
              count={favoritesCount}
            />
            <QuickTile
              href="/orders"
              icon="cube-outline"
              label={t('shell.quickOrders')}
              count={ordersCount}
              highlight={unread > 0}
            />
          </div>
          <SectionTitle
            right={<IonIcon name="grid" size={16} className="text-primary-light" />}
          >
            {t('shell.freshest')}
          </SectionTitle>
        </>
      )}

      {showSkeleton ? (
        <ProductGrid>
          {SKELETON_ROWS.map((i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </ProductGrid>
      ) : products.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title={t('shell.noProducts')}
          hint={t('shell.tryDifferentSearch')}
        />
      ) : (
        <ProductGrid className="pb-6">
          {products.map((product, index) => (
            <ProductCard key={product.id} product={product} priority={index < 2} />
          ))}
        </ProductGrid>
      )}

      <LanguageSheet open={languageOpen} onOpenChange={setLanguageOpen} />
      <CurrencySheet open={currencyOpen} onOpenChange={setCurrencyOpen} />
    </div>
  );
}
