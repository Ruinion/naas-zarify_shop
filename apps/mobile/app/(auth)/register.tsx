import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ScrollView,
  type TextInputProps,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  PHONE_PLACEHOLDERS,
  REGISTRATION_COUNTRIES,
  REGISTRATION_ERRORS,
  companySignupVerdict,
  formatPhoneInput,
  isValidTaxId,
  normalizePhone,
  phonePrefix,
} from '@zarify/shared-types';
import { authApi } from '@/lib/api';
import { setTokens } from '@/lib/auth';
import { getApiErrorInfo, getUserErrorMessage } from '@/lib/errors';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { toAsciiDigits } from '@/lib/formatters';
import { currentAppLanguage } from '@/lib/language';
import { tracking } from '@/lib/rtl';
import { CountryPicker } from '@/components/register/CountryPicker';
import { CompanyLookupBlock } from '@/components/register/CompanyLookupBlock';
import { ConsentRow } from '@/components/register/ConsentRow';
import type { CompanyLookupResponse, RegisterDto, SignupCountry } from '@/types';

// Same hero height as login.tsx so the logo does not jump between the two
// auth screens.
const HEADER_PADDING_BOTTOM = 32;
// Extra room under the last field so it can scroll fully above the keyboard.
const FORM_BOTTOM_PADDING = 24;

