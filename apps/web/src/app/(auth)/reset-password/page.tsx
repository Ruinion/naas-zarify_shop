'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { StackHeader } from '@/components/shell/StackHeader';

function ResetForm() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError(t('auth.resetInvalid'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.post('/auth/reset-password', { token, newPassword: password });
      router.replace('/login');
    } catch {
      setError(t('auth.resetInvalid'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)}>
      <CardContent className="space-y-4">
        {error ? <div className="rounded-lg bg-error/10 px-4 py-3 text-sm text-error">{error}</div> : null}
        <div className="space-y-2">
          <Label htmlFor="password">{t('auth.newPassword')}</Label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>
      </CardContent>
      <CardFooter className="flex-col gap-4">
        <Button type="submit" className="w-full" size="lg" disabled={busy || !token}>
          {t('auth.saveNewPassword')}
        </Button>
        <Link href="/login" className="text-sm font-semibold text-primary">
          {t('auth.login')}
        </Link>
      </CardFooter>
    </form>
  );
}

export default function ResetPasswordPage() {
  const { t } = useI18n();
  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      <StackHeader title={t('auth.resetPassword')} backHref="/login" className="w-full" />
      <Card className="w-full max-w-md max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t('auth.resetPassword')}</CardTitle>
          <CardDescription>{t('auth.resetPasswordDesc')}</CardDescription>
        </CardHeader>
        <Suspense fallback={null}>
          <ResetForm />
        </Suspense>
      </Card>
    </div>
  );
}
