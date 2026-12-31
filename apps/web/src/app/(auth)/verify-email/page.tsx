'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { StackHeader } from '@/components/shell/StackHeader';

function VerifyBody() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = useState<'working' | 'ok' | 'bad'>('working');

  useEffect(() => {
    if (!token) {
      setStatus('bad');
      return;
    }
    void api
      .post('/auth/verify-email', { token })
      .then(() => setStatus('ok'))
      .catch(() => setStatus('bad'));
  }, [token]);

  return (
    <CardContent>
      <p className="t-body text-sm text-cream">
        {status === 'working' ? t('auth.verifyingEmail') : status === 'ok' ? t('auth.emailVerified') : t('auth.verifyInvalid')}
      </p>
      {status !== 'working' ? (
        <Link href="/login" className="mt-4 inline-block text-sm font-semibold text-primary">
          {t('auth.login')}
        </Link>
      ) : null}
    </CardContent>
  );
}

export default function VerifyEmailPage() {
  const { t } = useI18n();
  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      <StackHeader title={t('auth.verifyEmail')} backHref="/login" className="w-full" />
      <Card className="w-full max-w-md max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t('auth.verifyEmail')}</CardTitle>
          <CardDescription>{t('auth.verifyEmailDesc')}</CardDescription>
        </CardHeader>
        <Suspense fallback={null}>
          <VerifyBody />
        </Suspense>
      </Card>
    </div>
  );
}
