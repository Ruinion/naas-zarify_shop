import { useState, useRef } from 'react';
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
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '@/lib/api';
import { setTokens } from '@/lib/auth';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { toAsciiDigits } from '@/lib/formatters';
import { tracking } from '@/lib/rtl';

// Same hero height as login.tsx so the logo does not jump between the two
// auth screens.
const HEADER_PADDING_BOTTOM = 32;
// Extra room under the last field so it can scroll fully above the keyboard.
const FORM_BOTTOM_PADDING = 24;

export default function RegisterScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const companyRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !password.trim()) return;
    setLoading(true);
    try {
      const tokens = await authApi.register({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        companyName: companyName.trim() || undefined,
        phone: phone.trim() || undefined,
      });
      await setTokens(tokens);
      router.replace('/(tabs)');
    } catch {
      Alert.alert(t('common.errorTitle'), t('auth.registerError'));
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
        <Text style={styles.logo} numberOfLines={1} adjustsFontSizeToFit>Naas-Zarify</Text>
        <Text style={styles.subtitle}>{t('auth.createAccount')}</Text>
      </View>

      {/* Five stacked fields overflow the viewport once the keyboard is up:
          return-key chaining walks name -> company -> email -> phone ->
          password -> submit, and the inset-aware bottom padding lets the
          last field scroll clear of the keyboard. */}
      <ScrollView
        contentContainerStyle={[
          styles.form,
          { paddingBottom: insets.bottom + FORM_BOTTOM_PADDING },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <TextInput
          style={styles.input}
          placeholder={t('auth.name')}
          placeholderTextColor={COLORS.textMuted}
          value={fullName}
          onChangeText={setFullName}
          autoCorrect={false}
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => companyRef.current?.focus()}
        />
        <TextInput
          ref={companyRef}
          style={styles.input}
          placeholder={t('auth.companyName')}
          placeholderTextColor={COLORS.textMuted}
          value={companyName}
          onChangeText={setCompanyName}
          autoCorrect={false}
          textContentType="organizationName"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emailRef.current?.focus()}
        />
        <TextInput
          ref={emailRef}
          style={styles.input}
          placeholder={t('auth.email')}
          placeholderTextColor={COLORS.textMuted}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => phoneRef.current?.focus()}
        />
        <TextInput
          ref={phoneRef}
          style={styles.input}
          placeholder={t('auth.phone')}
          placeholderTextColor={COLORS.textMuted}
          value={phone}
          // Persian keyboards emit ۰–۹; the API expects ASCII digits.
          onChangeText={(v) => setPhone(toAsciiDigits(v))}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextInput
          ref={passwordRef}
          style={styles.input}
          placeholder={t('auth.password')}
          placeholderTextColor={COLORS.textMuted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={handleRegister}
        />
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleRegister}
          disabled={loading}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>
            {loading ? t('common.loading') : t('auth.register')}
          </Text>
        </TouchableOpacity>

        {/* The whole row is a 44pt-tall touchable, not just the 14px text. */}
        <TouchableOpacity
          style={styles.linkButton}
          onPress={() => router.back()}
          accessibilityRole="link"
        >
          <Text style={styles.link}>
            {t('auth.haveAccount')}{' '}
            <Text style={styles.linkBold}>{t('auth.login')}</Text>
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
