import { useEffect, useState } from 'react';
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
  SHOP_PHOTOS_MIN,
  companySignupVerdict,
  formatPhoneInput,
  isValidTaxId,
  normalizePhone,
  phonePrefix,
} from '@zarify/shared-types';
import { authApi } from '@/lib/api';
import { getApiErrorInfo, getUserErrorMessage } from '@/lib/errors';
import { useCancelRegistration } from '@/lib/useCancelRegistration';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { toAsciiDigits } from '@/lib/formatters';
import { currentAppLanguage } from '@/lib/language';
import { tracking } from '@/lib/rtl';
import { PasswordField } from '@/components/PasswordField';
import { CountryPicker } from '@/components/register/CountryPicker';
import { CompanyLookupBlock } from '@/components/register/CompanyLookupBlock';
import { ConsentRow } from '@/components/register/ConsentRow';
import {
  AccountTypeStep,
  type SignupAccountType,
} from '@/components/register/AccountTypeStep';
import { ShopPhotosCapture } from '@/components/register/ShopPhotosCapture';
import { PendingApprovalView } from '@/components/register/PendingApprovalView';
import type { CompanyLookupResponse, RegisterDto, SignupCountry } from '@/types';

const HEADER_PADDING_BOTTOM = 32;
const FORM_BOTTOM_PADDING = 24;

