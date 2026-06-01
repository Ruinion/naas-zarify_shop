import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { addressApi } from '@/lib/api';
import { COLORS } from '@/lib/config';
import type { Address } from '@/types';
import { AddressAutocomplete } from 'components/AddressAutocomplete';

const BLANK = { label: '', street: '', city: '', country: '', postalCode: '' };

export default function AddressesScreen() {
  const qc = useQueryClient();
  const { data: addresses = [], isLoading } = useQuery({ queryKey: ['addresses'], queryFn: addressApi.list });

  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['addresses'] });

  const create = useMutation({ mutationFn: () => addressApi.create(form), onSuccess: () => { invalidate(); setAdding(false); setForm(BLANK); } });
  const update = useMutation({ mutationFn: () => addressApi.update(editing!, form), onSuccess: () => { invalidate(); setEditing(null); setForm(BLANK); } });
  const remove = useMutation({ mutationFn: (id: string) => addressApi.remove(id), onSuccess: invalidate });

  const handleEdit = (addr: Address) => {
    setEditing(addr.id);
    setAdding(false);
    setForm({ label: addr.label ?? '', street: addr.street, city: addr.city, country: addr.country, postalCode: addr.postalCode });
  };

  const handleDelete = (id: string) => {
    Alert.alert('Delete address?', '', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(id) },
    ]);
  };

  const FormView = (
    <View style={styles.formBox}>
      <AddressAutocomplete
        onSelect={(a) => setForm((p) => ({ ...p, city: a.city, street: a.street, postalCode: a.zipCode }))}
      />
      {(['label', 'street', 'city', 'country', 'postalCode'] as const).map((f) => (
        <TextInput key={f} style={styles.input} placeholder={f.charAt(0).toUpperCase() + f.slice(1)} value={form[f]} onChangeText={(v) => setForm((p) => ({ ...p, [f]: v }))} />
      ))}
      <View style={styles.row}>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => { setAdding(false); setEditing(null); setForm(BLANK); }}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.saveBtn} onPress={() => editing ? update.mutate() : create.mutate()}>
          <Text style={styles.saveBtnText}>{editing || create.isPending || update.isPending ? '…' : 'Save'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  if (isLoading) return <View style={styles.centered}><ActivityIndicator color={COLORS.primary} /></View>;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        data={addresses as Address[]}
        keyExtractor={(a) => a.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          adding || editing ? FormView : (
            <TouchableOpacity style={styles.addBtn} onPress={() => { setAdding(true); setEditing(null); }}>
              <Text style={styles.addBtnText}>+ Add Address</Text>
            </TouchableOpacity>
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.card, editing === item.id && styles.cardEditing]}>
            <View style={styles.cardBody}>
              {item.label ? <Text style={styles.cardLabel}>{item.label}</Text> : null}
              <Text style={styles.cardLine}>{item.street}</Text>
              <Text style={styles.cardLine}>{item.city}, {item.country} {item.postalCode}</Text>
            </View>
            <View style={styles.cardActions}>
              <TouchableOpacity onPress={() => handleEdit(item)}><Text style={styles.editBtn}>Edit</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => handleDelete(item.id)}><Text style={styles.deleteBtn}>Delete</Text></TouchableOpacity>
            </View>
          </View>
        )}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, gap: 10 },
  addBtn: { borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed', borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 4 },
  addBtnText: { color: COLORS.primary, fontSize: 15, fontWeight: '600' },
  formBox: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, gap: 10, marginBottom: 4 },
  input: { backgroundColor: COLORS.gray100, borderRadius: 10, padding: 12, fontSize: 15, borderWidth: 1, borderColor: COLORS.gray200 },
  row: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: COLORS.gray200, alignItems: 'center' },
  cancelText: { color: COLORS.gray600 },
  saveBtn: { flex: 1, padding: 12, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: 'center' },
  saveBtnText: { color: COLORS.white, fontWeight: 'bold' },
  card: { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, gap: 8 },
  cardEditing: { borderWidth: 2, borderColor: COLORS.primary },
  cardBody: { gap: 2 },
  cardLabel: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  cardLine: { fontSize: 14, color: COLORS.gray800 },
  cardActions: { flexDirection: 'row', gap: 16 },
  editBtn: { fontSize: 14, color: COLORS.primary, fontWeight: '600' },
  deleteBtn: { fontSize: 14, color: COLORS.error, fontWeight: '600' },
});
