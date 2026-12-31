'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';

/** Routes reachable without a session (auth + legal documents linked from login). */
const PUBLIC_PREFIXES = [
  '/login',
  '/register',
  '/resubmit',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/account/delete',
  '/privacy',
  '/terms',
  '/offer',
  '/consent',
  '/legal',
] as const;

function isPublicPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return PUBLIC_PREFIXES.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Members-only storefront: guests are sent to login (with a safe returnTo).
 * Legal and auth screens stay public.
 *
 * Children always render on the server so product metadata, JSON-LD and
 * notFound() keep working for crawlers. The client hides the tree only after
 * the session check finishes — never during SSR (that used to strip Product
 * markup and turn missing products into empty 200s).
 */
export function AuthBoundary({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isReady = useAuthStore((s) => s.isReady);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const loadUser = useAuthStore((s) => s.loadUser);
  const [clientGate, setClientGate] = useState(false);

  useEffect(() => {
    setClientGate(true);
  }, []);

  useEffect(() => {
    void loadUser();
  }, [loadUser]);

  useEffect(() => {
    if (!isReady || isAuthenticated || isPublicPath(pathname)) return;
    const returnTo =
      pathname && pathname.startsWith('/') && !pathname.startsWith('//') && !isPublicPath(pathname)
        ? pathname
        : '/';
    router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }, [isReady, isAuthenticated, pathname, router]);

  if (clientGate && !isReady && !isPublicPath(pathname)) {
    return (
      <div className="flex flex-1 items-center justify-center py-24" aria-busy="true">
        <div className="h-8 w-8 animate-pulse rounded-full bg-primary/40" />
      </div>
    );
  }

  if (clientGate && isReady && !isAuthenticated && !isPublicPath(pathname)) {
    return null;
  }

  return <>{children}</>;
}
