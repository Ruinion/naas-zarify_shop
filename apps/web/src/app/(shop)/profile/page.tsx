'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { User, MapPin, LogOut, Pencil, Trash2, Plus } from 'lucide-react';
import { Button } from '@zarify/ui';
import { Card, CardHeader, CardTitle, CardContent } from '@zarify/ui';
import { AddressMapForm, type SavedAddress } from '@/components/ui/AddressMapForm';
import { useAuthStore } from '@/store/auth';
import { addressApi, type Address } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { ProfileMobile } from '@/components/profile/ProfileMobile';
import { useShell } from '@/components/shell/ShellProvider';

/** The app's Profile tab on phones (guests welcome); the account page on desktop. */
export default function ProfilePage() {
  const { isMobile, ready } = useShell();
  if (!ready) return null;
  return isMobile ? <ProfileMobile /> : <ProfileDesktop />;
}

function buildPayload(addr: SavedAddress) {
  const { comment: _c, apartment, building, zipCode, label, ...required } = addr;
  return {
    ...required,
    ...(label     ? { label }     : {}),
    ...(building  ? { building }  : {}),
    ...(apartment ? { apartment } : {}),
    ...(zipCode   ? { zipCode }   : {}),
  };
}

const COUNTRY_LABEL: Record<string, string> = { RU: 'Россия', BY: 'Беларусь', TR: 'Türkiye' };

function ProfileDesktop() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, isAuthenticated, isReady: isAuthReady, logout } = useAuthStore();

  const [addresses, setAddresses]           = useState<Address[]>([]);
  const [showNew, setShowNew]               = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [isSaving, setIsSaving]             = useState(false);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!isAuthenticated) { router.replace('/login'); return; }
    addressApi.list().then(setAddresses).catch(() => {});
  }, [isAuthReady, isAuthenticated, router]);

  const handleAdd = async (addr: SavedAddress) => {
    setIsSaving(true);
    try {
      const created = await addressApi.create(buildPayload(addr));
      setAddresses((prev) => [...prev, created]);
      setShowNew(false);
    } catch {
      /* silent — map form shows its own saving state */
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSave = async (addr: SavedAddress) => {
    if (!editingAddress) return;
    setIsSaving(true);
    try {
      const updated = await addressApi.update(editingAddress.id, buildPayload(addr));
      setAddresses((prev) => prev.map((a) => (a.id === editingAddress.id ? updated : a)));
      setEditingAddress(null);
    } catch {
      /* silent */
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await addressApi.remove(id);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch {
      /* silent */
    }
  };

  const handleLogout = () => { logout(); router.push('/'); };

  if (!isAuthenticated) return null;

  const activeForm = showNew || !!editingAddress;

  return (
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">{t('profile.title')}</h1>

      <div className="grid gap-8 lg:grid-cols-[380px_1fr]">

        {/* ── Left column: account info + sign-out ── */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <User className="h-5 w-5 text-primary" />
                {t('profile.accountInfo')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">
                    {t('profile.name')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-cream">{user?.fullName || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">
                    {t('profile.phone')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-cream">{user?.phone || '—'}</p>
                </div>
                {user?.email && (
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">
                      {t('profile.email')}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-cream">{user.email}</p>
                  </div>
                )}
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cream/40">
                    {t('profile.role')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold capitalize text-cream">
                    {user?.role?.toLowerCase()}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Button variant="outline" className="w-full gap-2" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            {t('profile.signOut')}
          </Button>
        </div>

        {/* ── Right column: addresses ── */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-lg">
              <span className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-primary" />
                {t('profile.addresses')}
              </span>
              {!activeForm && (
                <Button size="sm" variant="ghost" onClick={() => setShowNew(true)}>
                  <Plus className="mr-1 h-4 w-4" />
                  {t('profile.add')}
                </Button>
              )}
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-4">

            {/* Saved address list — hidden while a form is open */}
            {!activeForm && (
              <>
                {addresses.length === 0 && (
                  <p className="py-6 text-center text-sm text-cream/30">
                    {t('profile.noAddresses')}
                  </p>
                )}
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex items-start justify-between rounded-lg border border-primary/10 p-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-cream">
                        {addr.label || t('profile.addresses')}
                      </p>
                      <p className="mt-0.5 text-sm text-cream/40">
                        {[
                          COUNTRY_LABEL[addr.country] ?? addr.country,
                          addr.city,
                          addr.street,
                          addr.building,
                        ].filter(Boolean).join(', ')}
                        {addr.apartment ? `, apt. ${addr.apartment}` : ''}
                      </p>
                    </div>
                    <div className="ml-3 flex shrink-0 gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setEditingAddress(addr)}
                        aria-label={t('profile.editAddress')}
                      >
                        <Pencil className="h-4 w-4 text-cream/40" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDelete(addr.id)}
                        aria-label={t('profile.deleteConfirm')}
                      >
                        <Trash2 className="h-4 w-4 text-cream/40 hover:text-error" />
                      </Button>
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* Add new address — map form */}
            {showNew && (
              <div>
                <p className="mb-4 text-sm font-semibold text-cream/70">
                  {t('profile.newAddress')}
                </p>
                <AddressMapForm
                  onSave={handleAdd}
                  onCancel={() => setShowNew(false)}
                  isSaving={isSaving}
                />
              </div>
            )}

            {/* Edit existing address — map form */}
            {editingAddress && (
              <div>
                <p className="mb-4 text-sm font-semibold text-cream/70">
                  {t('profile.editAddress')}
                </p>
                <AddressMapForm
                  onSave={handleEditSave}
                  onCancel={() => setEditingAddress(null)}
                  isSaving={isSaving}
                  initialLabel={editingAddress.label || ''}
                />
              </div>
            )}

          </CardContent>
        </Card>

      </div>
    </div>
  );
}
