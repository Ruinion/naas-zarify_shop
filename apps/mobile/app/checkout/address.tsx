import { useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { addressApi } from '@/lib/api';
import { COLORS } from '@/lib/config';
import type { Address } from '@/types';
import { AddressAutocomplete } from 'components/AddressAutocomplete';

export default function AddressScreen() {
  const qc = useQueryClient();
  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ['addresses'],
    queryFn: addressApi.list,
  });

  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ label: '', street: '', city: '', country: '', postalCode: '' });

  const create = useMutation({
    mutationFn: () => addressApi.create(form),
    onSuccess: (addr) => {
      qc.invalidateQueries({ queryKey: ['addresses'] });
      setSelected(addr.id);
      setAdding(false);
      setForm({ label: '', street: '', city: '', country: '', postalCode: '' });
    },
  });

  const handleNext = () => {
    if (!selected) return;
    router.push({ pathname: '/checkout/delivery', params: { addressId: selected } });
  };

  if (isLoading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {(addresses as Address[]).map((addr) => (
          <TouchableOpacity
            key={addr.id}
            style={[styles.card, selected === addr.id && styles.cardSelected]}
            onPress={() => setSelected(addr.id)}
          >
            <View style={styles.radio}>
              {selected === addr.id && <View style={styles.radioDot} />}
            </View>
            <View style={styles.cardBody}>
              {addr.label ? <Text style={styles.label}>{addr.label}</Text> : null}
              <Text style={styles.line}>{addr.street}</Text>
              <Text style={styles.line}>{addr.city}, {addr.country} {addr.postalCode}</Text>
            </View>
          </TouchableOpacity>
        ))}

        {adding ? (
          <View style={styles.formBox}>
            <Text style={styles.formTitle}>New Address</Text>
            <AddressAutocomplete
              onSelect={(a) => setForm((f) => ({ ...f, city: a.city, street: a.street, postalCode: a.zipCode }))}
            />
            {(['label', 'street', 'city', 'country', 'postalCode'] as const).map((field) => (
              <TextInput
                key={field}
                style={styles.input}
                placeholder={field.charAt(0).toUpperCase() + field.slice(1)}
                value={form[field]}
                onChangeText={(v) => setForm((f) => ({ ...f, [field]: v }))}
              />
            ))}
            <View style={styles.formActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setAdding(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, create.isPending && styles.btnDisabled]}
                onPress={() => create.mutate()}
                disabled={create.isPending}
              >
                <Text style={styles.saveBtnText}>{create.isPending ? '…' : 'Save'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity style={styles.addBtn} onPress={() => setAdding(true)}>
            <Text style={styles.addBtnText}>+ Add New Address</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.nextBtn, !selected && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={!selected}
        >
          <Text style={styles.nextBtnText}>Continue to Delivery →</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16, gap: 10, paddingBottom: 24 },
  card: {
    backgroundColor: COLORS.white, borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    borderWidth: 2, borderColor: 'transparent',
  },
  cardSelected: { borderColor: COLORS.primary },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 2,
    borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginTop: 2,
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary },
  cardBody: { flex: 1, gap: 2 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.primary, marginBottom: 2 },
  line: { fontSize: 14, color: COLORS.gray800 },
  formBox: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, gap: 10 },
  formTitle: { fontSize: 16, fontWeight: 'bold', color: COLORS.gray800 },
  input: {
    backgroundColor: COLORS.gray100, borderRadius: 10, padding: 12,
    fontSize: 15, borderWidth: 1, borderColor: COLORS.gray200,
  },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: { flex: 1, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: COLORS.gray200, alignItems: 'center' },
  cancelText: { fontSize: 15, color: COLORS.gray600 },
  saveBtn: { flex: 1, padding: 12, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: 'center' },
  saveBtnText: { fontSize: 15, color: COLORS.white, fontWeight: 'bold' },
  btnDisabled: { opacity: 0.5 },
  addBtn: {
    borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed',
    borderRadius: 12, padding: 16, alignItems: 'center',
  },
  addBtnText: { color: COLORS.primary, fontSize: 15, fontWeight: '600' },
  footer: { padding: 16, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.gray200 },
  nextBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center' },
  nextBtnDisabled: { backgroundColor: COLORS.gray400 },
  nextBtnText: { color: COLORS.white, fontSize: 16, fontWeight: 'bold' },
});
