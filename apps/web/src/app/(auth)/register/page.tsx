'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore, type RegisterDto } from '@/store/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { useI18n } from '@/lib/i18n';

type AccountType = 'INDIVIDUAL' | 'LEGAL';

// ─── Phone formatting ────────────────────────────────────────────────────────

function formatPhone(digits: string): string {
  if (!digits) return '';
  if (digits[0] === '7' || digits[0] === '8') {
    const n = digits.replace(/^[78]/, '').slice(0, 10);
    let r = '+7';
    if (n.length > 0) r += ' (' + n.slice(0, 3);
    if (n.length >= 3) r += ')';
    if (n.length > 3) r += ' ' + n.slice(3, 6);
    if (n.length > 6) r += '-' + n.slice(6, 8);
    if (n.length > 8) r += '-' + n.slice(8, 10);
    return r;
  }
  if (digits.startsWith('375')) {
    const n = digits.slice(3, 12);
    let r = '+375';
    if (n.length > 0) r += ' (' + n.slice(0, 2);
    if (n.length >= 2) r += ')';
    if (n.length > 2) r += ' ' + n.slice(2, 5);
    if (n.length > 5) r += '-' + n.slice(5, 7);
    if (n.length > 7) r += '-' + n.slice(7, 9);
    return r;
  }
  if (digits.startsWith('90') && digits.length > 2) {
    const n = digits.slice(2, 12);
    let r = '+90';
    if (n.length > 0) r += ' (' + n.slice(0, 3);
    if (n.length >= 3) r += ')';
    if (n.length > 3) r += ' ' + n.slice(3, 6);
    if (n.length > 6) r += '-' + n.slice(6, 8);
    if (n.length > 8) r += '-' + n.slice(8, 10);
    return r;
  }
  return '+' + digits.slice(0, 15);
}

function handlePhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return formatPhone(digits);
}

