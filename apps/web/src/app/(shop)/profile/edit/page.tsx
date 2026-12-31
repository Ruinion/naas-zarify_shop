'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { AvatarEditor } from '@/components/profile/AvatarEditor';
import { FormField, PrimaryButton } from '@/components/shell/FormField';
import { StackHeader } from '@/components/shell/StackHeader';
import { StickyFooter } from '@/components/shell/StickyFooter';

/**
 * The app's Edit Profile screen: avatar initial, name / company / phone
 * fields, and a sticky Save button. PATCH /profile, then the auth store is
 * refreshed so the Profile tab shows the new name.
 */
export default function EditProfilePage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, isAuthenticated, isReady, loadUser } = useAuthStore();
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) router.replace('/login');
  }, [isReady, isAuthenticated, router]);

  // Seed once when the profile first arrives. Depend on user.id only so an
  // avatar upload (which refreshes the auth store) does not wipe in-progress edits.
  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName ?? '');
    setCompanyName(user.companyName ?? '');
    setPhone(user.phone ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: seed on identity, not every profile refresh
  }, [user?.id]);

  const save = async () => {
    setBusy(true);
    try {
      await api.patch('/profile', {
        fullName: fullName.trim() || null,
        companyName: companyName.trim() || null,
        phone: phone.trim() || null,
      });
      await loadUser();
      toast.success(t('shell.profileSaved'));
      router.back();
    } catch {
      toast.error(t('shell.profileSaveError'));
    } finally {
      setBusy(false);
    }
  };

  const initial = (fullName || companyName || user?.email || '?').charAt(0).toUpperCase();

  return (
    <form
      className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-xl md:px-6 md:py-8"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <StackHeader title={t('shell.profileEditProfile')} backHref="/profile" />
      <h1 className="t-hero hidden pb-4 text-cream md:block">{t('shell.profileEditProfile')}</h1>

      <div className="flex justify-center pb-2 pt-6">
        <AvatarEditor avatarUrl={user?.avatarUrl} initial={initial} size={72} editable />
      </div>

      <div className="space-y-4 px-4 pb-6 pt-4">
        <FormField
          label={t('profile.name')}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder={t('shell.profileNamePlaceholder')}
          autoComplete="name"
          autoCapitalize="words"
        />
        <FormField
          label={t('auth.companyName') === 'auth.companyName' ? t('shell.profileCompanyPlaceholder') : t('auth.companyName')}
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder={t('shell.profileCompanyPlaceholder')}
          autoComplete="organization"
        />
        <FormField
          label={t('profile.phone')}
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t('shell.profilePhonePlaceholder')}
          autoComplete="tel"
        />
      </div>

      <StickyFooter className="md:px-4">
        <PrimaryButton type="submit" busy={busy} disabled={!user}>
          {t('shell.profileSaveChanges')}
        </PrimaryButton>
      </StickyFooter>
    </form>
  );
}
