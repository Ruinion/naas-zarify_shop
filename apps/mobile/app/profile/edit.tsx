import { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AvatarEditor } from '@/components/AvatarEditor';
import { authApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { getUserErrorMessage } from '@/lib/errors';
import { toAsciiDigits } from '@/lib/formatters';
import { queryKeys } from '@/lib/queryKeys';

// Form and footer share one horizontal inset so the Save button lines up
// with the input edges above it.
const CONTENT_INSET = 16;
// Save button keeps this height whether it shows text or the spinner, so the
// footer never jumps while the mutation is pending.
const SAVE_BTN_HEIGHT = 52;

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { data: user, isLoading } = useQuery({ queryKey: queryKeys.me(), queryFn: authApi.me });

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');

  // Seed once when the profile first arrives. Depend on user.id only so an
  // avatar upload (which refreshes ['me']) does not wipe in-progress edits.
  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName ?? '');
    setCompanyName(user.companyName ?? '');
    setPhone(user.phone ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: seed on identity, not every profile refresh
  }, [user?.id]);

  const save = useMutation({
    mutationFn: () =>
      authApi.updateProfile({
        fullName: fullName.trim() || null,
        companyName: companyName.trim() || null,
        phone: phone.trim() || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.me() });
      Alert.alert(t('profile.savedTitle'), t('profile.savedBody'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
    },
    onError: (error) =>
      Alert.alert(t('common.errorTitle'), getUserErrorMessage(error, t('profile.saveError'))),
  });

  const isSaveDisabled = save.isPending || isLoading || !user;

  if (isLoading) {
    return <View style={styles.centered}><ActivityIndicator color={COLORS.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 44}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.avatarWrap}>
          <AvatarEditor
            avatarUrl={user?.avatarUrl}
            initial={(fullName || companyName || user?.email || '?').charAt(0).toUpperCase()}
            size={80}
            editable
          />
        </View>
        <View style={styles.form}>
          <Text style={styles.label}>{t('auth.name')}</Text>
          <TextInput
            style={styles.input}
            value={fullName}
            onChangeText={setFullName}
            placeholder={t('profile.namePlaceholder')}
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="words"
          />
          <Text style={styles.label}>{t('auth.companyName')}</Text>
          <TextInput
            style={styles.input}
            value={companyName}
            onChangeText={setCompanyName}
            placeholder={t('profile.companyPlaceholder')}
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="words"
          />
          <Text style={styles.label}>{t('auth.email')}</Text>
          <TextInput
            style={[styles.input, styles.inputDisabled]}
            value={user?.email ?? ''}
            editable={false}
            accessibilityState={{ disabled: true }}
          />
          <Text style={styles.label}>{t('auth.phone')}</Text>
          <TextInput
            style={styles.input}
            value={phone}
            // Persian keyboards emit ۰–۹; the API expects ASCII digits.
            onChangeText={(v) => setPhone(toAsciiDigits(v))}
            placeholder={t('profile.phonePlaceholder')}
            placeholderTextColor={COLORS.textMuted}
            keyboardType="phone-pad"
          />
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, CONTENT_INSET) }]}>
        <TouchableOpacity
          style={[styles.saveBtn, isSaveDisabled && styles.btnDisabled]}
          onPress={() => save.mutate()}
          disabled={isSaveDisabled}
          accessibilityRole="button"
          accessibilityLabel={t('profile.saveChanges')}
          accessibilityState={{ disabled: isSaveDisabled, busy: save.isPending }}
        >
          {save.isPending ? <ActivityIndicator color={COLORS.ink} /> : <Text style={styles.saveBtnText}>{t('profile.saveChanges')}</Text>}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.surfaceDeep },
  // Bottom slack keeps the last (phone) input clear of the keyboard when the
  // hard-coded header offset above undershoots the real header height.
  scroll: { paddingHorizontal: CONTENT_INSET, paddingTop: 20, paddingBottom: 24, alignItems: 'center' },
  avatarWrap: { marginBottom: 24 },
  form: { width: '100%', gap: 6 },
  label: { fontSize: 13, fontFamily: FONTS.serifSemiBold, color: COLORS.creamDim, marginTop: 12 },
  input: { backgroundColor: COLORS.field, borderRadius: RADIUS.input, padding: 14, fontSize: 15, fontFamily: FONTS.serif, borderWidth: 1, borderColor: COLORS.border, color: COLORS.cream },
  inputDisabled: { backgroundColor: COLORS.surfaceElevated, color: COLORS.textMuted },
  footer: { padding: CONTENT_INSET, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
  saveBtn: { minHeight: SAVE_BTN_HEIGHT, backgroundColor: COLORS.primary, borderRadius: RADIUS.button, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
});
