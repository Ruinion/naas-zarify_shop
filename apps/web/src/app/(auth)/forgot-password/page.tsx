'use client';

import { useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { StackHeader } from '@/components/shell/StackHeader';

/** Soft password recover: always shows success; mail is stubbed until SMTP is wired. */
export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setDone(true);
    } catch {
      setDone(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      <StackHeader title={t('auth.forgotPassword')} backHref="/login" className="w-full" />
      <Card className="w-full max-w-md max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t('auth.forgotPassword')}</CardTitle>
          <CardDescription>{t('auth.forgotPasswordDesc')}</CardDescription>
        </CardHeader>
        {done ? (
          <CardContent>
            <p className="t-body text-sm text-cream">{t('auth.forgotPasswordSent')}</p>
          </CardContent>
        ) : (
          <form onSubmit={(e) => void submit(e)}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">{t('auth.email')}</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </CardContent>
            <CardFooter className="flex-col gap-4">
              <Button type="submit" className="w-full" size="lg" disabled={busy}>
                {busy ? t('auth.signingIn') : t('auth.sendResetLink')}
              </Button>
              <Link href="/login" className="text-sm font-semibold text-primary">
                {t('auth.login')}
              </Link>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