const LETTERS_RE = /^[а-яёА-ЯЁa-zA-Z\s\-']+$/;

// ─── Component ───────────────────────────────────────────────────────────────

export default function RegisterPage() {
  const { t } = useI18n();
  const router = useRouter();
  const register = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);

  const [accountType, setAccountType] = useState<AccountType>('INDIVIDUAL');
  const [submitError, setSubmitError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Individual
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [indPhone, setIndPhone] = useState('');
  const [indEmail, setIndEmail] = useState('');
  const [indPassword, setIndPassword] = useState('');
  const [indConfirm, setIndConfirm] = useState('');
  const [consentPersonalData, setConsentPersonalData] = useState(false);
  const [consentProcessing, setConsentProcessing] = useState(false);
  const [consentOffer, setConsentOffer] = useState(false);

  // Legal
  const [companyName, setCompanyName] = useState('');
  const [inn, setInn] = useState('');
  const [legalPhone, setLegalPhone] = useState('');
  const [legalEmail, setLegalEmail] = useState('');
  const [legalPassword, setLegalPassword] = useState('');
  const [legalConfirm, setLegalConfirm] = useState('');
  const [legalConsentOffer, setLegalConsentOffer] = useState(false);

  function switchType(type: AccountType) {
    setAccountType(type);
    setFieldErrors({});
    setSubmitError('');
  }

  function validateIndividual(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!lastName.trim()) errs.lastName = t('auth.required');
    else if (!LETTERS_RE.test(lastName.trim())) errs.lastName = t('auth.lettersOnly');
    if (!firstName.trim()) errs.firstName = t('auth.required');
    else if (!LETTERS_RE.test(firstName.trim())) errs.firstName = t('auth.lettersOnly');
    if (middleName.trim() && !LETTERS_RE.test(middleName.trim())) errs.middleName = t('auth.lettersOnly');
    if (!indPhone) errs.indPhone = t('auth.required');
    if (!indEmail) errs.indEmail = t('auth.required');
    if (indPassword.length < 8) errs.indPassword = t('auth.passwordMin');
    if (indConfirm !== indPassword) errs.indConfirm = t('auth.passwordMismatch');
    if (!consentPersonalData || !consentProcessing || !consentOffer) errs.consents = t('auth.required');
    return errs;
  }

  function validateLegal(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!companyName.trim()) errs.companyName = t('auth.required');
    if (!inn.trim()) errs.inn = t('auth.required');
    else if (!/^\d{10}$|^\d{12}$/.test(inn.trim())) errs.inn = t('auth.innFormat');
    if (!legalPhone) errs.legalPhone = t('auth.required');
    if (!legalEmail) errs.legalEmail = t('auth.required');
    if (legalPassword.length < 8) errs.legalPassword = t('auth.passwordMin');
    if (legalConfirm !== legalPassword) errs.legalConfirm = t('auth.passwordMismatch');
    if (!legalConsentOffer) errs.legalConsents = t('auth.required');
    return errs;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError('');
    const errs = accountType === 'INDIVIDUAL' ? validateIndividual() : validateLegal();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      let dto: RegisterDto;
      if (accountType === 'INDIVIDUAL') {
        dto = {
          accountType: 'INDIVIDUAL',
          email: indEmail,
          password: indPassword,
          phone: indPhone || undefined,
          lastName: lastName.trim(),
          firstName: firstName.trim(),
          middleName: middleName.trim() || undefined,
          consentPersonalData,
          consentProcessing,
          consentOffer,
        };
      } else {
        dto = {
          accountType: 'LEGAL',
          email: legalEmail,
          password: legalPassword,
          phone: legalPhone || undefined,
          companyName: companyName.trim(),
          inn: inn.trim(),
          consentOffer: legalConsentOffer,
        };
      }
      await register(dto);
      router.push('/catalog');
    } catch {
      setSubmitError(t('auth.registerError'));
    }
  }

  const isIndividual = accountType === 'INDIVIDUAL';

  return (
    <div className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t('auth.registerTitle')}</CardTitle>
          <CardDescription className="mb-1">{t('auth.registerDesc')}</CardDescription>

          <div className="mx-auto mt-4 flex w-full rounded-lg border border-cream/10 bg-surface-deep p-1">
            <button
              type="button"
              onClick={() => switchType('INDIVIDUAL')}
              className={[
                'flex-1 rounded-md py-1.5 text-sm font-medium transition-colors',
                isIndividual ? 'bg-surface text-cream shadow-sm' : 'text-cream/60 hover:text-cream/90',
              ].join(' ')}
            >
              {t('auth.individual')}
            </button>
            <button
              type="button"
              onClick={() => switchType('LEGAL')}
              className={[
                'flex-1 rounded-md py-1.5 text-sm font-medium transition-colors',
                !isIndividual ? 'bg-surface text-cream shadow-sm' : 'text-cream/60 hover:text-cream/90',
              ].join(' ')}
            >
              {t('auth.legal')}
            </button>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {submitError && (
              <div className="rounded-lg bg-error/10 px-4 py-3 text-sm text-error">{submitError}</div>
            )}

            {isIndividual ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="lastName">{t('auth.lastName')} *</Label>
                  <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Петров" />
                  {fieldErrors.lastName && <p className="text-xs text-error">{fieldErrors.lastName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="firstName">{t('auth.firstName')} *</Label>
                  <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Иван" />
                  {fieldErrors.firstName && <p className="text-xs text-error">{fieldErrors.firstName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="middleName">{t('auth.middleName')}</Label>
                  <Input id="middleName" value={middleName} onChange={(e) => setMiddleName(e.target.value)} placeholder="Сергеевич" />
                  {fieldErrors.middleName && <p className="text-xs text-error">{fieldErrors.middleName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="indPhone">{t('auth.phone')} *</Label>
                  <Input id="indPhone" type="tel" value={indPhone} onChange={(e) => setIndPhone(handlePhoneInput(e.target.value))} placeholder="+7 (999) 123-45-67" />
                  {fieldErrors.indPhone && <p className="text-xs text-error">{fieldErrors.indPhone}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="indEmail">{t('auth.email')} *</Label>
                  <Input id="indEmail" type="email" value={indEmail} onChange={(e) => setIndEmail(e.target.value)} placeholder="ivan@example.com" />
                  {fieldErrors.indEmail && <p className="text-xs text-error">{fieldErrors.indEmail}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="indPassword">{t('auth.password')} *</Label>
                  <Input id="indPassword" type="password" value={indPassword} onChange={(e) => setIndPassword(e.target.value)} placeholder="Min. 8 символов" />
                  {fieldErrors.indPassword && <p className="text-xs text-error">{fieldErrors.indPassword}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="indConfirm">{t('auth.confirmPassword')} *</Label>
                  <Input id="indConfirm" type="password" value={indConfirm} onChange={(e) => setIndConfirm(e.target.value)} placeholder="Повторите пароль" />
                  {fieldErrors.indConfirm && <p className="text-xs text-error">{fieldErrors.indConfirm}</p>}
                </div>

                <div className="space-y-3 rounded-lg border border-cream/10 p-4">
                  {fieldErrors.consents && <p className="text-xs text-error">{fieldErrors.consents}</p>}
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={consentPersonalData} onChange={(e) => setConsentPersonalData(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                    <span className="text-sm text-cream/70">{t('auth.consentPersonalData')}</span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={consentProcessing} onChange={(e) => setConsentProcessing(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                    <span className="text-sm text-cream/70">{t('auth.consentProcessing')}</span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={consentOffer} onChange={(e) => setConsentOffer(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                    <span className="text-sm text-cream/70">{t('auth.consentOffer')}</span>
                  </label>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="companyName">{t('auth.companyName')} *</Label>
                  <Input id="companyName" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="ООО «Компания»" />
                  {fieldErrors.companyName && <p className="text-xs text-error">{fieldErrors.companyName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="inn">{t('auth.inn')} *</Label>
                  <Input id="inn" value={inn} onChange={(e) => setInn(e.target.value.replace(/\D/g, '').slice(0, 12))} placeholder="7701234567" inputMode="numeric" />
                  {fieldErrors.inn && <p className="text-xs text-error">{fieldErrors.inn}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="legalPhone">{t('auth.phone')} *</Label>
                  <Input id="legalPhone" type="tel" value={legalPhone} onChange={(e) => setLegalPhone(handlePhoneInput(e.target.value))} placeholder="+7 (999) 123-45-67" />
                  {fieldErrors.legalPhone && <p className="text-xs text-error">{fieldErrors.legalPhone}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="legalEmail">{t('auth.email')} *</Label>
                  <Input id="legalEmail" type="email" value={legalEmail} onChange={(e) => setLegalEmail(e.target.value)} placeholder="company@example.com" />
                  {fieldErrors.legalEmail && <p className="text-xs text-error">{fieldErrors.legalEmail}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="legalPassword">{t('auth.password')} *</Label>
                  <Input id="legalPassword" type="password" value={legalPassword} onChange={(e) => setLegalPassword(e.target.value)} placeholder="Min. 8 символов" />
                  {fieldErrors.legalPassword && <p className="text-xs text-error">{fieldErrors.legalPassword}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="legalConfirm">{t('auth.confirmPassword')} *</Label>
                  <Input id="legalConfirm" type="password" value={legalConfirm} onChange={(e) => setLegalConfirm(e.target.value)} placeholder="Повторите пароль" />
                  {fieldErrors.legalConfirm && <p className="text-xs text-error">{fieldErrors.legalConfirm}</p>}
                </div>

                <div className="rounded-lg border border-cream/10 p-4">
                  {fieldErrors.legalConsents && <p className="mb-2 text-xs text-error">{fieldErrors.legalConsents}</p>}
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={legalConsentOffer} onChange={(e) => setLegalConsentOffer(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                    <span className="text-sm text-cream/70">{t('auth.consentOffer')}</span>
                  </label>
                </div>
              </>
            )}
          </CardContent>

          <CardFooter className="flex-col gap-4">
            <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
              {isLoading ? t('auth.creatingAccount') : t('auth.createAccount')}
            </Button>
            <p className="text-sm text-cream/40">
              {t('auth.haveAccount')}{' '}
              <Link href="/login" className="font-semibold text-primary hover:text-primary-light">
                {t('auth.login')}
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