const LETTERS_RE = /^[а-яёА-ЯЁa-zA-Z\s\-']+$/;

type AccountType = 'INDIVIDUAL' | 'LEGAL';

function Field({ error, style, ...input }: TextInputProps & { error?: string }) {
  return (
    <View style={styles.field}>
      <TextInput
        style={[styles.input, !!error && styles.inputError, style]}
        placeholderTextColor={COLORS.textMuted}
        {...input}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

export default function RegisterScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [country, setCountry] = useState<SignupCountry | null>(null);
  const [accountType, setAccountType] = useState<AccountType>('INDIVIDUAL');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [consentOffer, setConsentOffer] = useState(false);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [consentPersonalData, setConsentPersonalData] = useState(false);
  const [consentProcessing, setConsentProcessing] = useState(false);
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
  }

  function validate(c: SignupCountry): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!normalizePhone(c, phone)) errs.phone = phone ? t('auth.phoneInvalid') : t('auth.required');
    if (!email.trim()) errs.email = t('auth.required');
    if (password.length < 8) errs.password = t('auth.passwordMin');
    if (confirm !== password) errs.confirm = t('auth.passwordMismatch');
    if (!consentOffer) errs.consents = t('auth.required');
    if (accountType === 'INDIVIDUAL') {
      if (!LETTERS_RE.test(lastName.trim())) errs.lastName = lastName.trim() ? t('auth.lettersOnly') : t('auth.required');
      if (!LETTERS_RE.test(firstName.trim())) errs.firstName = firstName.trim() ? t('auth.lettersOnly') : t('auth.required');
      if (middleName.trim() && !LETTERS_RE.test(middleName.trim())) errs.middleName = t('auth.lettersOnly');
      if (!consentPersonalData || !consentProcessing) errs.consents = t('auth.required');
    } else if (!isValidTaxId(c, taxId)) {
      errs.taxId = taxId ? t('auth.invalidTaxId') : t('auth.required');
    } else if (!lookup) {
      errs.taxId = t('auth.lookupFirst');
    } else if (lookup.status === 'NOT_FOUND') {
      errs.taxId = t('auth.companyNotFound');
    } else if (lookup.status === 'FOUND' && companySignupVerdict(lookup.company) === 'BLOCKED') {
      errs.taxId = t('auth.companyInactive');
    } else if (lookup.status === 'UNAVAILABLE' && !companyName.trim()) {
      errs.companyName = t('auth.required');
    }
    return errs;
  }

  function buildDto(c: SignupCountry): RegisterDto {
    const base = { country: c, email: email.trim(), password, phone, consentOffer };
    return accountType === 'INDIVIDUAL'
      ? {
          ...base,
          accountType: 'INDIVIDUAL',
          lastName: lastName.trim(),
          firstName: firstName.trim(),
          middleName: middleName.trim() || undefined,
          consentPersonalData,
          consentProcessing,
        }
      : {
          ...base,
          accountType: 'LEGAL',
          inn: taxId,
          companyName: lookup?.status === 'UNAVAILABLE' ? companyName.trim() : undefined,
        };
  }

  const handleRegister = async () => {
    if (!country) return;
    const errs = validate(country);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setLoading(true);
    try {
      await setTokens(await authApi.register(buildDto(country)));
      router.replace('/(tabs)');
    } catch (err) {
      const known = REGISTRATION_ERRORS[getApiErrorInfo(err).code ?? ''];
      if (known) setErrors({ [known.field]: t(`auth.${known.textKey}`) });
      else Alert.alert(t('common.errorTitle'), getUserErrorMessage(err, t('auth.registerError')));
    } finally {
      setLoading(false);
    }
  };

  const selected = REGISTRATION_COUNTRIES.find((c) => c.code === country);
  const lang = currentAppLanguage();
  const isIndividual = accountType === 'INDIVIDUAL';

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 40 }]}>
        <Text style={styles.logo} numberOfLines={1} adjustsFontSizeToFit>Naas-Zarify</Text>
        <Text style={styles.subtitle}>{country ? t('auth.createAccount') : t('auth.stepCountryTitle')}</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.form, { paddingBottom: insets.bottom + FORM_BOTTOM_PADDING }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {!country || !selected ? (
          <>
            <Text style={styles.stepDesc}>{t('auth.stepCountryDesc')}</Text>
            <CountryPicker onSelect={chooseCountry} />
          </>
        ) : (
          <>
            <View style={styles.countryRow}>
              <Text style={styles.countryName}>{selected.flag}  {selected.names[lang]}</Text>
              <TouchableOpacity onPress={() => chooseCountry(null)} accessibilityRole="button" style={styles.changeButton}>
                <Text style={styles.changeText}>{t('auth.change')}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.typeRow}>
              {(['INDIVIDUAL', 'LEGAL'] as const).map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[styles.typeCard, accountType === type && styles.typeCardActive]}
                  onPress={() => {
                    setAccountType(type);
                    setErrors({});
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: accountType === type }}
                >
                  <Text style={styles.typeTitle}>{type === 'INDIVIDUAL' ? t('auth.individual') : t('auth.legal')}</Text>
                  <Text style={styles.typeDesc}>{type === 'INDIVIDUAL' ? t('auth.individualDesc') : t('auth.legalDesc')}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {isIndividual ? (
              <>
                <Field placeholder={t('auth.lastName')} value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" error={errors.lastName} />
                <Field placeholder={t('auth.firstName')} value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" error={errors.firstName} />
                <Field placeholder={t('auth.middleName')} value={middleName} onChangeText={setMiddleName} textContentType="middleName" error={errors.middleName} />
              </>
            ) : (
              <>
                <CompanyLookupBlock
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
                <Text style={styles.sectionTitle}>{t('auth.contactTitle')}</Text>
              </>
            )}

            <Field
              placeholder={PHONE_PLACEHOLDERS[country]}
              value={phone}
              onFocus={() => {
                if (!phone) setPhone(`${phonePrefix(country)} `);
              }}
              // Persian keyboards emit ۰–۹; the mask works on ASCII digits.
              onChangeText={(v) => setPhone(formatPhoneInput(country, toAsciiDigits(v)))}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              style={styles.ltr}
              accessibilityLabel={t('auth.phone')}
              error={errors.phone}
            />
            <Field placeholder={t('auth.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" error={errors.email} />
            <Field placeholder={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" error={errors.password} />
            <Field placeholder={t('auth.confirmPassword')} value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" textContentType="newPassword" error={errors.confirm} />

            <View style={styles.consents}>
              {errors.consents ? <Text style={styles.errorText}>{errors.consents}</Text> : null}
              {isIndividual && (
                <>
                  <ConsentRow checked={consentPersonalData} onChange={setConsentPersonalData} label={t('auth.consentPersonalData')} />
                  <ConsentRow checked={consentProcessing} onChange={setConsentProcessing} label={t('auth.consentProcessing')} />
                </>
              )}
              <ConsentRow checked={consentOffer} onChange={setConsentOffer} label={t('auth.consentOffer')} />
            </View>

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{loading ? t('common.loading') : t('auth.register')}</Text>
            </TouchableOpacity>
          </>
        )}

        {/* The whole row is a 44pt-tall touchable, not just the 14px text. */}
        <TouchableOpacity style={styles.linkButton} onPress={() => router.back()} accessibilityRole="link">
          <Text style={styles.link}>
            {t('auth.haveAccount')} <Text style={styles.linkBold}>{t('auth.login')}</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  header: {
    backgroundColor: COLORS.surfaceDeep,
    paddingBottom: HEADER_PADDING_BOTTOM,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  logo: { fontSize: 34, fontFamily: FONTS.serifBold, color: COLORS.primary, letterSpacing: 3 },
  subtitle: {
    fontSize: 12,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    marginTop: 8,
    letterSpacing: tracking(2),
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  form: { padding: 24, gap: 16 },
  stepDesc: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim, lineHeight: 20, textAlign: 'center' },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surface,
    paddingStart: 14,
  },
  countryName: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  changeButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  changeText: { color: COLORS.primaryLight, fontFamily: FONTS.serifBold, fontSize: 14 },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    padding: 12,
    gap: 2,
  },
  typeCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.surfaceElevated },
  typeTitle: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.cream },
  typeDesc: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },
  sectionTitle: {
    marginTop: 4,
    fontSize: 11,
    fontFamily: FONTS.serif,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: tracking(2),
  },
  field: { gap: 6 },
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
  // Phone numbers read left to right in every language, Persian included.
  ltr: { writingDirection: 'ltr' },
  inputError: { borderColor: COLORS.error },
  errorText: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.error },
  consents: { gap: 4, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.input, padding: 12 },
  button: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
  linkButton: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  link: { textAlign: 'center', fontFamily: FONTS.serif, color: COLORS.creamDim },
  linkBold: { color: COLORS.primaryLight, fontFamily: FONTS.serifBold },
});
