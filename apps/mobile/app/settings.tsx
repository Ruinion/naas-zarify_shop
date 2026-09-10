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
import { COLORS, FONTS, PERSIAN_FONT, RADIUS } from '@/lib/config';
import { directional, isRTL, tracking } from '@/lib/rtl';
import api from '@/lib/api';
import i18n, { SUPPORTED_LANGUAGES, setAppLanguage } from '@/lib/i18n';
import { LANGUAGE_META } from '@/components/SelectorSheets';

// Inter has no Arabic glyphs, so outside Persian sessions the "فارسی" row is
// set in Vazirmatn instead of the OS fallback face. Persian sessions already
// run the whole FONTS scale in Vazirmatn and keep the active row's weight.
const PERSIAN_NAME_STYLE = isRTL() ? null : { fontFamily: PERSIAN_FONT };

// Same list as the language sheet: SUPPORTED_LANGUAGES is the set that has
// resource bundles in i18n.ts, LANGUAGE_META carries the native-script names.
const LANGUAGES = SUPPORTED_LANGUAGES.map((code) => ({
  code,
  label: LANGUAGE_META[code].name,
  labelStyle: code === 'fa' ? PERSIAN_NAME_STYLE : null,
}));

const MIN_PASSWORD_LENGTH = 8;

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

  const handleUpdatePassword = () => {
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      Alert.alert(t('settings.passwordTooShortTitle'), t('settings.passwordTooShort'));
      return;
    }
    changePassword.mutate();
  };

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
        {LANGUAGES.map((lang, index) => {
          const active = currentLang === lang.code;
          return (
            <TouchableOpacity
              key={lang.code}
              // Dividers sit on the TOP of every row after the first, so the
              // last row never paints a stray hairline along the card's
              // rounded bottom edge.
              style={[styles.row, index > 0 && styles.rowDivider]}
              // A direction change (Farsi ↔ others) shows its own restart prompt.
              onPress={() => { setCurrentLang(lang.code); void setAppLanguage(lang.code); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
            >
              <Text style={[styles.rowLabel, active && styles.rowLabelActive, lang.labelStyle]}>
                {lang.label}
              </Text>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active && <Ionicons name="checkmark" size={14} color={COLORS.ink} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.section}>{t('settings.security')}</Text>
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.row}
          onPress={() => setShowPwForm((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showPwForm }}
        >
          <Text style={styles.rowLabel}>{t('settings.changePassword')}</Text>
          <Ionicons
            name={showPwForm ? 'chevron-up' : directional('chevron-forward', 'chevron-back')}
            size={18}
            color={COLORS.textMuted}
          />
        </TouchableOpacity>
        {showPwForm && (
          <View style={styles.pwForm}>
            <TextInput
              style={styles.input}
              placeholder={t('settings.currentPassword')}
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              value={oldPassword}
              onChangeText={setOldPassword}
            />
            <TextInput
              style={styles.input}
              placeholder={t('settings.newPassword')}
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <TouchableOpacity
              style={[styles.saveBtn, changePassword.isPending && styles.btnDisabled]}
              onPress={handleUpdatePassword}
              disabled={changePassword.isPending}
              accessibilityRole="button"
              accessibilityLabel={t('settings.updatePassword')}
              accessibilityState={{ disabled: changePassword.isPending, busy: changePassword.isPending }}
            >
              {changePassword.isPending
                ? <ActivityIndicator color={COLORS.ink} />
                : <Text style={styles.saveBtnText}>{t('settings.updatePassword')}</Text>}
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
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  scroll: { padding: 16, gap: 8, paddingBottom: 40 },
  section: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.creamDim, textTransform: 'uppercase', letterSpacing: tracking(0.8), marginTop: 8 },
  // Shadows vanish on near-black, so the card edge is a hairline border.
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.card, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, minHeight: 48 },
  rowDivider: { borderTopWidth: 1, borderTopColor: COLORS.border },
  rowLabel: { flex: 1, fontSize: 15, fontFamily: FONTS.serif, color: COLORS.cream },
  rowLabelActive: { color: COLORS.primaryLight, fontFamily: FONTS.serifSemiBold },
  rowValue: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.textMuted },
  // Hollow ring when idle; a solid gold disc with an ink check when selected.
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: COLORS.textMuted, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary },
  pwForm: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  input: { backgroundColor: COLORS.field, borderRadius: RADIUS.input, padding: 12, fontSize: 15, fontFamily: FONTS.serif, color: COLORS.cream, borderWidth: 1, borderColor: COLORS.border },
  // Fixed minimum height so swapping the label for a spinner never shifts the form.
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.button, minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
});
