'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  REGISTRATION_COUNTRIES,
  companySignupVerdict,
  isValidTaxId,
  normalizePhone,
  type CompanyLookupResponse,
  type LegalDocumentSlug,
  type SignupCountry,
} from '@zarify/shared-types';
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@zarify/ui';
import { authApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { CountryStep } from '@/components/auth/register/CountryStep';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { PhoneField } from '@/components/auth/register/PhoneField';
import { CompanyLookup } from '@/components/auth/register/CompanyLookup';
import {
  AccountTypeStep,
  type SignupAccountType,
} from '@/components/auth/register/AccountTypeStep';
import { RegisterOnMobileNotice } from '@/components/auth/register/RegisterOnMobileNotice';
import { IonIcon } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

interface TextFieldProps {
  id: string;
  label: string;
  required?: boolean;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  autoComplete?: string;
}

function TextField({
  id,
  label,
  required,
  type = 'text',
  value,
  onChange,
  placeholder,
  error,
  autoComplete,
}: TextFieldProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword ? (visible ? 'text' : 'password') : type;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required && ' *'}
      </Label>
      <div className="relative">
        <Input
          id={id}
          type={inputType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={!!error}
          className={isPassword ? 'pe-11' : undefined}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
            aria-pressed={visible}
            className="absolute end-0 top-0 flex h-full w-11 items-center justify-center text-cream/50 hover:text-cream"
          >
            <IonIcon name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} />
          </button>
        ) : null}
      </div>
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}

interface ConsentProps {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  docs: LegalDocumentSlug[];
}

