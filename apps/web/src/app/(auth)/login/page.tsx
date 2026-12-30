'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { REGISTRATION_ERRORS, canCancelRegistration, type CancelRegistrationDto } from '@zarify/shared-types';
import { useAuthStore } from '@/store/auth';
import { apiErrorInfo } from '@/lib/api';
import { Button } from '@zarify/ui';
import { Input } from '@zarify/ui';
import { Label } from '@zarify/ui';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { CancelRegistration } from '@/components/auth/CancelRegistration';
import { IonIcon } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

function safeReturnTo(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login') || raw.startsWith('/register')) {
    return '/';
  }
  return raw;
}

function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get('returnTo'));
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [showResubmitLink, setShowResubmitLink] = useState(false);
  // The credentials of a login refused only because the buyer is not approved:
  // the fields may change afterwards, what gets cancelled may not.
  const [cancellable, setCancellable] = useState<(CancelRegistrationDto & { rejected: boolean }) | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setShowResubmitLink(false);
    setCancellable(null);
    try {
      await login(email, password);
      router.push(returnTo);
    } catch (err) {
      const code = apiErrorInfo(err).code ?? '';
      const known = REGISTRATION_ERRORS[code];
      if (canCancelRegistration(code)) {
        setCancellable({ email: email.trim(), password, rejected: code === 'REGISTRATION_REJECTED' });
      }
      setShowResubmitLink(code === 'REGISTRATION_RESUBMIT');
      if (known?.field === 'account') {
        setError(t(`auth.${known.textKey}`));
        return;
      }
      setError(t('auth.loginError'));
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <CardContent className="space-y-4">
        {error && (
          <div className="space-y-2 rounded-lg bg-error/10 px-4 py-3 text-sm text-error">
            <p>{error}</p>
            {showResubmitLink ? (
              <Link
                href={`/resubmit?email=${encodeURIComponent(email.trim())}`}
                className="font-semibold underline underline-offset-2 hover:text-primary"
              >
                {t('auth.resubmitSubmit')}
              </Link>
            ) : null}
            {cancellable ? (
              <div>
                <CancelRegistration
                  credentials={{ email: cancellable.email, password: cancellable.password }}
                  rejected={cancellable.rejected}
                  onCancelled={() => {
                    setCancellable(null);
                    setError('');
                    setShowResubmitLink(false);
                    setPassword('');
                  }}
                />
              </div>
            ) : null}
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">{t('auth.email')}</Label>
          <Input
            id="email"
            type="email"
            placeholder="buyer@zarify.test"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">{t('auth.password')}</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
      </CardContent>
      <CardFooter className="flex-col gap-4">
        <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
          {isLoading ? t('auth.signingIn') : t('auth.signIn')}
        </Button>
        <p className="text-sm text-cream/40">
          <Link href="/forgot-password" className="font-semibold text-primary hover:text-primary-light">
            {t('auth.forgotPassword')}
          </Link>
        </p>
        <p className="text-sm text-cream/40">
          {t('auth.noAccount')}{' '}
          <Link href="/register" className="font-semibold text-primary hover:text-primary-light">
            {t('auth.register')}
          </Link>
        </p>
        {/* Reachable before signing in: store moderators check for them here. */}
        <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-cream/40">
          <Link href="/privacy" className="underline underline-offset-2 hover:text-primary">{t('legal.docs.privacy')}</Link>
          <Link href="/legal" className="underline underline-offset-2 hover:text-primary">{t('legal.title')}</Link>
        </nav>
      </CardFooter>
    </form>
  );
}

export default function LoginPage() {
  const { t } = useI18n();
  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      {/* Phones: full-bleed form under the app's stack header; desktop: the card. */}
      <StackHeader title={t('auth.loginTitle')} backHref="/login" className="w-full" />
      <Card className="w-full max-w-md max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t('auth.loginTitle')}</CardTitle>
          <CardDescription>{t('auth.loginDesc')}</CardDescription>
        </CardHeader>
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </Card>
    </div>
  );
}
