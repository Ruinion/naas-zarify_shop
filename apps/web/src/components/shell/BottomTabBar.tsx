'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@zarify/ui';
import { useCartStore } from '@/store/cart';
import { useI18n } from '@/lib/i18n';
import { IonIcon, type IonIconName } from './IonIcon';

interface TabSpec {
  href: string;
  labelKey: string;
  active: IonIconName;
  idle: IonIconName;
}

/**
 * Six tabs, mirroring the app's (tabs)/_layout.tsx: Home · Categories · Chat ·
 * Favorites · Cart · Profile. Orders is a stack route reached from the Home
 * tile, the Profile menu and the bell. Labels are hidden like in the app and
 * exposed to assistive tech only.
 */
const TABS: readonly TabSpec[] = [
  { href: '/', labelKey: 'shell.tabHome', active: 'home', idle: 'home-outline' },
  { href: '/catalog', labelKey: 'shell.tabCategories', active: 'grid', idle: 'grid-outline' },
  {
    href: '/chat',
    labelKey: 'shell.tabChat',
    active: 'chatbubble-ellipses',
    idle: 'chatbubble-ellipses-outline',
  },
  { href: '/favorites', labelKey: 'shell.tabFavorites', active: 'heart', idle: 'heart-outline' },
  { href: '/cart', labelKey: 'shell.tabCart', active: 'cart', idle: 'cart-outline' },
  { href: '/profile', labelKey: 'shell.tabProfile', active: 'person', idle: 'person-outline' },
];

const TAB_PATHS = new Set(TABS.map((tab) => tab.href));

/** True for the six tab roots — the only routes that show the tab bar. */
export function isTabRoute(pathname: string | null): boolean {
  return pathname !== null && TAB_PATHS.has(pathname);
}

export function BottomTabBar() {
  const pathname = usePathname();
  const { t } = useI18n();
  const cartCount = useCartStore((s) => s.itemCount());

  return (
    <nav
      aria-label={t('nav.menu')}
      data-testid="tab-bar"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface-deep pb-[max(env(safe-area-inset-bottom),8px)] pt-2 md:hidden"
    >
      <ul className="flex h-12 items-stretch">
        {TABS.map((tab) => {
          const current = pathname === tab.href;
          const badge = tab.href === '/cart' && cartCount > 0 ? cartCount : null;
          return (
            <li key={tab.href} className="flex flex-1">
              <Link
                href={tab.href}
                aria-label={badge ? `${t(tab.labelKey)} (${badge})` : t(tab.labelKey)}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'relative flex flex-1 items-center justify-center rounded-lg transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                  // Idle glyphs stay clearly present, only the active one is gold.
                  current ? 'text-primary' : 'text-cream-dim',
                )}
              >
                <IonIcon name={current ? tab.active : tab.idle} size={26} />
                {badge !== null && (
                  // Item count is informational, not an alert — brand gold, not red.
                  <span
                    data-testid="cart-badge"
                    className="t-title absolute start-1/2 top-0 ms-1 flex h-[18px] min-w-[18px] -translate-y-1 items-center justify-center rounded-full bg-primary px-1 text-[11px] leading-none text-ink"
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
