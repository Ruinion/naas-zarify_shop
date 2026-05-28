import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { COLORS } from '@/lib/config';
import api from '@/lib/api';

export default function EditProfileScreen() {
  const qc = useQueryClient();
  const { data: user, isLoading } = useQuery({ queryKey: ['me'], queryFn: authApi.me });

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');

  const save = useMutation({
    mutationFn: () => api.patch('/users/profile', { name, phone }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['me'] });
      Alert.alert('Saved', 'Profile updated.', [{ text: 'OK', onPress: () => router.back() }]);
    },
    onError: () => Alert.alert('Error', 'Failed to update profile.'),
  });

  if (isLoading) {
    return <View style={styles.centered}><ActivityIndicator color={COLORS.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.avatarWrap}>
          <Text style={styles.avatarText}>{(name || user?.name || '?').charAt(0).toUpperCase()}</Text>
        </View>
        <View style={styles.form}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" />
          <Text style={styles.label}>Email</Text>
          <TextInput style={[styles.input, styles.inputDisabled]} value={user?.email ?? ''} editable={false} />
          <Text style={styles.label}>Phone</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="+1 234 567 8900" keyboardType="phone-pad" />
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <TouchableOpacity style={[styles.saveBtn, save.isPending && styles.btnDisabled]} onPress={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.saveBtnText}>Save Changes</Text>}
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
