import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { REGISTRATION_ERRORS, SHOP_PHOTOS_MIN } from '@zarify/shared-types';
import { authApi } from '@/lib/api';
import { getApiErrorInfo, getUserErrorMessage } from '@/lib/errors';
import { useCancelRegistration } from '@/lib/useCancelRegistration';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { tracking } from '@/lib/rtl';
import { PasswordField } from '@/components/PasswordField';
import { ShopPhotosCapture } from '@/components/register/ShopPhotosCapture';
import { PendingApprovalView } from '@/components/register/PendingApprovalView';

const FORM_BOTTOM_PADDING = 24;

const goToLogin = () => router.replace('/(auth)/login');

export default function ResubmitScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string | string[] }>();
  const prefillEmail = Array.isArray(params.email) ? params.email[0] : params.email;

  const [email, setEmail] = useState(prefillEmail ?? '');
  const [password, setPassword] = useState('');
  const [shopPhotoUris, setShopPhotoUris] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { cancelling, confirmCancel } = useCancelRegistration(goToLogin);

  const handleSubmit = async () => {
    const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = t('auth.required');
    if (password.length < 8) errs.password = t('auth.passwordMin');
    if (shopPhotoUris.length < SHOP_PHOTOS_MIN) errs.shopPhotos = t('auth.shopPhotosCount');
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      const shopPhotoUrls = await authApi.uploadRegisterPhotos(shopPhotoUris);
      await authApi.resubmit({
        email: email.trim(),
        password,
        shopPhotoUrls,
      });
      setSubmitted(true);
    } catch (err) {
      const known = REGISTRATION_ERRORS[getApiErrorInfo(err).code ?? ''];
      if (known) {
        if (known.field === 'account') {
          Alert.alert(t('common.errorTitle'), t(`auth.${known.textKey}`));
        } else {
          setErrors({ [known.field]: t(`auth.${known.textKey}`) });
        }
      } else if (getApiErrorInfo(err).status === 401) {
        Alert.alert(t('common.errorTitle'), t('auth.loginError'));
      } else {
        Alert.alert(t('common.errorTitle'), getUserErrorMessage(err, t('auth.registerError')));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 40 }]}>
        <Text style={styles.logo} numberOfLines={1} adjustsFontSizeToFit>
          Naas-Zarify
        </Text>
        <Text style={styles.subtitle}>
          {submitted ? t('auth.pendingTitle') : t('auth.resubmitTitle')}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.form,
          { paddingBottom: insets.bottom + FORM_BOTTOM_PADDING },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {submitted ? (
          <PendingApprovalView
            onGoLogin={goToLogin}
            onCancel={() => confirmCancel({ email, password })}
            cancelling={cancelling}
          />
        ) : (
          <>
            <Text style={styles.desc}>{t('auth.resubmitDesc')}</Text>

            <TextInput
              style={[styles.input, !!errors.email && styles.inputError]}
              placeholder={t('auth.email')}
              placeholderTextColor={COLORS.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
            />
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

            <PasswordField
              placeholder={t('auth.password')}
              value={password}
              onChangeText={setPassword}
              autoComplete="password"
              textContentType="password"
              error={errors.password}
            />

            <ShopPhotosCapture
              uris={shopPhotoUris}
              onChange={setShopPhotoUris}
              error={errors.shopPhotos}
            />

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => void handleSubmit()}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText} numberOfLines={1}>
                {loading ? t('common.loading') : t('auth.resubmitSubmit')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.linkButton}
              onPress={goToLogin}
              accessibilityRole="link"
            >
              <Text style={styles.link}>{t('auth.goToLogin')}</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  header: {
    backgroundColor: COLORS.surfaceDeep,
    paddingBottom: 32,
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
  desc: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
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
  inputError: { borderColor: COLORS.error },
  errorText: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.error, marginTop: -8 },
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
  link: {
    textAlign: 'center',
    fontFamily: FONTS.serifBold,
    color: COLORS.primaryLight,
  },
});
