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
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '@/lib/api';
import { setTokens } from '@/lib/auth';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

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
        <Text style={styles.logo}>Zarify</Text>
        <Text style={styles.subtitle}>{t('auth.createAccount')}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <TextInput
          style={styles.input}
          placeholder={t('auth.name')}
          value={fullName}
          onChangeText={setFullName}
          autoCorrect={false}
        />
        <TextInput
          style={styles.input}
          placeholder={t('auth.companyName')}
          value={companyName}
          onChangeText={setCompanyName}
          autoCorrect={false}
        />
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
          placeholder={t('auth.phone')}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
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
          onPress={handleRegister}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? t('common.loading') : t('auth.register')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.back()}>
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
  container: { flex: 1, backgroundColor: COLORS.white },
  header: {
    backgroundColor: COLORS.obsidian,
    paddingBottom: 32,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  logo: { fontSize: 38, fontFamily: FONTS.serifBold, color: COLORS.primary, letterSpacing: 4 },
  subtitle: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.primary, opacity: 0.6, marginTop: 8, letterSpacing: 2, textTransform: 'uppercase' },
  form: { padding: 24, paddingBottom: 32, gap: 16 },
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
});
