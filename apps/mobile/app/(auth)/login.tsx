import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  BackHandler,
  ScrollView,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { authApi } from '@/lib/api';
import {
  setTokens,
  getRefreshToken,
  canUseBiometrics,
  authenticateWithBiometrics,
} from '@/lib/auth';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { tracking } from '@/lib/rtl';

// Same hero height as register.tsx so the logo does not jump between the
// two auth screens.
const HEADER_PADDING_BOTTOM = 32;
// Extra room under the last field so it can scroll fully above the keyboard.
const FORM_BOTTOM_PADDING = 24;

export default function LoginScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  // Prevent Android hardware back from leaving the auth screen — only while it
  // is focused, so back still closes sign-up and the legal pages opened from here.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => sub.remove();
    }, []),
  );

  // Show biometric button when hardware is ready AND a refresh token exists
  useEffect(() => {
    (async () => {
      const [hasBio, hasToken] = await Promise.all([
        canUseBiometrics(),
        getRefreshToken(),
      ]);
      setBiometricAvailable(hasBio && hasToken !== null);
    })();
  }, []);

  const handleBiometricLogin = async () => {
    const confirmed = await authenticateWithBiometrics();
    if (confirmed) {
      router.replace('/(tabs)');
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) return;
    setLoading(true);
    try {
      const tokens = await authApi.login({ email: email.trim(), password });
      await setTokens(tokens);
      router.replace('/(tabs)');
    } catch {
      Alert.alert(t('common.errorTitle'), t('auth.loginError'));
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
        <Text style={styles.subtitle}>{t('auth.tagline')}</Text>
      </View>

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
          autoComplete="password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={handleLogin}
        />
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={loading}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>
            {loading ? t('common.loading') : t('auth.login')}
          </Text>
        </TouchableOpacity>

        {/* The whole row is a 44pt-tall touchable, not just the 14px text. */}
        <TouchableOpacity
          style={styles.linkButton}
          onPress={() => router.push('/(auth)/register')}
          accessibilityRole="link"
        >
          <Text style={styles.link}>
            {t('auth.noAccount')}{' '}
            <Text style={styles.linkBold}>{t('auth.register')}</Text>
          </Text>
        </TouchableOpacity>

        {biometricAvailable && (
          <TouchableOpacity
            style={styles.bioButton}
            onPress={handleBiometricLogin}
            accessibilityRole="button"
          >
            <Ionicons name="finger-print" size={20} color={COLORS.cream} />
            <Text style={styles.bioText}>{t('auth.biometric')}</Text>
          </TouchableOpacity>
        )}

        {/* Readable before signing in: store moderators look for the policy here. */}
        <View style={styles.legalLinks}>
          <TouchableOpacity
            style={styles.legalLink}
            onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'privacy' } })}
            accessibilityRole="link"
          >
            <Text style={styles.legalLinkText}>{t('legal.docs.privacy')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.legalLink} onPress={() => router.push('/legal')} accessibilityRole="link">
            <Text style={styles.legalLinkText}>{t('legal.title')}</Text>
          </TouchableOpacity>
        </View>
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
  form: { flexGrow: 1, padding: 24, gap: 16 },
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
  bioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 14,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  bioText: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  // Pushed to the bottom of the screen by the form's flexGrow.
  legalLinks: {
    marginTop: 'auto',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 16,
  },
  legalLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  legalLinkText: {
    fontSize: 13,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textDecorationLine: 'underline',
  },
});
