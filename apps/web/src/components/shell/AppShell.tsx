'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useCheckoutStore } from '@/store/checkout';
import { useFavoritesStore } from '@/store/favorites';
import { useSearchStore } from '@/store/search';
import { BottomTabBar, isTabRoute } from './BottomTabBar';

/**
 * Page body plus the bottom tab bar. Mirrors the Expo router tree: the six
 * tab roots show the tab bar, every other route is a stack screen that draws
 * its own StackHeader and no tab bar. `html[data-tabbar]` lets CSS size the
 * bottom inset before React measures anything.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const tabRoot = isTabRoute(pathname);

  useEffect(() => {
    document.documentElement.dataset.tabbar = tabRoot ? '1' : '0';
  }, [tabRoot]);

  // Device-local stores (favorites, recent searches) are persisted in
  // localStorage. They rehydrate after mount so server and client markup
  // agree on the first render.
  useEffect(() => {
    void useFavoritesStore.persist?.rehydrate();
    void useSearchStore.persist?.rehydrate();
    void useCheckoutStore.persist?.rehydrate();
  }, []);

  return (
    <>
      <main className="flex flex-1 flex-col pb-[var(--shell-bottom-inset)] md:pb-0">{children}</main>
      {tabRoot ? <BottomTabBar /> : null}
    </>
  );
}
