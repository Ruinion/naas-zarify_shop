import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addressApi } from '@/lib/api';
import i18n from '@/lib/i18n';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import type { Address, Country } from '@/types';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';

const COUNTRY_CODES: readonly Country[] = ['RU', 'BY', 'TR'];

const TEXT_FIELDS = [
  { key: 'label', placeholderKey: 'addresses.fields.label' },
  { key: 'city', placeholderKey: 'addresses.fields.city' },
  { key: 'street', placeholderKey: 'addresses.fields.street' },
  { key: 'building', placeholderKey: 'addresses.fields.building' },
  { key: 'apartment', placeholderKey: 'addresses.fields.apartment' },
  { key: 'zipCode', placeholderKey: 'addresses.fields.zipCode' },
] as const;

interface AddressFormState {
  label: string;
  city: string;
  street: string;
  building: string;
  apartment: string;
  zipCode: string;
  country: Country;
}

const BLANK_FORM: AddressFormState = {
  label: '', city: '', street: '', building: '', apartment: '', zipCode: '', country: 'RU',
};

function toDto(form: AddressFormState): Omit<Address, 'id'> {
  return {
    country: form.country,
    city: form.city.trim(),
    ...(form.street.trim() ? { street: form.street.trim() } : {}),
    ...(form.building.trim() ? { building: form.building.trim() } : {}),
    ...(form.apartment.trim() ? { apartment: form.apartment.trim() } : {}),
    ...(form.zipCode.trim() ? { zipCode: form.zipCode.trim() } : {}),
    ...(form.label.trim() ? { label: form.label.trim() } : {}),
  };
}

function getApiErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const message = (error.response?.data as { message?: string | string[] } | undefined)?.message;
    if (Array.isArray(message)) return message.join('\n');
    if (typeof message === 'string') return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return i18n.t('common.genericError');
}

