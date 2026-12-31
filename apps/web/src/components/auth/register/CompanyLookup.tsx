'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Input, Label } from '@zarify/ui';
import {
  TAX_ID_LABELS,
  TAX_ID_MAX_LENGTH,
  TAX_ID_PLACEHOLDERS,
  companySignupVerdict,
  isValidTaxId,
  type CompanyInfo,
  type CompanyLookupResponse,
  type SignupCountry,
} from '@zarify/shared-types';
import { apiErrorInfo, registryApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const TAX_HINT_KEY: Record<SignupCountry, string> = {
  RU: 'auth.taxIdHintRu',
  BY: 'auth.taxIdHintBy',
  TR: 'auth.taxIdHintTr',
  AF: 'auth.taxIdHintAf',
  CN: 'auth.taxIdHintCn',
};

interface CompanyLookupProps {
  country: SignupCountry;
  taxId: string;
  onTaxIdChange: (taxId: string) => void;
  /** Answer of the register for the current `taxId`; null = not looked up yet. */
  result: CompanyLookupResponse | null;
  onResult: (result: CompanyLookupResponse | null) => void;
  /** Typed only while the register is unavailable. */
  companyName: string;
  onCompanyNameChange: (name: string) => void;
  taxIdError?: string;
  companyNameError?: string;
}

/** ИНН / УНП field with "Find": fills the company from the state register. */
export function CompanyLookup(props: CompanyLookupProps) {
  const { country, taxId, result, taxIdError } = props;
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [requestError, setRequestError] = useState('');
  // Sequence of the lookup whose answer may still be shown. Editing the number,
  // switching country or leaving the form bumps it, so a late answer for an
  // older number never lands next to a newer one.
  const latest = useRef(0);
  useEffect(() => {
    latest.current += 1;
    setLoading(false);
  }, [country]);
  useEffect(() => () => {
    latest.current += 1;
  }, []);

  const label = TAX_ID_LABELS[country];
  const hint = t(TAX_HINT_KEY[country]);

  async function find() {
    if (loading) return;
    setRequestError('');
    if (!isValidTaxId(country, taxId)) {
      setRequestError(t('auth.invalidTaxId'));
      return;
    }
    const request = ++latest.current;
    setLoading(true);
    try {
      const answer = await registryApi.lookupCompany(country, taxId);
      if (request === latest.current) props.onResult(answer);
    } catch (err) {
      if (request !== latest.current) return;
      const { status } = apiErrorInfo(err);
      setRequestError(status === 429 ? t('auth.tooManyLookups') : status === 400 ? t('auth.invalidTaxId') : t('auth.registerError'));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }

  const error = requestError || taxIdError;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="taxId">{label} *</Label>
        <div className="flex gap-2">
          <Input
            id="taxId"
            value={taxId}
            inputMode={country === 'CN' ? 'text' : 'numeric'}
            autoCapitalize={country === 'CN' ? 'characters' : undefined}
            maxLength={TAX_ID_MAX_LENGTH[country]}
            placeholder={TAX_ID_PLACEHOLDERS[country]}
            aria-invalid={!!error}
            onChange={(e) => {
              // A new number invalidates the previous answer and any lookup in flight.
              latest.current += 1;
              setLoading(false);
              const raw = e.target.value.toUpperCase();
              const cleaned = country === 'CN' ? raw.replace(/[^0-9A-Z]/g, '') : raw.replace(/\D/g, '');
              props.onTaxIdChange(cleaned.slice(0, TAX_ID_MAX_LENGTH[country]));
              props.onResult(null);
              setRequestError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void find();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={() => void find()} disabled={loading || !taxId}>
            {loading ? t('auth.searching') : t('auth.findCompany')}
          </Button>
        </div>
        {error ? <p className="text-xs text-error">{error}</p> : <p className="text-xs text-cream/40">{hint}</p>}
      </div>

      {result?.status === 'FOUND' && <CompanyCard company={result.company} />}

      {result?.status === 'NOT_FOUND' && (
        <p className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">{t('auth.companyNotFound')}</p>
      )}

      {result?.status === 'UNAVAILABLE' && (
        <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
          <p className="text-sm text-cream/70">{t('auth.registryUnavailable')}</p>
          <Label htmlFor="companyName">{t('auth.companyName')} *</Label>
          <Input
            id="companyName"
            value={props.companyName}
            onChange={(e) => props.onCompanyNameChange(e.target.value)}
            placeholder="ООО «Компания»"
            aria-invalid={!!props.companyNameError}
          />
          {props.companyNameError && <p className="text-xs text-error">{props.companyNameError}</p>}
        </div>
      )}
    </div>
  );
}

const VERDICT_STYLE = {
  VERIFIED: { box: 'border-success/30 bg-success/5', text: 'text-success' },
  REVIEW: { box: 'border-amber-500/40 bg-amber-500/5', text: 'text-amber-500' },
  BLOCKED: { box: 'border-error/30 bg-error/5', text: 'text-error' },
} as const;

const VERDICT_TEXT = { VERIFIED: 'auth.companyFound', REVIEW: 'auth.companyReview', BLOCKED: 'auth.companyInactive' } as const;

function CompanyCard({ company }: { company: CompanyInfo }) {
  const { t } = useI18n();
  const verdict = companySignupVerdict(company);
  const rows: [string, string | null][] = [
    [t('auth.kpp'), company.kpp],
    [t('auth.ogrn'), company.ogrn],
    [t('auth.address'), company.address],
    [t('auth.director'), company.kind === 'LEGAL' ? company.directorName : null],
    [t('auth.registeredOn'), company.registeredAt ? new Date(company.registeredAt).toLocaleDateString() : null],
  ];

  return (
    <div className={`rounded-lg border p-3 ${VERDICT_STYLE[verdict].box}`}>
      <p className={`mb-1 text-[11px] font-medium uppercase tracking-wider ${VERDICT_STYLE[verdict].text}`}>
        {verdict === 'VERIFIED' ? '✓ ' : ''}
        {t(VERDICT_TEXT[verdict])}
      </p>
      <p className="text-sm font-semibold text-cream">
        {company.shortName ?? company.fullName}
        {company.kind === 'INDIVIDUAL' && (
          <span className="ml-2 rounded bg-cream/10 px-1.5 py-0.5 text-[10px] font-medium text-cream/70">{t('auth.soleProprietor')}</span>
        )}
      </p>
      {company.shortName && company.shortName !== company.fullName && (
        <p className="text-xs text-cream/50">{company.fullName}</p>
      )}
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows
          .filter(([, value]) => !!value)
          .map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-cream/40">{name}</dt>
              <dd className="text-cream/80">{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
