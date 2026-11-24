'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { RegisterOnMobileNotice } from '@/components/auth/register/RegisterOnMobileNotice';
import { IonIcon } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

function ResubmitForm() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [blockedHint, setBlockedHint] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Resubmit also needs camera shop photos — finish in the mobile app.
    setBlockedHint(true);
  }

  return (
    <form onSubmit={handleSubmit}>
      <CardContent className="space-y-4">
        <p className="text-sm leading-relaxed text-cream/60">{t('auth.resubmitDesc')}</p>

        <div className="space-y-2">
          <Label htmlFor="email">{t('auth.email')}</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">{t('auth.password')}</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="pe-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              aria-pressed={showPassword}
              className="absolute end-0 top-0 flex h-full w-11 items-center justify-center text-cream/50 hover:text-cream"
            >
              <IonIcon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} />
            </button>
          </div>
        </div>

        <RegisterOnMobileNotice path="resubmit" />
        {blockedHint ? <p className="text-sm text-error">{t('auth.registerOnMobile')}</p> : null}
      </CardContent>
      <CardFooter className="flex-col gap-4">
        <Button type="submit" className="w-full" size="lg">
          {t('auth.resubmitSubmit')}
        </Button>
        <p className="text-sm text-cream/40">
          <Link href="/login" className="font-semibold text-primary hover:text-primary-light">
            {t('auth.goToLogin')}
          </Link>
        </p>
      </CardFooter>
    </form>
  );
}

export default function ResubmitPage() {
  const { t } = useI18n();
  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      <StackHeader title={t('auth.resubmitTitle')} backHref="/login" className="w-full" />
      <Card className="w-full max-w-md max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t('auth.resubmitTitle')}</CardTitle>
          <CardDescription>{t('auth.registrationResubmit')}</CardDescription>
        </CardHeader>
        <Suspense fallback={null}>
          <ResubmitForm />
        </Suspense>
      </Card>
    </div>
  );
}
