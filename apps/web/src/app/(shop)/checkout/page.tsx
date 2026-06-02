'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, Truck, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AddressAutocomplete } from '@/components/ui/AddressAutocomplete';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useCartStore } from '@/store/cart';
import { useAuthStore } from '@/store/auth';
import { addressApi, deliveryApi, ordersApi, cartApi, type Address, type DeliveryTariff } from '@/lib/api';
import { Country } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';

export default function CheckoutPage() {
  const { t, formatPrice } = useI18n();
  const router = useRouter();
  const { items, total, clearCart } = useCartStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [tariffs, setTariffs] = useState<DeliveryTariff[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [selectedTariff, setSelectedTariff] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const [showNewAddress, setShowNewAddress] = useState(false);
  // `country` required by the API contract; defaults to RU.
  const [newAddr, setNewAddr] = useState<{
    label: string; city: string; street: string; building: string;
    apartment: string; zipCode: string; country: Country;
  }>({ label: '', city: '', street: '', building: '', apartment: '', zipCode: '', country: Country.RU });

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    addressApi.list().then((a) => {
      setAddresses(a);
      if (a.length > 0) setSelectedAddress(a[0].id);
    }).catch(() => {});
    deliveryApi.tariffs().then((t) => {
      setTariffs(t);
      if (t.length > 0) setSelectedTariff(t[0].id);
    }).catch(() => {});
  }, [isAuthenticated, router]);

  const cartTotal = total();
  const selectedDelivery = tariffs.find((t) => t.id === selectedTariff);
  const deliveryFee = selectedDelivery ? Number(selectedDelivery.fixedFee) : 0;
  const grandTotal = cartTotal + deliveryFee;

  const handleAddAddress = async () => {
    if (!newAddr.city || !newAddr.street || !newAddr.building) return;
    try {
      const addr = await addressApi.create(newAddr);
      setAddresses((prev) => [...prev, addr]);
      setSelectedAddress(addr.id);
      setShowNewAddress(false);
      setNewAddr({ label: '', city: '', street: '', building: '', apartment: '', zipCode: '', country: Country.RU });
    } catch {
      setError(t('checkout.failedAdd'));
    }
  };

  const handleSubmit = async () => {
    if (!selectedAddress || !selectedTariff) {
      setError(t('checkout.selectBoth'));
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      const tariff = tariffs.find((t) => t.id === selectedTariff);
      if (!tariff) {
        setError(t('checkout.selectBoth'));
        return;
      }
      // Sync local cart to server: clear first, then add all items
      await cartApi.clear();
      for (const item of items) {
        await cartApi.addItem(item.productId, item.quantity);
      }
      await ordersApi.create({ addressId: selectedAddress, country: tariff.country, deliveryType: tariff.deliveryType });
      clearCart();
      setSuccess(true);
    } catch {
      setError(t('checkout.failedOrder'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (items.length === 0 && !success) {
    router.replace('/cart');
    return null;
  }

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
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">{t('checkout.title')}</h1>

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
                <label
                  key={addr.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                    selectedAddress === addr.id
                      ? 'border-primary bg-primary/5'
                      : 'border-primary/10 hover:border-primary/25'
                  }`}
                >
                  <input
                    type="radio"
                    name="address"
                    checked={selectedAddress === addr.id}
                    onChange={() => setSelectedAddress(addr.id)}
                    className="mt-1 accent-[#D4AF37]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-cream">{addr.label || t('profile.label')}</p>
                    <p className="text-sm text-cream/40">
                      {addr.city}, {addr.street}, {addr.building}
                      {addr.apartment ? `, ${t('profile.apartment').toLowerCase()} ${addr.apartment}` : ''}
                    </p>
                  </div>
                </label>
              ))}

              {showNewAddress ? (
                <div className="space-y-3 rounded-lg border border-dashed border-primary/20 p-4">
                  <div>
                    <Label className="mb-1 block">{t('profile.label')}</Label>
                    <Input placeholder={t('checkout.labelPlaceholder')} value={newAddr.label} onChange={(e) => setNewAddr((p) => ({ ...p, label: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="mb-1 block">Address search</Label>
                    <AddressAutocomplete
                      onSelect={(a) => setNewAddr((p) => ({ ...p, city: a.city, street: a.street, building: a.building, zipCode: a.zipCode }))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>{t('profile.city')}</Label>
                      <Input placeholder={t('checkout.cityPlaceholder')} value={newAddr.city} onChange={(e) => setNewAddr((p) => ({ ...p, city: e.target.value }))} required />
                    </div>
                    <div>
                      <Label>{t('profile.street')}</Label>
                      <Input placeholder={t('checkout.streetPlaceholder')} value={newAddr.street} onChange={(e) => setNewAddr((p) => ({ ...p, street: e.target.value }))} required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>{t('profile.building')}</Label>
                      <Input placeholder="12" value={newAddr.building} onChange={(e) => setNewAddr((p) => ({ ...p, building: e.target.value }))} required />
                    </div>
                    <div>
                      <Label>{t('profile.apartment')}</Label>
                      <Input placeholder="5A" value={newAddr.apartment} onChange={(e) => setNewAddr((p) => ({ ...p, apartment: e.target.value }))} />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleAddAddress}>{t('checkout.saveAddress')}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setShowNewAddress(false)}>{t('profile.cancel')}</Button>
                  </div>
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
            <CardContent className="space-y-3">
              {tariffs.map((tariff) => (
                <label
                  key={tariff.id}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border p-4 transition-colors ${
                    selectedTariff === tariff.id
                      ? 'border-primary bg-primary/5'
                      : 'border-primary/10 hover:border-primary/25'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input type="radio" name="tariff" checked={selectedTariff === tariff.id} onChange={() => setSelectedTariff(tariff.id)} className="accent-[#D4AF37]" />
                    <div>
                      <p className="text-sm font-semibold text-cream">{tariff.country} — {tariff.deliveryType}</p>
                      <p className="text-xs text-cream/40">{Number(tariff.ratePerKg)}/kg · {Number(tariff.ratePerM3)}/m³</p>
                    </div>
                  </div>
                  <span className="font-display text-sm font-medium text-cream">{formatPrice(tariff.fixedFee)}</span>
                </label>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="h-fit rounded-xl border border-primary/10 bg-surface p-6">
          <h2 className="font-display text-lg font-medium text-cream">{t('checkout.summary')}</h2>
          <div className="mt-4 space-y-2 text-sm">
            {items.map((item) => (
              <div key={item.productId} className="flex justify-between">
                <span className="truncate text-cream/50">{item.product.name} x{item.quantity}</span>
                <span className="shrink-0 font-medium text-cream">{formatPrice(item.product.basePrice * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2 border-t border-primary/5 pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-cream/40">{t('checkout.subtotal')}</span>
              <span className="font-semibold text-cream">{formatPrice(cartTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-cream/40">{t('checkout.delivery')}</span>
              <span className="font-semibold text-cream">{formatPrice(deliveryFee)}</span>
            </div>
          </div>
          <div className="mt-4 flex justify-between border-t border-primary/10 pt-4">
            <span className="text-base font-bold text-cream">{t('checkout.total')}</span>
            <span className="font-display text-xl font-medium text-primary">{formatPrice(grandTotal)}</span>
          </div>
          <Button className="mt-6 w-full" size="lg" disabled={isSubmitting || !selectedAddress || !selectedTariff} onClick={handleSubmit}>
            {isSubmitting ? t('checkout.placing') : t('checkout.placeOrder')}
          </Button>
        </div>
      </div>
    </div>
  );
}
