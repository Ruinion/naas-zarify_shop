import { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/lib/api';
import { COLORS } from '@/lib/config';

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: user, isLoading } = useQuery({ queryKey: ['me'], queryFn: authApi.me });

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');

  // Seed the form when the profile arrives — the ['me'] query is usually not
  // resolved yet on first render, so initial useState values would stay empty.
  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName ?? '');
    setCompanyName(user.companyName ?? '');
    setPhone(user.phone ?? '');
  }, [user]);

  const save = useMutation({
    mutationFn: () =>
      authApi.updateProfile({
        fullName: fullName.trim() || null,
        companyName: companyName.trim() || null,
        phone: phone.trim() || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['me'] });
      Alert.alert(t('profile.savedTitle'), t('profile.savedBody'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
    },
    onError: () => Alert.alert(t('common.errorTitle'), t('profile.saveError')),
  });

  const isSaveDisabled = save.isPending || isLoading || !user;

  if (isLoading) {
    return <View style={styles.centered}><ActivityIndicator color={COLORS.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.avatarWrap}>
          <Text style={styles.avatarText}>
            {(fullName || companyName || user?.email || '?').charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.form}>
          <Text style={styles.label}>{t('auth.name')}</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder={t('profile.namePlaceholder')} autoCapitalize="words" />
          <Text style={styles.label}>{t('auth.companyName')}</Text>
          <TextInput style={styles.input} value={companyName} onChangeText={setCompanyName} placeholder={t('profile.companyPlaceholder')} autoCapitalize="words" />
          <Text style={styles.label}>{t('auth.email')}</Text>
          <TextInput style={[styles.input, styles.inputDisabled]} value={user?.email ?? ''} editable={false} />
          <Text style={styles.label}>{t('auth.phone')}</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder={t('profile.phonePlaceholder')} keyboardType="phone-pad" />
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.saveBtn, isSaveDisabled && styles.btnDisabled]}
          onPress={() => save.mutate()}
          disabled={isSaveDisabled}
        >
          {save.isPending ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.saveBtnText}>{t('profile.saveChanges')}</Text>}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 20, alignItems: 'center' },
  avatarWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  avatarText: { fontSize: 32, fontWeight: 'bold', color: COLORS.white },
  form: { width: '100%', gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.gray600, marginTop: 12 },
  input: { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, fontSize: 15, borderWidth: 1, borderColor: COLORS.gray200, color: COLORS.gray800 },
  inputDisabled: { backgroundColor: COLORS.gray100, color: COLORS.gray400 },
  footer: { padding: 16, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.gray200 },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center' },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: { color: COLORS.white, fontSize: 16, fontWeight: 'bold' },
});