function Consent({ id, checked, onChange, label, docs }: ConsentProps) {
  const { t } = useI18n();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
      />
      <div className="min-w-0 text-sm">
        <label htmlFor={id} className="cursor-pointer text-cream/70">
          {label}
        </label>
        <span className="mt-0.5 flex flex-wrap gap-x-3">
          {docs.map((slug) => (
            <Link
              key={slug}
              href={`/${slug}`}
              target="_blank"
              className="text-primary underline underline-offset-2 hover:text-primary-light"
            >
              {t(`legal.docs.${slug}`)}
            </Link>
          ))}
        </span>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  const { t, locale } = useI18n();

  const [country, setCountry] = useState<SignupCountry | null>(null);
  const [accountType, setAccountType] = useState<SignupAccountType | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [hasLocalManager, setHasLocalManager] = useState<boolean | null>(null);
  // Web cannot upload shop photos — form is for preview/guidance only.
  const [blockedHint, setBlockedHint] = useState(false);

  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [consentPersonalData, setConsentPersonalData] = useState(false);
  const [consentProcessing, setConsentProcessing] = useState(false);
  const [consentOffer, setConsentOffer] = useState(false);
  const [taxId, setTaxId] = useState('');
  const [lookup, setLookup] = useState<CompanyLookupResponse | null>(null);
  const [companyName, setCompanyName] = useState('');

  useEffect(() => {
    if (!country) {
      setHasLocalManager(null);
      return;
    }
    let cancelled = false;
    void authApi
      .registrationMeta(country)
      .then((meta) => {
        if (!cancelled) setHasLocalManager(meta.hasLocalManager);
      })
      .catch(() => {
        if (!cancelled) setHasLocalManager(null);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  function chooseCountry(next: SignupCountry | null) {
    setCountry(next);
    setAccountType(null);
    setPhone('');
    setTaxId('');
    setLookup(null);
    setCompanyName('');
    setErrors({});
    setBlockedHint(false);
  }

  function chooseAccountType(next: SignupAccountType | null) {
    setAccountType(next);
    setTaxId('');
    setLookup(null);
    setCompanyName('');
    setFirstName('');
    setLastName('');
    setErrors({});
    setBlockedHint(false);
  }

  function validateContacts(c: SignupCountry): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!normalizePhone(c, phone)) errs.phone = phone ? t('auth.phoneInvalid') : t('auth.required');
    if (!email.trim()) errs.email = t('auth.required');
    if (password.length < 8) errs.password = t('auth.passwordMin');
    if (confirm !== password) errs.confirm = t('auth.passwordMismatch');
    if (!consentPersonalData || !consentProcessing || !consentOffer) errs.consents = t('auth.required');
    return errs;
  }

  function validatePersonal(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!firstName.trim()) errs.firstName = t('auth.required');
    if (!lastName.trim()) errs.lastName = t('auth.required');
    return errs;
  }

  function validateBusiness(c: SignupCountry): Record<string, string> {
    if (!isValidTaxId(c, taxId)) return { taxId: taxId ? t('auth.invalidTaxId') : t('auth.required') };
    if (!lookup) return { taxId: t('auth.lookupFirst') };
    if (lookup.status === 'NOT_FOUND') return { taxId: t('auth.companyNotFound') };
    if (lookup.status === 'FOUND' && companySignupVerdict(lookup.company) === 'BLOCKED') {
      return { taxId: t('auth.companyInactive') };
    }
    if (lookup.status === 'UNAVAILABLE' && !companyName.trim()) return { companyName: t('auth.required') };
    return {};
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!country || !accountType) return;
    setBlockedHint(false);

    const errs = {
      ...validateContacts(country),
      ...(accountType === 'INDIVIDUAL' ? validatePersonal() : validateBusiness(country)),
    };
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    // Shop photos are camera-only on mobile — block PC/web completion.
    setBlockedHint(true);
  }

  const selected = REGISTRATION_COUNTRIES.find((c) => c.code === country);
  const headerTitle = country
    ? accountType
      ? t('auth.registerTitle')
      : t('auth.stepTypeTitle')
    : t('auth.stepCountryTitle');

  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      <StackHeader title={headerTitle} backHref="/login" className="w-full" />
      <Card className="w-full max-w-lg max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{headerTitle}</CardTitle>
          <CardDescription>
            {country
              ? accountType
                ? t('auth.registerDesc')
                : t('auth.stepTypeTitle')
              : t('auth.stepCountryDesc')}
          </CardDescription>
        </CardHeader>

        {!country || !selected ? (
          <>
            <CardContent>
              <CountryStep onSelect={chooseCountry} />
            </CardContent>
            <CardFooter className="justify-center">
              <p className="text-sm text-cream/40">
                {t('auth.haveAccount')}{' '}
                <Link href="/login" className="font-semibold text-primary hover:text-primary-light">
                  {t('auth.login')}
                </Link>
              </p>
            </CardFooter>
          </>
        ) : !accountType ? (
          <>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-cream/10 bg-surface-deep px-3 py-2">
                <span className="flex items-center gap-2 text-sm text-cream">
                  <CountryFlag code={selected.code} />
                  {selected.names[locale]}
                </span>
                <button
                  type="button"
                  onClick={() => chooseCountry(null)}
                  className="text-xs font-semibold uppercase tracking-wider text-primary hover:text-primary-light"
                >
                  {t('auth.change')}
                </button>
              </div>
              <AccountTypeStep onSelect={chooseAccountType} />
            </CardContent>
            <CardFooter className="justify-center">
              <p className="text-sm text-cream/40">
                {t('auth.haveAccount')}{' '}
                <Link href="/login" className="font-semibold text-primary hover:text-primary-light">
                  {t('auth.login')}
                </Link>
              </p>
            </CardFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-cream/10 bg-surface-deep px-3 py-2">
                <span className="flex items-center gap-2 text-sm text-cream">
                  <CountryFlag code={selected.code} />
                  {selected.names[locale]} ·{' '}
                  {accountType === 'INDIVIDUAL' ? t('auth.individual') : t('auth.legal')}
                </span>
                <button
                  type="button"
                  onClick={() => chooseAccountType(null)}
                  className="text-xs font-semibold uppercase tracking-wider text-primary hover:text-primary-light"
                >
                  {t('auth.change')}
                </button>
              </div>

              {hasLocalManager === false ? (
                <p className="rounded-lg border border-cream/15 bg-surface-deep px-3 py-2.5 text-sm text-cream/80">
                  {t('auth.noLocalOffice')}
                </p>
              ) : null}

              {accountType === 'LEGAL' ? (
                <CompanyLookup
                  country={country}
                  taxId={taxId}
                  onTaxIdChange={setTaxId}
                  result={lookup}
                  onResult={setLookup}
                  companyName={companyName}
                  onCompanyNameChange={setCompanyName}
                  taxIdError={errors.taxId}
                  companyNameError={errors.companyName}
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    id="firstName"
                    label={t('auth.firstName')}
                    required
                    value={firstName}
                    onChange={setFirstName}
                    autoComplete="given-name"
                    error={errors.firstName}
                  />
                  <TextField
                    id="lastName"
                    label={t('auth.lastName')}
                    required
                    value={lastName}
                    onChange={setLastName}
                    autoComplete="family-name"
                    error={errors.lastName}
                  />
                </div>
              )}

              <p className="pt-2 text-xs uppercase tracking-widest text-cream/40">{t('auth.contactTitle')}</p>

              <PhoneField
                id="phone"
                label={t('auth.phone')}
                country={country}
                value={phone}
                onChange={setPhone}
                error={errors.phone}
              />
              <TextField
                id="email"
                type="email"
                label={t('auth.email')}
                required
                value={email}
                onChange={setEmail}
                placeholder="buyer@example.com"
                autoComplete="email"
                error={errors.email}
              />
              <TextField
                id="password"
                type="password"
                label={t('auth.password')}
                required
                value={password}
                onChange={setPassword}
                placeholder="Min. 8"
                autoComplete="new-password"
                error={errors.password}
              />
              <TextField
                id="confirm"
                type="password"
                label={t('auth.confirmPassword')}
                required
                value={confirm}
                onChange={setConfirm}
                autoComplete="new-password"
                error={errors.confirm}
              />

              <RegisterOnMobileNotice />
              {blockedHint ? (
                <p className="text-sm text-error">{t('auth.registerOnMobile')}</p>
              ) : null}

              <div className="space-y-3 rounded-lg border border-cream/10 p-4">
                {errors.consents && <p className="text-xs text-error">{errors.consents}</p>}
                <Consent
                  id="consent-policy"
                  checked={consentPersonalData}
                  onChange={setConsentPersonalData}
                  label={t('auth.consentPersonalData')}
                  docs={['privacy']}
                />
                <Consent
                  id="consent-processing"
                  checked={consentProcessing}
                  onChange={setConsentProcessing}
                  label={t('auth.consentProcessing')}
                  docs={['consent']}
                />
                <Consent
                  id="consent-offer"
                  checked={consentOffer}
                  onChange={setConsentOffer}
                  label={t('auth.consentOffer')}
                  docs={['terms', 'offer']}
                />
              </div>
            </CardContent>

            <CardFooter className="flex-col gap-4">
              <Button type="submit" className="w-full" size="lg">
                {t('auth.createAccount')}
              </Button>
              <p className="text-sm text-cream/40">
                {t('auth.haveAccount')}{' '}
                <Link href="/login" className="font-semibold text-primary hover:text-primary-light">
                  {t('auth.login')}
                </Link>
              </p>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