const goToLogin = () => router.replace('/(auth)/login');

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
  const [accountType, setAccountType] = useState<SignupAccountType | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [hasLocalManager, setHasLocalManager] = useState<boolean | null>(null);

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
  const [shopPhotoUris, setShopPhotoUris] = useState<string[]>([]);
  const { cancelling, confirmCancel } = useCancelRegistration(goToLogin);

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
    setShopPhotoUris([]);
    setErrors({});
  }

  function chooseAccountType(next: SignupAccountType | null) {
    setAccountType(next);
    setTaxId('');
    setLookup(null);
    setCompanyName('');
    setFirstName('');
    setLastName('');
    setErrors({});
  }

  function validate(c: SignupCountry, type: SignupAccountType): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!normalizePhone(c, phone)) errs.phone = phone ? t('auth.phoneInvalid') : t('auth.required');
    if (!email.trim()) errs.email = t('auth.required');
    if (password.length < 8) errs.password = t('auth.passwordMin');
    if (confirm !== password) errs.confirm = t('auth.passwordMismatch');
    if (!consentPersonalData || !consentProcessing || !consentOffer) errs.consents = t('auth.required');
    if (shopPhotoUris.length < SHOP_PHOTOS_MIN) errs.shopPhotos = t('auth.shopPhotosCount');

    if (type === 'INDIVIDUAL') {
      if (!firstName.trim()) errs.firstName = t('auth.required');
      if (!lastName.trim()) errs.lastName = t('auth.required');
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

  function buildDto(c: SignupCountry, type: SignupAccountType, photoUrls: string[]): RegisterDto {
    const fullName =
      type === 'INDIVIDUAL'
        ? `${firstName.trim()} ${lastName.trim()}`.trim()
        : undefined;
    return {
      accountType: type,
      country: c,
      email: email.trim(),
      password,
      phone,
      fullName: fullName || undefined,
      inn: type === 'LEGAL' ? taxId : undefined,
      companyName:
        type === 'LEGAL' && lookup?.status === 'UNAVAILABLE' ? companyName.trim() : undefined,
      shopPhotoUrls: photoUrls,
      consentPersonalData,
      consentProcessing,
      consentOffer,
    };
  }

  const handleRegister = async () => {
    if (!country || !accountType) return;
    const errs = validate(country, accountType);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setLoading(true);
    try {
      const photoUrls = await authApi.uploadRegisterPhotos(shopPhotoUris);
      await authApi.register(buildDto(country, accountType, photoUrls));
      setSubmitted(true);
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

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 40 }]}>
        <Text style={styles.logo} numberOfLines={1} adjustsFontSizeToFit>
          Naas-Zarify
        </Text>
        <Text style={styles.subtitle}>
          {submitted
            ? t('auth.pendingTitle')
            : country
              ? t('auth.createAccount')
              : t('auth.stepCountryTitle')}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.form, { paddingBottom: insets.bottom + FORM_BOTTOM_PADDING }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {submitted ? (
          <PendingApprovalView
            onGoLogin={goToLogin}
            onCancel={() => confirmCancel({ email, password })}
            cancelling={cancelling}
          />
        ) : !country || !selected ? (
          <>
            <Text style={styles.stepDesc}>{t('auth.stepCountryDesc')}</Text>
            <CountryPicker onSelect={chooseCountry} />
          </>
        ) : !accountType ? (
          <>
            <View style={styles.countryRow}>
              <Text style={styles.countryName} numberOfLines={2}>
                {selected.flag}  {selected.names[lang]}
              </Text>
              <TouchableOpacity
                onPress={() => chooseCountry(null)}
                accessibilityRole="button"
                style={styles.changeButton}
              >
                <Text style={styles.changeText}>{t('auth.change')}</Text>
              </TouchableOpacity>
            </View>
            <AccountTypeStep onSelect={chooseAccountType} />
          </>
        ) : (
          <>
            <View style={styles.countryRow}>
              <Text style={styles.countryName} numberOfLines={2}>
                {selected.flag}  {selected.names[lang]} ·{' '}
                {accountType === 'INDIVIDUAL' ? t('auth.individual') : t('auth.legal')}
              </Text>
              <TouchableOpacity
                onPress={() => chooseAccountType(null)}
                accessibilityRole="button"
                style={styles.changeButton}
              >
                <Text style={styles.changeText}>{t('auth.change')}</Text>
              </TouchableOpacity>
            </View>

            {hasLocalManager === false ? (
              <Text style={styles.notice}>{t('auth.noLocalOffice')}</Text>
            ) : null}

            {accountType === 'LEGAL' ? (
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
            ) : (
              <>
                <Text style={styles.sectionTitle}>{t('auth.individual')}</Text>
                <Field
                  placeholder={t('auth.firstName')}
                  value={firstName}
                  onChangeText={setFirstName}
                  autoComplete="given-name"
                  textContentType="givenName"
                  error={errors.firstName}
                />
                <Field
                  placeholder={t('auth.lastName')}
                  value={lastName}
                  onChangeText={setLastName}
                  autoComplete="family-name"
                  textContentType="familyName"
                  error={errors.lastName}
                />
              </>
            )}

            <Text style={styles.sectionTitle}>{t('auth.contactTitle')}</Text>

            <Field
              placeholder={PHONE_PLACEHOLDERS[country]}
              value={phone}
              onFocus={() => {
                if (!phone) setPhone(`${phonePrefix(country)} `);
              }}
              onChangeText={(v) => setPhone(formatPhoneInput(country, toAsciiDigits(v)))}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              style={styles.ltr}
              accessibilityLabel={t('auth.phone')}
              error={errors.phone}
            />
            <Field
              placeholder={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              error={errors.email}
            />
            <PasswordField
              placeholder={t('auth.password')}
              value={password}
              onChangeText={setPassword}
              autoComplete="new-password"
              textContentType="newPassword"
              error={errors.password}
            />
            <PasswordField
              placeholder={t('auth.confirmPassword')}
              value={confirm}
              onChangeText={setConfirm}
              autoComplete="new-password"
              textContentType="newPassword"
              error={errors.confirm}
            />

            <ShopPhotosCapture
              uris={shopPhotoUris}
              onChange={setShopPhotoUris}
              error={errors.shopPhotos}
            />

            <View style={styles.consents}>
              {errors.consents ? <Text style={styles.errorText}>{errors.consents}</Text> : null}
              <ConsentRow
                checked={consentPersonalData}
                onChange={setConsentPersonalData}
                label={t('auth.consentPersonalData')}
                docs={['privacy']}
              />
              <ConsentRow
                checked={consentProcessing}
                onChange={setConsentProcessing}
                label={t('auth.consentProcessing')}
                docs={['consent']}
              />
              <ConsentRow
                checked={consentOffer}
                onChange={setConsentOffer}
                label={t('auth.consentOffer')}
                docs={['terms', 'offer']}
              />
            </View>

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText} numberOfLines={1}>
                {loading ? t('common.loading') : t('auth.register')}
              </Text>
            </TouchableOpacity>
          </>
        )}

        {!submitted ? (
          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => router.back()}
            accessibilityRole="link"
          >
            <Text style={styles.link}>
              {t('auth.haveAccount')} <Text style={styles.linkBold}>{t('auth.login')}</Text>
            </Text>
          </TouchableOpacity>
        ) : null}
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
  stepDesc: {
    fontSize: 14,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    lineHeight: 20,
    textAlign: 'center',
  },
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
  countryName: {
    flex: 1,
    flexShrink: 1,
    paddingVertical: 12,
    paddingEnd: 8,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },
  changeButton: { flexShrink: 0, minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  changeText: { color: COLORS.primaryLight, fontFamily: FONTS.serifBold, fontSize: 14 },
  notice: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.serif,
    color: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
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
  ltr: { writingDirection: 'ltr' },
  inputError: { borderColor: COLORS.error },
  errorText: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.error },
  consents: {
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    padding: 12,
  },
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
