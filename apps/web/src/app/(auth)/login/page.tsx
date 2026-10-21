'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { Button } from '@zarify/ui';
import { Input } from '@zarify/ui';
import { Label } from '@zarify/ui';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { StackHeader } from '@/components/shell/StackHeader';

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(email, password);
      router.push('/catalog');
    } catch {
      setError(t('auth.loginError'));
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      {/* Phones: full-bleed form under the app's stack header; desktop: the card. */}
      <StackHeader title={t('auth.loginTitle')} backHref="/" className="w-full" />
      <Card className="w-full max-w-md max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t('auth.loginTitle')}</CardTitle>
          <CardDescription>{t('auth.loginDesc')}</CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <div className="rounded-lg bg-error/10 px-4 py-3 text-sm text-error">
                {error}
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
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </CardContent>
          <CardFooter className="flex-col gap-4">
            <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
              {isLoading ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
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
      </Card>
    </div>
  );
}
