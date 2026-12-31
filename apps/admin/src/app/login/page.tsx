'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShoppingBag, Mail, Lock, AlertCircle } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useAdminI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  const login = useAuth((s) => s.login);
  const { t } = useAdminI18n();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) { setError(t('login.fillRequired')); return; }
    setLoading(true);
    setError('');
    try {
      await login(email, password);
      router.push('/');
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.message || t('login.error');
      setError(Array.isArray(msg) ? msg[0] : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-deep px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-gold-light">
            <ShoppingBag className="h-7 w-7 text-ink" />
          </div>
          <CardTitle>Naas-Zarify</CardTitle>
          <CardDescription>{t('login.subtitle')}</CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">{t('login.email')}</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/30" />
                <Input id="email" type="email" placeholder="manager@zarify.test"
                  value={email} onChange={(e) => setEmail(e.target.value)}
                  className="pl-10" autoComplete="email" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">{t('login.password')}</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/30" />
                <Input id="password" type="password" placeholder="••••••••"
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  className="pl-10" autoComplete="current-password" />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-error/20 bg-error/10 px-3 py-2 text-sm text-error">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <Button type="submit" size="lg" disabled={loading} className="mt-1 w-full">
              {loading ? t('login.signingIn') : t('login.signIn')}
            </Button>
          </form>

          {/* The demo seed's accounts exist only in local development; a
              production build drops this block entirely. */}
          {process.env.NODE_ENV === 'development' ? (
            <div className="mt-6 border-t border-primary/10 pt-5">
              <p className="mb-2 text-center text-[11px] uppercase tracking-widest text-cream/25">
                {t('login.demoAccounts')}
              </p>
              <div className="rounded-lg border border-primary/10 bg-surface-elevated px-4 py-3 text-xs leading-loose text-cream/50">
                <div><span className="text-cream/70">{t('login.demoManager')}</span> manager@zarify.test</div>
                <div><span className="text-cream/70">{t('login.demoOwner')}</span> owner@zarify.test</div>
                <div><span className="text-cream/70">{t('login.demoPassword')}</span> Test1234</div>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
