'use client';

import { CategoryNav } from '@/components/catalog/CategoryNav';
import { SocialNetworks } from '@/components/contact/SocialNetworks';
import { HomeBanners } from '@/components/home/HomeBanners';
import { HomeMobile } from '@/components/home/HomeMobile';
import { ProductCardSkeleton, ProductGrid } from '@/components/catalog/ProductCardSkeleton';
import { useShell } from '@/components/shell/ShellProvider';

const SKELETON_ROWS = Array.from({ length: 6 }, (_, i) => i);

/**
 * Home is the one route whose React tree differs between shells: the app's
 * Home tab on phones, the filterable product grid on desktop. Until the
 * shell is known (first client render) a neutral grid skeleton stands in,
 * so server and client markup agree.
 */
export default function HomePage() {
  const { isMobile, ready } = useShell();

  if (!ready) {
    return (
      <div className="flex-1 pt-6">
        <ProductGrid>
          {SKELETON_ROWS.map((i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </ProductGrid>
      </div>
    );
  }

  if (isMobile) return <HomeMobile />;
  return (
    <>
      <HomeBanners variant="desktop" />
      <div className="mx-auto max-w-[95rem] px-4 sm:px-6 lg:px-8">
        <SocialNetworks className="mt-6 rounded-2xl border border-border bg-surface p-5" />
      </div>
      <CategoryNav />
    </>
  );
}
