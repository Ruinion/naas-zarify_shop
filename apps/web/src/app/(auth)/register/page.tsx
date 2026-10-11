'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  REGISTRATION_COUNTRIES,
  companySignupVerdict,
  isValidTaxId,
  normalizePhone,
  type CompanyLookupResponse,
  type SignupCountry,
} from '@zarify/shared-types';
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@zarify/ui';
import { useAuthStore, type RegisterDto } from '@/store/auth';
import { apiErrorInfo } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { CountryStep } from '@/components/auth/register/CountryStep';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { PhoneField } from '@/components/auth/register/PhoneField';
import { CompanyLookup } from '@/components/auth/register/CompanyLookup';
import { registrationErrorView } from '@/components/auth/register/registration-errors';
import { StackHeader } from '@/components/shell/StackHeader';

type AccountType = 'INDIVIDUAL' | 'LEGAL';

const LETTERS_RE = /^[а-яёА-ЯЁa-zA-Z\s\-']+$/;

interface TextFieldProps {
  id: string;
  label: string;
  required?: boolean;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
}

function TextField({ id, label, required, type = 'text', value, onChange, placeholder, error }: TextFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}{required && ' *'}</Label>
      <Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-invalid={!!error} />
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}

function Consent({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
      <span className="text-sm text-cream/70">{children}</span>
    </label>
  );
}

