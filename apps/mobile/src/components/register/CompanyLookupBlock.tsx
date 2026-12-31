import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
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

const TAX_HINT_KEY: Record<SignupCountry, string> = {
  RU: 'auth.taxIdHintRu',
  BY: 'auth.taxIdHintBy',
  TR: 'auth.taxIdHintTr',
  AF: 'auth.taxIdHintAf',
  CN: 'auth.taxIdHintCn',
};
import { registryApi } from '@/lib/api';
import { getApiErrorInfo } from '@/lib/errors';
import { toAsciiDigits } from '@/lib/formatters';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

interface CompanyLookupBlockProps {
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
export function CompanyLookupBlock(props: CompanyLookupBlockProps) {
  const { country, taxId, result } = props;
  const { t } = useTranslation();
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
      const { status } = getApiErrorInfo(err);
      setRequestError(status === 429 ? t('auth.tooManyLookups') : status === 400 ? t('auth.invalidTaxId') : t('auth.registerError'));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }

  const error = requestError || props.taxIdError;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.taxInput, !!error && styles.inputError]}
          placeholder={`${TAX_ID_LABELS[country]} · ${TAX_ID_PLACEHOLDERS[country]}`}
          placeholderTextColor={COLORS.textMuted}
          value={taxId}
          // Persian keyboards emit ۰–۹; the register expects ASCII. CN allows letters.
          onChangeText={(v) => {
            // A new number invalidates the previous answer and any lookup in flight.
            latest.current += 1;
            setLoading(false);
            const raw = toAsciiDigits(v).toUpperCase();
            const cleaned = country === 'CN' ? raw.replace(/[^0-9A-Z]/g, '') : raw.replace(/\D/g, '');
            props.onTaxIdChange(cleaned.slice(0, TAX_ID_MAX_LENGTH[country]));
            props.onResult(null);
            setRequestError('');
          }}
          keyboardType={country === 'CN' ? 'default' : 'number-pad'}
          autoCapitalize={country === 'CN' ? 'characters' : 'none'}
          maxLength={TAX_ID_MAX_LENGTH[country]}
          returnKeyType="search"
          onSubmitEditing={() => void find()}
          accessibilityLabel={TAX_ID_LABELS[country]}
        />
        <TouchableOpacity
          style={[styles.findButton, (loading || !taxId) && styles.disabled]}
          onPress={() => void find()}
          disabled={loading || !taxId}
          accessibilityRole="button"
        >
          {loading ? (
            <ActivityIndicator color={COLORS.ink} />
          ) : (
            <Text style={styles.findText} numberOfLines={1}>
              {t('auth.findCompany')}
            </Text>
          )}
        </TouchableOpacity>
      </View>
      <Text style={error ? styles.error : styles.hint}>
        {error || t(TAX_HINT_KEY[country])}
      </Text>

      {result?.status === 'FOUND' && <CompanyCard company={result.company} />}
      {result?.status === 'NOT_FOUND' && <Text style={styles.banner}>{t('auth.companyNotFound')}</Text>}
      {result?.status === 'UNAVAILABLE' && (
        <View style={styles.manual}>
          <Text style={styles.manualText}>{t('auth.registryUnavailable')}</Text>
          <TextInput
            style={[styles.input, !!props.companyNameError && styles.inputError]}
            placeholder={t('auth.companyName')}
            placeholderTextColor={COLORS.textMuted}
            value={props.companyName}
            onChangeText={props.onCompanyNameChange}
            textContentType="organizationName"
          />
          {props.companyNameError ? <Text style={styles.error}>{props.companyNameError}</Text> : null}
        </View>
      )}
    </View>
  );
}

const VERDICT_TEXT = { VERIFIED: 'auth.companyFound', REVIEW: 'auth.companyReview', BLOCKED: 'auth.companyInactive' } as const;
const VERDICT_COLOR = { VERIFIED: COLORS.success, REVIEW: COLORS.warning, BLOCKED: COLORS.error } as const;

function CompanyCard({ company }: { company: CompanyInfo }) {
  const { t } = useTranslation();
  const verdict = companySignupVerdict(company);
  const rows: [string, string | null][] = [
    [t('auth.kpp'), company.kpp],
    [t('auth.ogrn'), company.ogrn],
    [t('auth.address'), company.address],
    [t('auth.director'), company.kind === 'LEGAL' ? company.directorName : null],
  ];
  return (
    <View style={[styles.card, verdict === 'BLOCKED' ? styles.cardInactive : styles.cardActive, { borderColor: VERDICT_COLOR[verdict] }]}>
      <Text style={[styles.cardStatus, { color: VERDICT_COLOR[verdict] }]}>
        {verdict === 'VERIFIED' ? '✓ ' : ''}
        {t(VERDICT_TEXT[verdict])}
      </Text>
      <Text style={styles.cardName}>
        {company.shortName ?? company.fullName}
        {company.kind === 'INDIVIDUAL' ? ` · ${t('auth.soleProprietor')}` : ''}
      </Text>
      {rows
        .filter(([, value]) => !!value)
        .map(([name, value]) => (
          <Text key={name} style={styles.cardRow}>
            <Text style={styles.cardLabel}>{name}: </Text>
            {value}
          </Text>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    padding: 16,
    fontSize: 16,
    fontFamily: FONTS.serif,
    color: COLORS.cream,
    backgroundColor: COLORS.field,
  },
  // Digits read left to right in every language, Persian included.
  taxInput: { flex: 1, writingDirection: 'ltr' },
  inputError: { borderColor: COLORS.error },
  findButton: {
    flexShrink: 0,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 88,
    maxWidth: 120,
  },
  disabled: { opacity: 0.5 },
  findText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold, textAlign: 'center' },
  hint: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.textMuted },
  error: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.error },
  banner: {
    backgroundColor: COLORS.errorSoft,
    color: COLORS.error,
    borderRadius: RADIUS.input,
    padding: 12,
    fontSize: 14,
    fontFamily: FONTS.serif,
  },
  manual: { gap: 8, borderWidth: 1, borderColor: COLORS.primaryDark, borderRadius: RADIUS.input, padding: 12 },
  manualText: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim, lineHeight: 19 },
  card: { borderWidth: 1, borderRadius: RADIUS.input, padding: 12, gap: 4 },
  cardActive: { borderColor: COLORS.success, backgroundColor: COLORS.surface },
  cardInactive: { borderColor: COLORS.error, backgroundColor: COLORS.errorSoft },
  cardStatus: { fontSize: 11, fontFamily: FONTS.serifBold, textTransform: 'uppercase' },
  cardName: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  cardRow: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.cream, lineHeight: 19 },
  cardLabel: { color: COLORS.textMuted },
});
