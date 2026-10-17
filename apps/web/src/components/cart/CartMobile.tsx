'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { interpolate, isolateLTR } from '@/lib/format';
import { discountPercent, lineTotal, resolveUnitPrice } from '@/lib/pricing';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useFavoritesStore } from '@/store/favorites';
import { toast } from '@/store/toast';
import { CatalogText } from '@/components/i18n/CatalogText';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon } from '@/components/shell/IonIcon';
import { ScreenTitle } from '@/components/shell/ScreenTitle';
import { Stepper } from '@/components/shell/Stepper';
import { StickyFooter } from '@/components/shell/StickyFooter';

type CartLine = ReturnType<typeof useCartStore.getState>['items'][number];

function CartRow({ item }: { item: CartLine }) {
  // Cart lines are catalog prices (yuan) until the order converts them.
  const { t, formatCatalogPrice } = useI18n();
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const isFavorite = useFavoritesStore((s) => s.items.some((p) => p.id === item.productId));
  const toggleFavorite = useFavoritesStore((s) => s.toggle);
  const { product, quantity } = item;
  const lot = item.lot ?? product.minOrderQty;
  // Variant lines carry their own unit price; simple lines follow the tiers.
  const priced = item.unitPrice !== undefined && item.variantId
    ? { basePrice: item.unitPrice, priceTiers: [] }
    : product;
  const unitPrice = resolveUnitPrice(priced, quantity);
  const pct = discountPercent(priced, quantity);
  const imageUrl = product.thumbnailUrl ?? undefined;

  const handleFavorite = () => {
    const added = toggleFavorite(product);
    toast.info(t(added ? 'shell.favoritesAdded' : 'shell.favoritesRemoved'));
  };

  return (
    <li className="flex gap-3.5 border-t border-border px-4 py-3.5">
      <Link
        href={`/product/${product.id}`}
        aria-label={product.name}
        className="relative h-[120px] w-24 shrink-0 overflow-hidden rounded-xl bg-surface-elevated"
      >
        {imageUrl ? (
          <Image src={imageUrl} alt="" fill sizes="96px" className="object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/placeholders/product.svg" alt="" className="h-full w-full object-cover opacity-80" />
        )}
      </Link>

      <div className="min-w-0 flex-1">
        {/* Line total leads: the number a buyer scans first when comparing lines. */}
        <p className="t-price truncate text-xl">{formatCatalogPrice(lineTotal(priced, quantity))}</p>
        <p className="t-body mt-0.5 line-clamp-2 text-[15px] leading-5 text-cream">
          <CatalogText text={product.name} textLang={product.nameLang} />
          {item.variantLabel ? <span className="text-cream-dim"> · {item.variantLabel}</span> : null}
        </p>
        <div className="mt-[3px] flex flex-wrap items-center gap-1.5">
          <span className="t-body truncate text-[13px] tabular-nums text-cream-dim">
            {interpolate(t('shell.unitLine'), {
              price: formatCatalogPrice(unitPrice),
              perUnit: t('shell.perUnit'),
              units: interpolate(t('shell.units'), { count: quantity }),
            })}
          </span>
          {pct > 0 ? (
            <span className="t-title rounded-[10px] bg-surface-elevated px-2 py-[3px] text-xs tabular-nums text-primary-light">
              {isolateLTR(interpolate(t('shell.discountPct'), { pct }))}
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            onClick={handleFavorite}
            aria-label={t(isFavorite ? 'shell.favoritesRemoveLabel' : 'shell.favoritesAddLabel')}
            aria-pressed={isFavorite}
            className="flex h-10 w-11 items-center justify-start"
          >
            <IonIcon
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={22}
              className={isFavorite ? 'text-primary-light' : 'text-cream'}
            />
          </button>
          <Stepper
            size="row"
            value={quantity}
            lot={lot}
            inCart
            onChange={(next) => void updateQuantity(item.productId, next, item.variantId)}
            onRemove={() => void removeItem(item.productId, item.variantId)}
          />
        </div>
      </div>
    </li>
  );
}

/**
 * The app's Cart tab: own big title, flat rows with hairline separators, the
 * stepper that turns into a trash can at the B2B minimum, and the sticky
 * total + Checkout bar above the tab bar.
 */
export function CartMobile() {
  const { t, formatCatalogPrice } = useI18n();
  const router = useRouter();
  const items = useCartStore((s) => s.items);
  const total = useCartStore((s) => s.total);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasItems = items.length > 0;
  const unitsTotal = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="flex flex-1 flex-col">
      <ScreenTitle>{t('shell.cartTitle')}</ScreenTitle>

      {hasItems ? (
        <ul className="pb-3">
          {items.map((item) => (
            <CartRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon="cart-outline"
          title={t('shell.cartEmpty')}
          action={
            <Link href="/" className="t-strong inline-flex h-[52px] items-center rounded-xl bg-primary px-7 text-[15px] text-ink">
              {t('shell.cartContinueShopping')}
            </Link>
          }
        />
      )}

      {hasItems ? (
        <StickyFooter>
          <div className="flex items-center gap-3.5">
            <div className="min-w-0 shrink">
              <p className="t-price truncate text-xl">{formatCatalogPrice(total())}</p>
              <p className="t-body mt-0.5 truncate text-[13px] tabular-nums text-cream-dim">
                {interpolate(t('shell.itemsLine'), { items: items.length, units: unitsTotal })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push(isAuthenticated ? '/checkout' : '/login')}
              className="t-strong flex h-[54px] min-w-[140px] flex-1 items-center justify-center rounded-xl bg-primary px-3 text-base text-ink active:opacity-85"
            >
              {isAuthenticated ? t('shell.cartCheckout') : t('cart.signInCheckout')}
            </button>
          </div>
        </StickyFooter>
      ) : null}
    </div>
  );
}
