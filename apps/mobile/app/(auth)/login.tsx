import { useState, useEffect } from 'react';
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
import { router } from 'expo-router';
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

export default function LoginScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  // Prevent Android hardware back from leaving the auth screen
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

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
        <Text style={styles.logo}>Zarify</Text>
        <Text style={styles.subtitle}>{t('auth.tagline')}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <TextInput
          style={styles.input}
          placeholder={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TextInput
          style={styles.input}
          placeholder={t('auth.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? t('common.loading') : t('auth.login')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
          <Text style={styles.link}>
            {t('auth.noAccount')}{' '}
            <Text style={styles.linkBold}>{t('auth.register')}</Text>
          </Text>
        </TouchableOpacity>

        {biometricAvailable && (
          <TouchableOpacity style={styles.bioButton} onPress={handleBiometricLogin}>
            <Ionicons name="finger-print" size={20} color={COLORS.gray800} />
            <Text style={styles.bioText}>{t('auth.biometric')}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.white },
  header: {
    backgroundColor: COLORS.obsidian,
    paddingBottom: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  logo: { fontSize: 38, fontFamily: FONTS.serifBold, color: COLORS.primary, letterSpacing: 4 },
  subtitle: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.primary, opacity: 0.6, marginTop: 8, letterSpacing: 2, textTransform: 'uppercase' },
  form: { flexGrow: 1, padding: 24, gap: 16 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: RADIUS.input,
    padding: 16,
    fontSize: 16,
    backgroundColor: COLORS.gray100,
  },
  button: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: COLORS.obsidian, fontSize: 16, fontFamily: FONTS.serifBold },
  link: { textAlign: 'center', fontFamily: FONTS.serif, color: COLORS.gray600, marginTop: 8 },
  linkBold: { color: COLORS.primary, fontFamily: FONTS.serifBold },
  bioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    padding: 14,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray100,
  },
  bioText: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.gray800 },
});