export default function RegisterPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const register = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);

  const [country, setCountry] = useState<SignupCountry | null>(null);
  const [accountType, setAccountType] = useState<AccountType>('INDIVIDUAL');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');

  // Both account types
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [consentOffer, setConsentOffer] = useState(false);
  // Individual
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [consentPersonalData, setConsentPersonalData] = useState(false);
  const [consentProcessing, setConsentProcessing] = useState(false);
  // Business: the register's answer for the current tax number
  const [taxId, setTaxId] = useState('');
  const [lookup, setLookup] = useState<CompanyLookupResponse | null>(null);
  const [companyName, setCompanyName] = useState('');

  function chooseCountry(next: SignupCountry | null) {
    setCountry(next);
    // Phone masks and tax numbers differ per country.
    setPhone('');
    setTaxId('');
    setLookup(null);
    setCompanyName('');
    setErrors({});
    setSubmitError('');
  }

  function switchType(type: AccountType) {
    setAccountType(type);
    setErrors({});
    setSubmitError('');
  }

  function validateCommon(c: SignupCountry): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!normalizePhone(c, phone)) errs.phone = phone ? t('auth.phoneInvalid') : t('auth.required');
    if (!email.trim()) errs.email = t('auth.required');
    if (password.length < 8) errs.password = t('auth.passwordMin');
    if (confirm !== password) errs.confirm = t('auth.passwordMismatch');
    if (!consentOffer) errs.consents = t('auth.required');
    return errs;
  }

  function validateIndividual(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!lastName.trim()) errs.lastName = t('auth.required');
    else if (!LETTERS_RE.test(lastName.trim())) errs.lastName = t('auth.lettersOnly');
    if (!firstName.trim()) errs.firstName = t('auth.required');
    else if (!LETTERS_RE.test(firstName.trim())) errs.firstName = t('auth.lettersOnly');
    if (middleName.trim() && !LETTERS_RE.test(middleName.trim())) errs.middleName = t('auth.lettersOnly');
    if (!consentPersonalData || !consentProcessing) errs.consents = t('auth.required');
    return errs;
  }

  function validateBusiness(c: SignupCountry): Record<string, string> {
    if (!isValidTaxId(c, taxId)) return { taxId: taxId ? t('auth.invalidTaxId') : t('auth.required') };
    if (!lookup) return { taxId: t('auth.lookupFirst') };
    if (lookup.status === 'NOT_FOUND') return { taxId: t('auth.companyNotFound') };
    if (lookup.status === 'FOUND' && companySignupVerdict(lookup.company) === 'BLOCKED') return { taxId: t('auth.companyInactive') };
    if (lookup.status === 'UNAVAILABLE' && !companyName.trim()) return { companyName: t('auth.required') };
    return {};
  }

  function buildDto(c: SignupCountry): RegisterDto {
    const base = { country: c, email: email.trim(), password, phone, consentOffer };
    if (accountType === 'INDIVIDUAL') {
      return {
        ...base,
        accountType: 'INDIVIDUAL',
        lastName: lastName.trim(),
        firstName: firstName.trim(),
        middleName: middleName.trim() || undefined,
        consentPersonalData,
        consentProcessing,
      };
    }
    return {
      ...base,
      accountType: 'LEGAL',
      inn: taxId,
      // The server takes the register's company data; a typed name counts only
      // while the register is unavailable.
      companyName: lookup?.status === 'UNAVAILABLE' ? companyName.trim() : undefined,
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!country) return;
    setSubmitError('');
    const errs = {
      ...validateCommon(country),
      ...(accountType === 'INDIVIDUAL' ? validateIndividual() : validateBusiness(country)),
    };
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      await register(buildDto(country));
      router.push('/catalog');
    } catch (err) {
      const view = registrationErrorView(apiErrorInfo(err).code);
      if (view.field) setErrors({ [view.field]: t(view.key) });
      else setSubmitError(t(view.key));
    }
  }

  const selected = REGISTRATION_COUNTRIES.find((c) => c.code === country);
  const isIndividual = accountType === 'INDIVIDUAL';

  return (
    <div className="flex flex-1 flex-col items-center justify-start px-0 pb-8 md:min-h-[calc(100vh-10rem)] md:justify-center md:px-4 md:py-12">
      {/* Phones: full-bleed form under the app's stack header; desktop: the card. */}
      <StackHeader title={country ? t('auth.registerTitle') : t('auth.stepCountryTitle')} backHref="/login" className="w-full" />
      <Card className="w-full max-w-lg max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{country ? t('auth.registerTitle') : t('auth.stepCountryTitle')}</CardTitle>
          <CardDescription>{country ? t('auth.registerDesc') : t('auth.stepCountryDesc')}</CardDescription>
        </CardHeader>

        {!country || !selected ? (
          <>
            <CardContent>
              <CountryStep onSelect={chooseCountry} />
            </CardContent>
            <CardFooter className="justify-center">
              <p className="text-sm text-cream/40">
                {t('auth.haveAccount')}{' '}
                <Link href="/login" className="font-semibold text-primary hover:text-primary-light">{t('auth.login')}</Link>
              </p>
            </CardFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-cream/10 bg-surface-deep px-3 py-2">
                <span className="flex items-center gap-2 text-sm text-cream">
                  <CountryFlag code={selected.code} />
                  {selected.names[locale]}
                </span>
                <button type="button" onClick={() => chooseCountry(null)} className="text-xs font-semibold uppercase tracking-wider text-primary hover:text-primary-light">
                  {t('auth.change')}
                </button>
              </div>

              <div>
                <p className="mb-2 text-xs uppercase tracking-widest text-cream/40">{t('auth.stepTypeTitle')}</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['INDIVIDUAL', 'LEGAL'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => switchType(type)}
                      aria-pressed={accountType === type}
                      className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        accountType === type ? 'border-primary/60 bg-primary/10' : 'border-cream/10 hover:border-cream/25'
                      }`}
                    >
                      <span className="block text-sm font-semibold text-cream">{type === 'INDIVIDUAL' ? t('auth.individual') : t('auth.legal')}</span>
                      <span className="block text-xs text-cream/50">{type === 'INDIVIDUAL' ? t('auth.individualDesc') : t('auth.legalDesc')}</span>
                    </button>
                  ))}
                </div>
              </div>

              {submitError && <div className="rounded-lg bg-error/10 px-4 py-3 text-sm text-error">{submitError}</div>}

              {isIndividual ? (
                <>
                  <TextField id="lastName" label={t('auth.lastName')} required value={lastName} onChange={setLastName} placeholder="Петров" error={errors.lastName} />
                  <TextField id="firstName" label={t('auth.firstName')} required value={firstName} onChange={setFirstName} placeholder="Иван" error={errors.firstName} />
                  <TextField id="middleName" label={t('auth.middleName')} value={middleName} onChange={setMiddleName} placeholder="Сергеевич" error={errors.middleName} />
                </>
              ) : (
                <>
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
                  <p className="pt-2 text-xs uppercase tracking-widest text-cream/40">{t('auth.contactTitle')}</p>
                </>
              )}

              <PhoneField id="phone" label={t('auth.phone')} country={country} value={phone} onChange={setPhone} error={errors.phone} />
              <TextField id="email" type="email" label={t('auth.email')} required value={email} onChange={setEmail} placeholder={isIndividual ? 'ivan@example.com' : 'company@example.com'} error={errors.email} />
              <TextField id="password" type="password" label={t('auth.password')} required value={password} onChange={setPassword} placeholder="Min. 8" error={errors.password} />
              <TextField id="confirm" type="password" label={t('auth.confirmPassword')} required value={confirm} onChange={setConfirm} error={errors.confirm} />

              <div className="space-y-3 rounded-lg border border-cream/10 p-4">
                {errors.consents && <p className="text-xs text-error">{errors.consents}</p>}
                {isIndividual && (
                  <>
                    <Consent checked={consentPersonalData} onChange={setConsentPersonalData}>{t('auth.consentPersonalData')}</Consent>
                    <Consent checked={consentProcessing} onChange={setConsentProcessing}>{t('auth.consentProcessing')}</Consent>
                  </>
                )}
                <Consent checked={consentOffer} onChange={setConsentOffer}>{t('auth.consentOffer')}</Consent>
              </div>
            </CardContent>

            <CardFooter className="flex-col gap-4">
              <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
                {isLoading ? t('auth.creatingAccount') : t('auth.createAccount')}
              </Button>
              <p className="text-sm text-cream/40">
                {t('auth.haveAccount')}{' '}
                <Link href="/login" className="font-semibold text-primary hover:text-primary-light">{t('auth.login')}</Link>
              </p>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
