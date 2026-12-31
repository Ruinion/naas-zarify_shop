'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MapPin, Pencil, Trash2, Truck, Train, Plane, CheckCircle } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@zarify/ui';
import { AddressForm, type SavedAddress } from '@/components/ui/AddressForm';
import { buildAddressPayload } from '@/lib/address';
import { Card, CardHeader, CardTitle, CardContent } from '@zarify/ui';
import { useCartStore } from '@/store/cart';
import { useAuthStore } from '@/store/auth';
import type { DeliveryType } from '@zarify/shared-types';
import { trackPurchase } from '@/lib/analytics';
import { addressApi, orderFailureKey, ordersApi, type Address } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { interpolate, isolateLTR } from '@/lib/format';
import { roundMoney } from '@/lib/pricing';
import { optionFor, transitDays, useDeliveryQuote } from '@/lib/useDeliveryQuote';
import { useShell } from '@/components/shell/ShellProvider';

export default function CheckoutPage() {
  const { t, formatPrice, formatCatalogPrice } = useI18n();
  const router = useRouter();
  const { items, total, settlement, clearCart, totalWeight, totalVolume, hasSynced } = useCartStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isAuthReady = useAuthStore((s) => s.isReady);
  const { isMobile, ready: shellReady } = useShell();

  // Phones run the app's three-step checkout; this page stays the desktop flow.
  useEffect(() => {
    if (shellReady && isMobile) router.replace('/checkout/address');
  }, [shellReady, isMobile, router]);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<DeliveryType | null>(null);
  const { state: quote } = useDeliveryQuote(selectedAddress);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const [showNewAddress, setShowNewAddress] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    addressApi.list().then((a) => {
      setAddresses(a);
      if (a.length > 0) setSelectedAddress(a[0].id);
    }).catch(() => {});
  }, [isAuthReady, isAuthenticated, router]);

  // Keep the transport valid for the current address: the first available
  // one (fastest first) when the previous choice cannot reach it.
  useEffect(() => {
    if (quote.status !== 'done') return;
    const available = quote.quote.options.filter((o) => o.available);
    if (selectedType && available.some((o) => o.deliveryType === selectedType)) return;
    setSelectedType(available[0]?.deliveryType ?? null);
  }, [quote, selectedType]);

  const cartTotal = total();
  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const shippingWeight = (quote.status === 'done' ? quote.quote.totalWeightKg : totalWeight).toFixed(2);
  const shippingVolume = (quote.status === 'done' ? quote.quote.totalVolumeM3 : totalVolume).toFixed(3);
  const selectedOption = optionFor(quote, selectedType);

  const DELIVERY_TYPES = [
    { type: 'TRUCK',   icon: Truck, label: t('checkout.deliveryTruck') },
    { type: 'RAILWAY', icon: Train, label: t('checkout.deliveryRail') },
    { type: 'AIR',     icon: Plane, label: t('checkout.deliveryAir') },
  ] as const;
  const deliveryFee = selectedOption?.available ? selectedOption.cost ?? 0 : 0;
  // The cart is priced in yuan, delivery and the order in roubles: the goods
  // enter the total as the server's rouble settlement, the amount the order
  // will charge. Without it (no rate yet) there is no total to promise.
  const goodsRub = settlement?.subtotal ?? null;
  const grandTotal = goodsRub === null ? null : roundMoney(goodsRub + deliveryFee);
  const noOptions = quote.status === 'done' && !quote.quote.options.some((o) => o.available);

  const handleAddAddress = async (newAddr: SavedAddress) => {
    setIsSavingAddress(true);
    try {
      const addr = await addressApi.create(buildAddressPayload(newAddr));
      setAddresses((prev) => [...prev, addr]);
      setSelectedAddress(addr.id);
      setShowNewAddress(false);
    } catch {
      setError(t('checkout.failedAdd'));
    } finally {
      setIsSavingAddress(false);
    }
  };

  async function handleEditSave(newAddr: SavedAddress) {
    if (!editingAddress) return;
    setIsSavingAddress(true);
    try {
      const updated = await addressApi.update(editingAddress.id, buildAddressPayload(newAddr));
      setAddresses((prev) => prev.map((a) => (a.id === editingAddress.id ? updated : a)));
      setEditingAddress(null);
    } catch {
      setError(t('checkout.failedAdd'));
    } finally {
      setIsSavingAddress(false);
    }
  }

  async function handleDeleteConfirm(id: string) {
    try {
      await addressApi.remove(id);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      if (selectedAddress === id) setSelectedAddress(null);
      setDeletingAddressId(null);
    } catch {
      setError(t('checkout.failedAdd'));
    }
  }

  const handleSubmit = async () => {
    if (!selectedAddress || !selectedType || !selectedOption?.available) {
      setError(t('checkout.selectBoth'));
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      // The server prices delivery the same way the quote did.
      const order = await ordersApi.create({ addressId: selectedAddress, deliveryType: selectedType });
      trackPurchase(order);
      // `success` first: it stops the empty-cart redirect from racing this one.
      setSuccess(true);
      clearCart();
      router.replace(`/orders/${order.id}/pay`);
    } catch (err) {
      setError(t(orderFailureKey(err, 'checkout.failedOrder')));
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    // Until the server cart has arrived, empty means "not loaded yet" — a
    // signed-in reload must not be bounced to /cart. Guests go to /login above.
    if (!isAuthReady || !isAuthenticated || !hasSynced) return;
    if (items.length === 0 && !success) {
      router.replace('/cart');
    }
  }, [isAuthReady, isAuthenticated, hasSynced, items.length, success, router]);

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <CheckCircle className="mb-4 h-16 w-16 text-success" />
        <h2 className="font-display text-2xl font-medium text-cream">{t('checkout.orderPlaced')}</h2>
        <p className="mt-2 text-cream/40">{t('checkout.orderSuccess')}</p>
        <div className="mt-6 flex gap-3">
          <Button onClick={() => router.push('/orders')}>{t('checkout.viewOrders')}</Button>
          <Button variant="outline" onClick={() => router.push('/catalog')}>
            {t('checkout.continueShopping')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center gap-3">
        <Link href="/cart" className="text-cream/40 transition-colors hover:text-primary">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-display text-2xl font-medium text-cream">{t('checkout.title')}</h1>
      </div>

      {error && (
        <div className="mb-6 rounded-lg bg-error/10 px-4 py-3 text-sm text-error">{error}</div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5 text-primary" /> {t('checkout.deliveryAddress')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`rounded-lg border transition-colors ${
                    selectedAddress === addr.id
                      ? 'border-primary bg-primary/5'
                      : 'border-primary/10'
                  }`}
                >
                  {editingAddress?.id === addr.id ? (
                    <div className="p-4">
                      <AddressForm
                        initial={addr}
                        onSave={handleEditSave}
                        onCancel={() => setEditingAddress(null)}
                        isSaving={isSavingAddress}
                      />
                    </div>
                  ) : (
                    <div className="flex items-start gap-3 p-4">
                      <input
                        type="radio"
                        name="address"
                        checked={selectedAddress === addr.id}
                        onChange={() => setSelectedAddress(addr.id)}
                        className="mt-1 cursor-pointer accent-[#D4AF37]"
                      />
                      <div className="flex-1 cursor-pointer" onClick={() => setSelectedAddress(addr.id)}>
                        <p className="text-sm font-semibold text-cream">{addr.label || t('profile.label')}</p>
                        <p className="text-sm text-cream/40">
                          {[{ RU: 'Россия', BY: 'Беларусь', TR: 'Турция', AF: 'Афганистан', CN: 'Китай' }[addr.country] ?? addr.country, addr.city, addr.street, addr.building].filter(Boolean).join(', ')}
                          {addr.apartment ? `, ${t('profile.apartment').toLowerCase()} ${addr.apartment}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          className="rounded p-1.5 text-cream/30 transition-colors hover:bg-cream/5 hover:text-cream/70"
                          onClick={() => setEditingAddress(addr)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {deletingAddressId === addr.id ? (
                          <div className="flex items-center gap-1.5 rounded-lg border border-error/20 bg-error/10 px-2 py-1">
                            <span className="text-xs text-cream/60">{t('profile.deleteConfirm')}</span>
                            <button onClick={() => handleDeleteConfirm(addr.id)} className="text-xs font-semibold text-error hover:text-error/80 transition-colors">✓</button>
                            <button onClick={() => setDeletingAddressId(null)} className="text-xs text-cream/40 transition-colors hover:text-cream/70">✕</button>
                          </div>
                        ) : (
                          <button
                            className="rounded p-1.5 text-cream/30 transition-colors hover:bg-error/10 hover:text-error"
                            onClick={() => setDeletingAddressId(addr.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {showNewAddress ? (
                <div className="rounded-lg border border-dashed border-primary/20 p-4">
                  <AddressForm
                    onSave={handleAddAddress}
                    onCancel={() => setShowNewAddress(false)}
                    isSaving={isSavingAddress}
                  />
                </div>
              ) : (
                <button
                  className="w-full rounded-lg border-2 border-dashed border-primary/15 py-3 text-[11px] font-medium uppercase tracking-wider text-cream/40 hover:border-primary hover:text-primary transition-colors"
                  onClick={() => setShowNewAddress(true)}
                >
                  {t('checkout.addNew')}
                </button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Truck className="h-5 w-5 text-primary" /> {t('checkout.deliveryMethod')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Delivery type selector */}
              <div className="flex gap-2">
                {DELIVERY_TYPES.map(({ type, icon: Icon, label }) => {
                  const option = optionFor(quote, type as DeliveryType);
                  const isSelected = selectedType === type && !!option?.available;
                  const disabled = !option?.available;
                  return (
                    <button
                      key={type}
                      disabled={disabled}
                      onClick={() => option?.available && setSelectedType(type as DeliveryType)}
                      className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 transition-colors ${
                        isSelected
                          ? 'border-primary bg-primary/8 text-primary'
                          : disabled
                          ? 'cursor-not-allowed border-primary/5 text-cream/20'
                          : 'border-primary/30 text-cream/70 hover:border-primary/60 hover:text-cream'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="text-xs font-medium">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Order parameters */}
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-cream/40">{t('checkout.quantity')}</span>
                  <span className="text-cream/70">{totalQty} {t('checkout.items')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cream/40">{t('checkout.weight')}</span>
                  <span className="text-cream/70">{shippingWeight} {t('checkout.weightKg')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cream/40">{t('checkout.volume')}</span>
                  <span className="text-cream/70">{shippingVolume} {t('checkout.volumeM3')}</span>
                </div>
              </div>

              {/* Selected transport: server price for this cart and address */}
              {selectedOption?.available && selectedType && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-cream/40">
                    {t('checkout.delivery')} · {interpolate(t('shell.coEstimated'), { days: isolateLTR(transitDays(selectedOption, selectedType)) })}
                    {selectedOption.shipments.length > 1
                      ? ` · ${interpolate(t('shell.checkoutShipmentsCount'), { count: selectedOption.shipments.length })}`
                      : ''}
                  </span>
                  <span className="font-semibold text-cream">{formatPrice(selectedOption.cost ?? 0)}</span>
                </div>
              )}
              {noOptions && (
                <p className="text-sm text-cream/60">{t('shell.checkoutNoDeliveryOptions')}</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="sticky top-[4.5rem] h-fit rounded-xl border border-primary/10 bg-surface p-6">
          <h2 className="font-display text-lg font-medium text-cream">{t('checkout.summary')}</h2>
          <div className="mt-4 space-y-2 border-t border-primary/5 pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-cream/40">{t('checkout.subtotal')}</span>
              <span className="font-semibold text-cream">
                {goodsRub !== null ? formatPrice(goodsRub) : formatCatalogPrice(cartTotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-cream/40">{t('checkout.delivery')}</span>
              <span className="font-semibold text-cream">{formatPrice(deliveryFee)}</span>
            </div>
          </div>
          <div className="mt-4 flex justify-between border-t border-primary/10 pt-4">
            <span className="text-base font-bold text-cream">{t('checkout.total')}</span>
            <span className="font-display text-xl font-medium text-primary">
              {grandTotal !== null ? formatPrice(grandTotal) : '…'}
            </span>
          </div>
          <Button className="mt-6 w-full" size="lg" disabled={isSubmitting || !selectedAddress || !selectedOption?.available} onClick={handleSubmit}>
            {isSubmitting ? t('checkout.placing') : t('checkout.placeOrder')}
          </Button>
        </div>
      </div>
    </div>

    </>
  );
}
