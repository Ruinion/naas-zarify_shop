import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import api from '@/lib/api';
import i18n, { setAppLanguage, type AppLanguage } from '@/lib/i18n';

// Must match the languages that actually have resource bundles in i18n.ts.
const LANGUAGES: Array<{ code: AppLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'ru', label: 'Русский' },
  { code: 'tr', label: 'Türkçe' },
];

export default function SettingsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [currentLang, setCurrentLang] = useState(i18n.language ?? 'en');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPwForm, setShowPwForm] = useState(false);

  const changePassword = useMutation({
    mutationFn: () => api.post('/auth/change-password', { oldPassword, newPassword }),
    onSuccess: () => {
      setOldPassword(''); setNewPassword(''); setShowPwForm(false);
      Alert.alert(t('common.done'), t('settings.passwordChanged'));
    },
    onError: () => Alert.alert(t('common.errorTitle'), t('settings.passwordIncorrect')),
  });

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      // Native-stack header sits above this screen; without the offset the
      // keyboard hides the focused password input.
      keyboardVerticalOffset={insets.top + 44}
    >
    <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <Text style={styles.section}>{t('settings.language')}</Text>
      <View style={styles.card}>
        {LANGUAGES.map((lang) => (
          <TouchableOpacity key={lang.code} style={styles.row} onPress={() => { setCurrentLang(lang.code); setAppLanguage(lang.code); }}>
            <Text style={styles.rowLabel}>{lang.label}</Text>
            <View style={[styles.radio, currentLang === lang.code && styles.radioActive]}>
              {currentLang === lang.code && <View style={styles.radioDot} />}
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.section}>{t('settings.security')}</Text>
      <View style={styles.card}>
        <TouchableOpacity style={styles.row} onPress={() => setShowPwForm((v) => !v)}>
          <Text style={styles.rowLabel}>{t('settings.changePassword')}</Text>
          <Ionicons name={showPwForm ? 'chevron-up' : 'chevron-forward'} size={18} color={COLORS.gray400} />
        </TouchableOpacity>
        {showPwForm && (
          <View style={styles.pwForm}>
            <TextInput style={styles.input} placeholder={t('settings.currentPassword')} secureTextEntry value={oldPassword} onChangeText={setOldPassword} />
            <TextInput style={styles.input} placeholder={t('settings.newPassword')} secureTextEntry value={newPassword} onChangeText={setNewPassword} />
            <TouchableOpacity
              style={[styles.saveBtn, changePassword.isPending && styles.btnDisabled]}
              onPress={() => { if (newPassword.length < 8) { Alert.alert(t('settings.passwordTooShortTitle'), t('settings.passwordTooShort')); return; } changePassword.mutate(); }}
              disabled={changePassword.isPending}
            >
              {changePassword.isPending ? <ActivityIndicator color={COLORS.obsidian} /> : <Text style={styles.saveBtnText}>{t('settings.updatePassword')}</Text>}
            </TouchableOpacity>
          </View>
        )}
      </View>

      <Text style={styles.section}>{t('settings.about')}</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('settings.version')}</Text>
          <Text style={styles.rowValue}>{Constants.expoConfig?.version ?? '1.0.0'}</Text>
        </View>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  scroll: { padding: 16, gap: 8, paddingBottom: 40 },
  section: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.gray600, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.card, overflow: 'hidden', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.gray200 },
  rowLabel: { flex: 1, fontSize: 15, fontFamily: FONTS.serif, color: COLORS.gray800 },
  rowValue: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.gray600 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: COLORS.gray400, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: COLORS.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary },
  pwForm: { paddingHorizontal: 16, paddingBottom: 16, gap: 10, borderTopWidth: 1, borderTopColor: COLORS.gray200 },
  input: { backgroundColor: COLORS.gray100, borderRadius: RADIUS.input, padding: 12, fontSize: 15, fontFamily: FONTS.serif, borderWidth: 1, borderColor: COLORS.gray200 },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.button, padding: 13, alignItems: 'center' },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: { color: COLORS.obsidian, fontSize: 15, fontFamily: FONTS.serifBold },
});
