'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addressApi, type Address } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { AddressForm, type SavedAddress } from '@/components/ui/AddressForm';
import { buildAddressPayload, formatAddressLine } from '@/lib/address';
import { ConfirmSheet } from '@/components/shell/ConfirmSheet';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

/**
 * The app's My Addresses screen: a list of saved addresses with edit /
 * delete, and the address-first form (standardised suggestions, optional
 * map point) for adding or editing one.
 */
export default function AddressesPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuthStore();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [mode, setMode] = useState<{ kind: 'list' } | { kind: 'new' } | { kind: 'edit'; address: Address }>({ kind: 'list' });
  const [deleting, setDeleting] = useState<Address | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    addressApi
      .list()
      .then(setAddresses)
      .catch(() => toast.error(t('shell.error')))
      .finally(() => setIsLoading(false));
  }, [isReady, isAuthenticated, router, t]);

  const handleSave = async (addr: SavedAddress) => {
    setIsSaving(true);
    try {
      if (mode.kind === 'edit') {
        const updated = await addressApi.update(mode.address.id, buildAddressPayload(addr));
        setAddresses((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      } else {
        const created = await addressApi.create(buildAddressPayload(addr));
        setAddresses((prev) => [...prev, created]);
      }
      setMode({ kind: 'list' });
    } catch {
      toast.error(t('shell.error'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await addressApi.remove(deleting.id);
      setAddresses((prev) => prev.filter((a) => a.id !== deleting.id));
    } catch {
      toast.error(t('shell.error'));
    } finally {
      setDeleting(null);
    }
  };

  const formOpen = mode.kind !== 'list';

  return (
    <div className="flex flex-1 flex-col pb-6 md:mx-auto md:w-full md:max-w-2xl md:px-6 md:py-8">
      <StackHeader
        title={t('shell.profileAddresses')}
        backHref="/profile"
        right={
          !formOpen ? (
            <button
              type="button"
              onClick={() => setMode({ kind: 'new' })}
              aria-label={t('profile.add')}
              data-testid="address-add"
              className="flex h-11 w-11 items-center justify-center text-primary"
            >
              <IonIcon name="add" size={26} />
            </button>
          ) : null
        }
      />
      <div className="hidden items-center justify-between pb-4 md:flex">
        <h1 className="t-hero text-cream">{t('shell.profileAddresses')}</h1>
        {!formOpen ? (
          <button type="button" onClick={() => setMode({ kind: 'new' })} className="t-strong h-10 rounded-xl bg-primary px-4 text-sm text-ink">
            {t('profile.add')}
          </button>
        ) : null}
      </div>

      {formOpen ? (
        <div className="px-4">
          <p className="t-strong pb-3 pt-2 text-base text-cream">
            {mode.kind === 'edit' ? t('profile.editAddress') : t('profile.newAddress')}
          </p>
          <AddressForm
            onSave={handleSave}
            onCancel={() => setMode({ kind: 'list' })}
            isSaving={isSaving}
            initial={mode.kind === 'edit' ? mode.address : null}
          />
        </div>
      ) : isLoading ? (
        <ul className="space-y-2.5 px-[14px] pt-2">
          {[0, 1].map((i) => (
            <li key={i} className="h-20 rounded-2xl border border-border bg-surface animate-pulse-soft" />
          ))}
        </ul>
      ) : addresses.length === 0 ? (
        <EmptyState
          icon="location-outline"
          title={t('profile.noAddresses')}
          action={
            <button type="button" onClick={() => setMode({ kind: 'new' })} className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('profile.add')}
            </button>
          }
        />
      ) : (
        <ul className="space-y-2.5 px-[14px] pt-2">
          {addresses.map((addr) => (
            <li key={addr.id} className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-4">
              <IonIcon name="location-outline" size={22} className="mt-0.5 shrink-0 text-primary-light" />
              <div className="min-w-0 flex-1">
                <p className="t-title text-[15px] text-cream">{addr.label || t('profile.addresses')}</p>
                <p className="t-body mt-0.5 text-sm text-cream-dim">{formatAddressLine(addr, t)}</p>
              </div>
              <div className="-me-2 flex shrink-0">
                <button
                  type="button"
                  onClick={() => setMode({ kind: 'edit', address: addr })}
                  aria-label={t('profile.editAddress')}
                  className="flex h-11 w-11 items-center justify-center text-cream-dim"
                >
                  <IonIcon name="create-outline" size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(addr)}
                  aria-label={t('shell.delete')}
                  className="flex h-11 w-11 items-center justify-center text-cream-dim"
                >
                  <IonIcon name="trash-outline" size={20} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmSheet
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t('profile.deleteConfirm')}
        message={deleting ? formatAddressLine(deleting, t) : undefined}
        confirmLabel={t('shell.delete')}
        cancelLabel={t('shell.cancel')}
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
