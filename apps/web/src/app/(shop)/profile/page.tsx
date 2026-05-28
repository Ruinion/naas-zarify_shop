'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { User, MapPin, LogOut, Pencil, Trash2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useAuthStore } from '@/store/auth';
import { addressApi, type Address } from '@/lib/api';

export default function ProfilePage() {
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuthStore();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ label: '', city: '', street: '', building: '', apartment: '' });

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    addressApi.list().then(setAddresses).catch(() => {});
  }, [isAuthenticated, router]);

  const resetForm = () => {
    setForm({ label: '', city: '', street: '', building: '', apartment: '' });
    setEditingId(null);
    setShowNew(false);
  };

  const handleSave = async () => {
    if (!form.city || !form.street || !form.building) return;
    try {
      if (editingId) {
        const updated = await addressApi.update(editingId, form);
        setAddresses((prev) => prev.map((a) => (a.id === editingId ? updated : a)));
      } else {
        const created = await addressApi.create(form);
        setAddresses((prev) => [...prev, created]);
      }
      resetForm();
    } catch {
      /* silent */
    }
  };

  const handleEdit = (addr: Address) => {
    setForm({
      label: addr.label || '',
      city: addr.city,
      street: addr.street,
      building: addr.building,
      apartment: addr.apartment || '',
    });
    setEditingId(addr.id);
    setShowNew(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await addressApi.remove(id);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch {
      /* silent */
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  if (!isAuthenticated) return null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">My Profile</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <User className="h-5 w-5 text-primary" /> Account Info
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">Name</p>
              <p className="mt-0.5 text-sm font-semibold text-cream">
                {user?.firstName} {user?.lastName}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">Phone</p>
              <p className="mt-0.5 text-sm font-semibold text-cream">{user?.phone}</p>
            </div>
            {user?.email && (
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">Email</p>
                <p className="mt-0.5 text-sm font-semibold text-cream">{user.email}</p>
              </div>
            )}
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">Role</p>
              <p className="mt-0.5 text-sm font-semibold capitalize text-cream">{user?.role?.toLowerCase()}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-lg">
            <span className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary" /> Addresses
            </span>
            {!showNew && (
              <Button size="sm" variant="ghost" onClick={() => setShowNew(true)}>
                <Plus className="mr-1 h-4 w-4" /> Add
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="flex items-start justify-between rounded-lg border border-primary/10 p-4"
            >
              <div>
                <p className="text-sm font-semibold text-cream">{addr.label || 'Address'}</p>
                <p className="text-sm text-cream/40">
                  {addr.city}, {addr.street}, {addr.building}
                  {addr.apartment ? `, apt. ${addr.apartment}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" onClick={() => handleEdit(addr)}>
                  <Pencil className="h-4 w-4 text-cream/40" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => handleDelete(addr.id)}>
                  <Trash2 className="h-4 w-4 text-cream/40 hover:text-error" />
                </Button>
              </div>
            </div>
          ))}

          {addresses.length === 0 && !showNew && (
            <p className="py-4 text-center text-sm text-cream/30">No saved addresses</p>
          )}

          {showNew && (
            <div className="space-y-3 rounded-lg border border-dashed border-primary/20 p-4">
              <p className="text-sm font-semibold text-cream/70">
                {editingId ? 'Edit Address' : 'New Address'}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Label</Label>
                  <Input
                    placeholder="Home, Office..."
                    value={form.label}
                    onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>City</Label>
                  <Input
                    placeholder="Moscow"
                    value={form.city}
                    onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                    required
                  />
                </div>
              </div>
              <div>
                <Label>Street</Label>
                <Input
                  placeholder="Tverskaya st."
                  value={form.street}
                  onChange={(e) => setForm((p) => ({ ...p, street: e.target.value }))}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Building</Label>
                  <Input
                    placeholder="12"
                    value={form.building}
                    onChange={(e) => setForm((p) => ({ ...p, building: e.target.value }))}
                    required
                  />
                </div>
                <div>
                  <Label>Apartment</Label>
                  <Input
                    placeholder="5A"
                    value={form.apartment}
                    onChange={(e) => setForm((p) => ({ ...p, apartment: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={handleSave}>
                  {editingId ? 'Update' : 'Save'}
                </Button>
                <Button size="sm" variant="ghost" onClick={resetForm}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-8">
        <Button variant="outline" className="w-full gap-2" onClick={handleLogout}>
          <LogOut className="h-4 w-4" /> Sign Out
        </Button>
      </div>
    </div>
  );
}
