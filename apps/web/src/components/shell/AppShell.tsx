'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@zarify/ui';
import { isPrivatePath } from '@/lib/site';
import { useCheckoutStore } from '@/store/checkout';
import { useFavoritesStore } from '@/store/favorites';
import { useSearchStore } from '@/store/search';
import { ContactButton, isContactButtonShown } from '@/components/contact/ContactButton';
import { BottomTabBar, isTabRoute } from './BottomTabBar';

/**
 * Page body plus the bottom tab bar. Mirrors the Expo router tree: the six
 * tab roots show the tab bar, every other route is a stack screen that draws
 * its own StackHeader and no tab bar. `html[data-tabbar]` lets CSS size the
 * bottom inset before React measures anything.
 */
// Scroll offset of each tab root, like the native tabs that keep their
// position while you visit another one. Session-only; a reload starts at top.
const tabScroll = new Map<string, number>();
const RESTORE_RETRY_MS = [0, 120, 360];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const tabRoot = isTabRoute(pathname);

  useEffect(() => {
    document.documentElement.dataset.tabbar = tabRoot ? '1' : '0';
  }, [tabRoot]);

  // Remember where each tab was scrolled to, and return there when the tab
  // is opened again. Data may still be loading on return, so the restore is
  // retried a few times until the page is tall enough.
  useEffect(() => {
    if (!tabRoot || pathname === null) return;
    const path = pathname;
    const saved = tabScroll.get(path) ?? 0;
    const timers = saved > 0
      ? RESTORE_RETRY_MS.map((ms) =>
          window.setTimeout(() => {
            if (document.documentElement.scrollHeight - window.innerHeight >= saved) {
              window.scrollTo({ top: saved, behavior: 'instant' });
            }
          }, ms),
        )
      : [];
    const remember = () => tabScroll.set(path, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('scroll', remember);
    };
  }, [pathname, tabRoot]);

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
      {/* Phones: a flex column so tab screens can stretch and centre their
          empty states. Desktop: a plain block — in a flex column a page that
          centres itself with auto margins shrinks to its content width, which
          squeezed the catalog (filters + grid) into the middle of the screen. */}
      {/* Account, cart, checkout, chat and sign-in screens hold the buyer's
          personal data: Metrica's session recordings (Webvisor) show them
          masked (ym-hide-content), as the privacy policy §4.7 promises. */}
      {/* Where the floating «Написать» button shows, the page ends with room
          for it, so it never sits on the last card's buttons or a form's submit. */}
      <main
        className={cn(
          'flex flex-1 flex-col md:block',
          isContactButtonShown(pathname ?? '/')
            ? 'pb-[calc(var(--shell-bottom-inset)+72px)] md:pb-20'
            : 'pb-[var(--shell-bottom-inset)] md:pb-0',
          isPrivatePath(pathname) && 'ym-hide-content',
        )}
      >
        {children}
      </main>
      <ContactButton />
      {tabRoot ? <BottomTabBar /> : null}
    </>
  );
}