export default function AddressesScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { data: addresses = [], isLoading } = useQuery({ queryKey: ['addresses'], queryFn: addressApi.list });

  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<AddressFormState>(BLANK_FORM);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['addresses'] });

  const create = useMutation({
    mutationFn: () => addressApi.create(toDto(form)),
    onSuccess: () => { invalidate(); setAdding(false); setForm(BLANK_FORM); },
    onError: (error: unknown) => Alert.alert(t('addresses.saveError'), getApiErrorMessage(error)),
  });
  const update = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error('No address selected for editing');
      return addressApi.update(editing, toDto(form));
    },
    onSuccess: () => { invalidate(); setEditing(null); setForm(BLANK_FORM); },
    onError: (error: unknown) => Alert.alert(t('addresses.updateError'), getApiErrorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => addressApi.remove(id),
    onSuccess: invalidate,
    onError: (error: unknown) => Alert.alert(t('addresses.deleteError'), getApiErrorMessage(error)),
  });

  const isSaving = create.isPending || update.isPending;

  const handleEdit = (addr: Address) => {
    setEditing(addr.id);
    setAdding(false);
    setForm({
      label: addr.label ?? '',
      city: addr.city,
      street: addr.street ?? '',
      building: addr.building ?? '',
      apartment: addr.apartment ?? '',
      zipCode: addr.zipCode ?? '',
      country: addr.country,
    });
  };

  const handleSave = () => {
    if (!form.city.trim()) {
      Alert.alert(t('addresses.cityRequiredTitle'), t('addresses.cityRequiredBody'));
      return;
    }
    if (editing) {
      update.mutate();
    } else {
      create.mutate();
    }
  };

  const handleDelete = (id: string) => {
    Alert.alert(t('addresses.deleteConfirm'), '', [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => remove.mutate(id) },
    ]);
  };

  const FormView = (
    <View style={styles.formBox}>
      <View style={styles.segmentRow}>
        {COUNTRY_CODES.map((code) => (
          <TouchableOpacity
            key={code}
            style={[styles.segment, form.country === code && styles.segmentActive]}
            onPress={() => setForm((p) => ({ ...p, country: code }))}
          >
            <Text style={[styles.segmentText, form.country === code && styles.segmentTextActive]}>
              {t(`countries.${code}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <AddressAutocomplete
        onSelect={(a) => setForm((p) => ({ ...p, city: a.city, street: a.street, zipCode: a.zipCode }))}
      />
      {TEXT_FIELDS.map(({ key, placeholderKey }) => (
        <TextInput
          key={key}
          style={styles.input}
          placeholder={t(placeholderKey)}
          placeholderTextColor={COLORS.gray400}
          value={form[key]}
          onChangeText={(v) => setForm((p) => ({ ...p, [key]: v }))}
        />
      ))}
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => { setAdding(false); setEditing(null); setForm(BLANK_FORM); }}
        >
          <Text style={styles.cancelText}>{t('common.cancel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.saveBtn, isSaving && styles.btnDisabled]}
          onPress={handleSave}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={COLORS.obsidian} />
          ) : (
            <Text style={styles.saveBtnText}>{t('common.save')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  if (isLoading) return <View style={styles.centered}><ActivityIndicator color={COLORS.primary} /></View>;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      // Native-stack header sits above this screen; without the offset the
      // keyboard hides the focused input.
      keyboardVerticalOffset={insets.top + 44}
    >
      <FlatList
        data={addresses}
        keyExtractor={(a) => a.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          adding || editing ? FormView : (
            <TouchableOpacity style={styles.addBtn} onPress={() => { setAdding(true); setEditing(null); }}>
              <Ionicons name="add" size={18} color={COLORS.primaryDark} />
              <Text style={styles.addBtnText}>{t('addresses.add')}</Text>
            </TouchableOpacity>
          )
        }
        ListEmptyComponent={
          adding || editing ? null : (
            <View style={styles.emptyWrap}>
              <Ionicons name="location-outline" size={44} color={COLORS.gray400} />
              <Text style={styles.emptyText}>{t('addresses.empty')}</Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const streetLine = [item.street, item.building, item.apartment].filter(Boolean).join(', ');
          return (
            <View style={[styles.card, editing === item.id && styles.cardEditing]}>
              <View style={styles.cardBody}>
                {item.label ? <Text style={styles.cardLabel}>{item.label}</Text> : null}
                {streetLine ? <Text style={styles.cardLine}>{streetLine}</Text> : null}
                <Text style={styles.cardLine}>
                  {item.city}, {t(`countries.${item.country}`)}{item.zipCode ? ` ${item.zipCode}` : ''}
                </Text>
              </View>
              <View style={styles.cardActions}>
                <TouchableOpacity onPress={() => handleEdit(item)}>
                  <Text style={styles.editBtn}>{t('common.edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(item.id)} disabled={remove.isPending}>
                  {/* Only the card actually being deleted greys out; others stay visually idle. */}
                  <Text style={[styles.deleteBtn, remove.isPending && remove.variables === item.id && styles.btnDisabled]}>
                    {t('common.delete')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, gap: 10 },
  addBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed',
    borderRadius: RADIUS.card, padding: 16, marginBottom: 4,
  },
  addBtnText: { color: COLORS.primaryDark, fontSize: 15, fontFamily: FONTS.serifSemiBold },
  emptyWrap: { alignItems: 'center', gap: 8, paddingTop: 48 },
  emptyText: { fontSize: 15, fontFamily: FONTS.serifMedium, color: COLORS.gray600 },
  formBox: { backgroundColor: COLORS.white, borderRadius: RADIUS.card, padding: 16, gap: 10, marginBottom: 4 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1, paddingVertical: 10, borderRadius: RADIUS.input, borderWidth: 1,
    borderColor: COLORS.gray200, alignItems: 'center', backgroundColor: COLORS.gray100,
  },
  segmentActive: { borderColor: COLORS.primary, backgroundColor: COLORS.white },
  segmentText: { fontSize: 14, fontFamily: FONTS.serifMedium, color: COLORS.gray600 },
  segmentTextActive: { color: COLORS.primaryDark, fontFamily: FONTS.serifBold },
  input: { backgroundColor: COLORS.gray100, borderRadius: RADIUS.input, padding: 12, fontSize: 15, fontFamily: FONTS.serif, borderWidth: 1, borderColor: COLORS.gray200, color: COLORS.gray800 },
  row: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input, borderWidth: 1,
    borderColor: COLORS.gray200, alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontSize: 15, fontFamily: FONTS.serifMedium, color: COLORS.gray600 },
  saveBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  saveBtnText: { fontSize: 15, color: COLORS.obsidian, fontFamily: FONTS.serifSemiBold },
  btnDisabled: { opacity: 0.5 },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.card, padding: 14, gap: 8 },
  cardEditing: { borderWidth: 2, borderColor: COLORS.primary },
  cardBody: { gap: 2 },
  cardLabel: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.primaryDark },
  cardLine: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.gray800 },
  cardActions: { flexDirection: 'row', gap: 16 },
  editBtn: { fontSize: 14, color: COLORS.primaryDark, fontFamily: FONTS.serifSemiBold },
  deleteBtn: { fontSize: 14, color: COLORS.error, fontFamily: FONTS.serifSemiBold },
});
