import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addressApi } from '@/lib/api';
import { getUserErrorMessage } from '@/lib/errors';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatCityLine, formatStreetLine } from '@/lib/address';
import { queryKeys } from '@/lib/queryKeys';
import type { Address, Country } from '@/types';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';

const COUNTRY_CODES: readonly Country[] = ['RU', 'BY', 'TR'];

// Edit / Delete are plain text links; the slop lifts each one to the 44pt
// touch-target minimum without inflating the row visually.
const ACTION_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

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
  /** The point a standardised suggestion brought; null when none. */
  latitude: number | null;
  longitude: number | null;
}

const BLANK_FORM: AddressFormState = {
  label: '', city: '', street: '', building: '', apartment: '', zipCode: '', country: 'RU',
  latitude: null, longitude: null,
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
    latitude: form.latitude,
    longitude: form.longitude,
  };
}

export default function AddressesScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { data: addresses = [], isLoading } = useQuery({
    queryKey: queryKeys.addresses(),
    queryFn: addressApi.list,
  });

  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<AddressFormState>(BLANK_FORM);

  const invalidate = () => qc.invalidateQueries({ queryKey: queryKeys.addresses() });
  const errorText = (error: unknown) => getUserErrorMessage(error, t('common.genericError'));

  const create = useMutation({
    mutationFn: () => addressApi.create(toDto(form)),
    onSuccess: () => { invalidate(); setAdding(false); setForm(BLANK_FORM); },
    onError: (error: unknown) => Alert.alert(t('addresses.saveError'), errorText(error)),
  });
  const update = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error(t('addresses.noneSelected'));
      return addressApi.update(editing, toDto(form));
    },
    onSuccess: () => { invalidate(); setEditing(null); setForm(BLANK_FORM); },
    onError: (error: unknown) => Alert.alert(t('addresses.updateError'), errorText(error)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => addressApi.remove(id),
    onSuccess: invalidate,
    onError: (error: unknown) => Alert.alert(t('addresses.deleteError'), errorText(error)),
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
      latitude: addr.latitude ?? null,
      longitude: addr.longitude ?? null,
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
        {COUNTRY_CODES.map((code) => {
          const active = form.country === code;
          return (
            <TouchableOpacity
              key={code}
              style={[styles.segment, active && styles.segmentActive]}
              onPress={() => setForm((p) => ({ ...p, country: code }))}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                {t(`countries.${code}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <AddressAutocomplete
        country={form.country}
        // A suggestion never erases an office number the buyer already typed.
        onSelect={(a) => setForm((p) => ({ ...p, ...a, apartment: a.apartment || p.apartment }))}
      />
      {TEXT_FIELDS.map(({ key, placeholderKey }) => (
        <TextInput
          key={key}
          style={styles.input}
          placeholder={t(placeholderKey)}
          placeholderTextColor={COLORS.textMuted}
          value={form[key]}
          onChangeText={(v) => setForm((p) => ({ ...p, [key]: v }))}
        />
      ))}
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => { setAdding(false); setEditing(null); setForm(BLANK_FORM); }}
          accessibilityRole="button"
        >
          <Text style={styles.cancelText}>{t('common.cancel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.saveBtn, isSaving && styles.btnDisabled]}
          onPress={handleSave}
          disabled={isSaving}
          accessibilityRole="button"
          accessibilityState={{ disabled: isSaving }}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={COLORS.ink} />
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
        contentContainerStyle={[styles.list, addresses.length === 0 && styles.listEmpty]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          adding || editing ? FormView : (
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => { setAdding(true); setEditing(null); }}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={18} color={COLORS.primaryLight} />
              <Text style={styles.addBtnText}>{t('addresses.add')}</Text>
            </TouchableOpacity>
          )
        }
        ListEmptyComponent={
          adding || editing ? null : (
            <View style={styles.emptyWrap}>
              <Ionicons name="location-outline" size={44} color={COLORS.textMuted} />
              <Text style={styles.emptyText}>{t('addresses.empty')}</Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const streetLine = formatStreetLine(t, item);
          const isDeleting = remove.isPending && remove.variables === item.id;
          return (
            <View style={[styles.card, editing === item.id && styles.cardEditing]}>
              <View style={styles.cardBody}>
                {item.label ? <Text style={styles.cardLabel} numberOfLines={1}>{item.label}</Text> : null}
                {streetLine ? <Text style={styles.cardLine}>{streetLine}</Text> : null}
                <Text style={styles.cardLine}>{formatCityLine(t, item)}</Text>
              </View>
              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleEdit(item)}
                  hitSlop={ACTION_HIT_SLOP}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.edit')}
                >
                  <Text style={styles.editBtn}>{t('common.edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleDelete(item.id)}
                  disabled={remove.isPending}
                  hitSlop={ACTION_HIT_SLOP}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.delete')}
                  accessibilityState={{ disabled: remove.isPending }}
                >
                  {/* Only the card actually being deleted greys out; others stay visually idle. */}
                  <Text style={[styles.deleteBtn, isDeleting && styles.btnDisabled]}>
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
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  centered: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    backgroundColor: COLORS.surfaceDeep,
  },
  // Extra bottom slack so the last input can scroll clear of the keyboard
  // when the header offset above is a few points off on a given device.
  list: { padding: 16, paddingBottom: 24, gap: 10 },
  // Lets the empty state take the remaining height and centre itself.
  listEmpty: { flexGrow: 1 },
  addBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    minHeight: 52,
    borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed',
    borderRadius: RADIUS.card, padding: 16, marginBottom: 4,
  },
  addBtnText: { color: COLORS.primaryLight, fontSize: 15, fontFamily: FONTS.serifSemiBold },
  emptyWrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 15, fontFamily: FONTS.serifMedium, color: COLORS.creamDim,
    textAlign: 'center',
  },
  formBox: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card,
    borderWidth: 1, borderColor: COLORS.border,
    padding: 16, gap: 10, marginBottom: 4,
  },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1, minHeight: 44, paddingVertical: 10, paddingHorizontal: 8,
    borderRadius: RADIUS.input, borderWidth: 1, borderColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.surfaceElevated,
  },
  segmentActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary },
  segmentText: { fontSize: 14, fontFamily: FONTS.serifMedium, color: COLORS.creamDim },
  segmentTextActive: { color: COLORS.ink, fontFamily: FONTS.serifBold },
  input: {
    backgroundColor: COLORS.field, borderRadius: RADIUS.input, padding: 12,
    fontSize: 15, fontFamily: FONTS.serif,
    borderWidth: 1, borderColor: COLORS.border, color: COLORS.cream,
  },
  row: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input, borderWidth: 1,
    borderColor: COLORS.borderStrong, alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontSize: 15, fontFamily: FONTS.serifMedium, color: COLORS.creamDim },
  saveBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  saveBtnText: { fontSize: 15, color: COLORS.ink, fontFamily: FONTS.serifSemiBold },
  btnDisabled: { opacity: 0.5 },
  // Border width is constant so a card does not grow by a point when it
  // becomes the one being edited — only the colour switches to gold.
  // Bottom padding is smaller because the 44pt action row already centres
  // its text with ~13pt of air below it — 8 + 13 matches the 8-gap + 13
  // above, so the card reads balanced.
  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card,
    borderWidth: 1, borderColor: COLORS.border,
    padding: 16, paddingBottom: 8, gap: 8,
  },
  cardEditing: { borderColor: COLORS.primary },
  cardBody: { gap: 2 },
  cardLabel: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.primaryLight },
  cardLine: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.cream },
  cardActions: { flexDirection: 'row', gap: 24 },
  // 44pt tall touch target; no horizontal padding so "Edit" stays flush with
  // the address text above it.
  actionBtn: { minHeight: 44, justifyContent: 'center' },
  editBtn: { fontSize: 14, color: COLORS.primaryLight, fontFamily: FONTS.serifSemiBold },
  deleteBtn: { fontSize: 14, color: COLORS.error, fontFamily: FONTS.serifSemiBold },
});
