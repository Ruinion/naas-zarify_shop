import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { AccountDeletionFailure, AccountDeletionProblem } from '@zarify/shared-types';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { tracking } from '@/lib/rtl';
import { authApi, deleteAccountFailure } from '@/lib/api';
import { performLogout } from '@/lib/session';
import { useFavoritesStore } from '@/store/favorites';

const PROBLEM_KEYS: Record<AccountDeletionProblem, string> = {
  wrongPassword: 'deleteAccount.wrongPassword',
  activeOrders: 'deleteAccount.activeOrders',
  staffAccount: 'deleteAccount.staffAccount',
  tooManyAttempts: 'deleteAccount.tooManyAttempts',
  unknown: 'common.genericError',
};

const DELETED_ITEMS = ['deleteAccount.item1', 'deleteAccount.item2', 'deleteAccount.item3'] as const;

/**
 * Deleting one's own account (App Store 5.1.1(v), Google Play). Says plainly
 * what goes and what stays, asks for the password, then a last confirmation.
 * On success the API has ended every session: the app clears what it keeps
 * on the device and lands on the sign-in screen.
 */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [password, setPassword] = useState('');

  const showFailure = ({ problem, orders }: AccountDeletionFailure) => {
    const message = t(PROBLEM_KEYS[problem], { orders: orders.join(t('common.listSeparator')) });
    if (problem === 'activeOrders') {
      Alert.alert(t('common.errorTitle'), message, [
        { text: t('deleteAccount.openChat'), onPress: () => router.push('/(tabs)/chat') },
        { text: t('common.ok'), style: 'cancel' },
      ]);
      return;
    }
    Alert.alert(t('common.errorTitle'), message);
  };

  const deletion = useMutation({
    mutationFn: () => authApi.deleteAccount(password),
    onSuccess: async () => {
      setPassword('');
      // Device-only data goes too; the server side is already erased.
      useFavoritesStore.setState({ items: [] });
      // Nothing left to revoke on the server: every session has ended.
      await performLogout({ revoke: false }).catch(() => undefined);
      Alert.alert(t('common.done'), t('deleteAccount.done'));
    },
    onError: (error) => showFailure(deleteAccountFailure(error)),
  });

  const confirm = () => {
    if (!password || deletion.isPending) return;
    Alert.alert(t('deleteAccount.confirmTitle'), t('deleteAccount.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('deleteAccount.confirmOk'), style: 'destructive', onPress: () => deletion.mutate() },
    ]);
  };

  const disabled = !password || deletion.isPending;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 44}
    >
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.warning}>
          <Ionicons name="warning-outline" size={22} color={COLORS.error} />
          <Text style={styles.warningText}>{t('deleteAccount.intro')}</Text>
        </View>

        <Text style={styles.section}>{t('deleteAccount.deletedTitle')}</Text>
        <View style={styles.card}>
          {DELETED_ITEMS.map((key, index) => (
            <View key={key} style={[styles.row, index > 0 && styles.rowDivider]}>
              <Ionicons name="trash-outline" size={18} color={COLORS.creamDim} />
              <Text style={styles.rowText}>{t(key)}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.section}>{t('deleteAccount.keptTitle')}</Text>
        <View style={[styles.card, styles.cardPadded]}>
          <Text style={styles.body}>{t('deleteAccount.kept')}</Text>
          <Text style={[styles.body, styles.bodyGap]}>{t('deleteAccount.ordersNote')}</Text>
        </View>

        <Text style={styles.section}>{t('deleteAccount.passwordLabel')}</Text>
        <TextInput
          style={styles.input}
          placeholder={t('settings.currentPassword')}
          placeholderTextColor={COLORS.textMuted}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={confirm}
          accessibilityLabel={t('deleteAccount.passwordLabel')}
        />

        <TouchableOpacity
          style={[styles.dangerBtn, disabled && styles.btnDisabled]}
          onPress={confirm}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={t('deleteAccount.confirmButton')}
          accessibilityState={{ disabled, busy: deletion.isPending }}
        >
          {deletion.isPending
            ? <ActivityIndicator color={COLORS.cream} />
            : <Text style={styles.dangerBtnText}>{t('deleteAccount.confirmButton')}</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  scroll: { padding: 16, gap: 8, paddingBottom: 40 },
  warning: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    padding: 14, borderRadius: RADIUS.card, backgroundColor: COLORS.errorSoft,
    borderWidth: 1, borderColor: COLORS.border,
  },
  warningText: { flex: 1, fontSize: 15, lineHeight: 21, fontFamily: FONTS.serifMedium, color: COLORS.cream },
  section: {
    fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.creamDim,
    textTransform: 'uppercase', letterSpacing: tracking(0.8), marginTop: 12,
  },
  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card, borderWidth: 1,
    borderColor: COLORS.border, overflow: 'hidden', marginTop: 4,
  },
  cardPadded: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48 },
  rowDivider: { borderTopWidth: 1, borderTopColor: COLORS.border },
  rowText: { flex: 1, fontSize: 15, lineHeight: 20, fontFamily: FONTS.serif, color: COLORS.cream },
  body: { fontSize: 14, lineHeight: 20, fontFamily: FONTS.serif, color: COLORS.creamDim },
  bodyGap: { marginTop: 10 },
  input: {
    backgroundColor: COLORS.field, borderRadius: RADIUS.input, padding: 12, marginTop: 4,
    fontSize: 15, fontFamily: FONTS.serif, color: COLORS.cream, borderWidth: 1, borderColor: COLORS.border,
  },
  // Destructive, so not the gold primary: the brand's error red, cream label.
  dangerBtn: {
    marginTop: 16, backgroundColor: COLORS.error, borderRadius: RADIUS.button, minHeight: 48,
    paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  dangerBtnText: { color: COLORS.cream, fontSize: 15, fontFamily: FONTS.serifBold },
});
