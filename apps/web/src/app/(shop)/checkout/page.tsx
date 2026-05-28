'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, Truck, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useCartStore } from '@/store/cart';
import { useAuthStore } from '@/store/auth';
import { addressApi, deliveryApi, ordersApi, type Address, type DeliveryTariff } from '@/lib/api';

export default function CheckoutPage() {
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
  const [newAddr, setNewAddr] = useState({ label: '', city: '', street: '', building: '', apartment: '' });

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
  const grandTotal = cartTotal + (selectedDelivery?.price ?? 0);

  const handleAddAddress = async () => {
    if (!newAddr.city || !newAddr.street || !newAddr.building) return;
    try {
      const addr = await addressApi.create(newAddr);
      setAddresses((prev) => [...prev, addr]);
      setSelectedAddress(addr.id);
      setShowNewAddress(false);
      setNewAddr({ label: '', city: '', street: '', building: '', apartment: '' });
    } catch {
      setError('Failed to add address');
    }
  };

  const handleSubmit = async () => {
    if (!selectedAddress || !selectedTariff) {
      setError('Please select an address and delivery method');
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      await ordersApi.create({ addressId: selectedAddress, deliveryTariffId: selectedTariff });
      clearCart();
      setSuccess(true);
    } catch {
      setError('Failed to place order. Please try again.');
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
        <h2 className="font-display text-2xl font-medium text-cream">Order placed!</h2>
        <p className="mt-2 text-cream/40">Your order has been submitted successfully.</p>
        <div className="mt-6 flex gap-3">
          <Button onClick={() => router.push('/orders')}>View Orders</Button>
          <Button variant="outline" onClick={() => router.push('/catalog')}>
            Continue Shopping
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">Checkout</h1>

      {error && (
        <div className="mb-6 rounded-lg bg-error/10 px-4 py-3 text-sm text-error">{error}</div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5 text-primary" /> Delivery Address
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
                    <p className="text-sm font-semibold text-cream">{addr.label || 'Address'}</p>
                    <p className="text-sm text-cream/40">
                      {addr.city}, {addr.street}, {addr.building}
                      {addr.apartment ? `, apt. ${addr.apartment}` : ''}
                    </p>
                  </div>
                </label>
              ))}

              {showNewAddress ? (
                <div className="space-y-3 rounded-lg border border-dashed border-primary/20 p-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Label</Label>
                      <Input placeholder="Home, Office..." value={newAddr.label} onChange={(e) => setNewAddr((p) => ({ ...p, label: e.target.value }))} />
                    </div>
                    <div>
                      <Label>City</Label>
                      <Input placeholder="Moscow" value={newAddr.city} onChange={(e) => setNewAddr((p) => ({ ...p, city: e.target.value }))} required />
                    </div>
                  </div>
                  <div>
                    <Label>Street</Label>
                    <Input placeholder="Tverskaya st." value={newAddr.street} onChange={(e) => setNewAddr((p) => ({ ...p, street: e.target.value }))} required />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Building</Label>
                      <Input placeholder="12" value={newAddr.building} onChange={(e) => setNewAddr((p) => ({ ...p, building: e.target.value }))} required />
                    </div>
                    <div>
                      <Label>Apartment</Label>
                      <Input placeholder="5A" value={newAddr.apartment} onChange={(e) => setNewAddr((p) => ({ ...p, apartment: e.target.value }))} />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleAddAddress}>Save Address</Button>
                    <Button size="sm" variant="ghost" onClick={() => setShowNewAddress(false)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <button
                  className="w-full rounded-lg border-2 border-dashed border-primary/15 py-3 text-[11px] font-medium uppercase tracking-wider text-cream/40 hover:border-primary hover:text-primary transition-colors"
                  onClick={() => setShowNewAddress(true)}
                >
                  + Add new address
                </button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Truck className="h-5 w-5 text-primary" /> Delivery Method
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
                      <p className="text-sm font-semibold text-cream">{tariff.name}</p>
                      <p className="text-xs text-cream/40">~{tariff.estimatedDays} business days</p>
                    </div>
                  </div>
                  <span className="font-display text-sm font-medium text-cream">${tariff.price.toFixed(2)}</span>
                </label>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="h-fit rounded-xl border border-primary/10 bg-surface p-6">
          <h2 className="font-display text-lg font-medium text-cream">Summary</h2>
          <div className="mt-4 space-y-2 text-sm">
            {items.map((item) => (
              <div key={item.productId} className="flex justify-between">
                <span className="truncate text-cream/50">{item.product.name} x{item.quantity}</span>
                <span className="shrink-0 font-medium text-cream">${(item.product.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2 border-t border-primary/5 pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-cream/40">Subtotal</span>
              <span className="font-semibold text-cream">${cartTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-cream/40">Delivery</span>
              <span className="font-semibold text-cream">${(selectedDelivery?.price ?? 0).toFixed(2)}</span>
            </div>
          </div>
          <div className="mt-4 flex justify-between border-t border-primary/10 pt-4">
            <span className="text-base font-bold text-cream">Total</span>
            <span className="font-display text-xl font-medium text-primary">${grandTotal.toFixed(2)}</span>
          </div>
          <Button className="mt-6 w-full" size="lg" disabled={isSubmitting || !selectedAddress || !selectedTariff} onClick={handleSubmit}>
            {isSubmitting ? 'Placing order...' : 'Place Order'}
          </Button>
        </div>
      </div>
    </div>
  );
}
