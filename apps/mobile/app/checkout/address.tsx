import { useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { addressApi } from '@/lib/api';
import { getUserErrorMessage } from '@/lib/errors';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { queryKeys } from '@/lib/queryKeys';
import { directional } from '@/lib/rtl';
import { formatCityLine, formatStreetLine } from '@/lib/address';
import type { Address, Country } from '@/types';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';

const COUNTRY_CODES: readonly Country[] = ['RU', 'BY', 'TR'];

// Compact native-stack header on iPhone; the safe-area top inset is added at
// runtime. Android relies on the window resizing under the keyboard instead.
const IOS_HEADER_HEIGHT = 44;
const MIN_TOUCH_TARGET = 44;
const CTA_HEIGHT = 52;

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

function toCreateDto(form: AddressFormState): Omit<Address, 'id'> {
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

export default function AddressScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { data: addresses = [], isLoading } = useQuery({
    queryKey: queryKeys.addresses(),
    queryFn: addressApi.list,
  });

  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<AddressFormState>(BLANK_FORM);

  const create = useMutation({
    mutationFn: () => addressApi.create(toCreateDto(form)),
    onSuccess: (addr) => {
      qc.invalidateQueries({ queryKey: queryKeys.addresses() });
      setSelected(addr.id);
      setAdding(false);
      setForm(BLANK_FORM);
    },
    onError: (error: unknown) =>
      Alert.alert(t('addresses.saveError'), getUserErrorMessage(error, t('common.genericError'))),
  });

  const handleSave = () => {
    if (!form.city.trim()) {
      Alert.alert(t('addresses.cityRequiredTitle'), t('addresses.cityRequiredBody'));
      return;
    }
    create.mutate();
  };

  const selectedAddress = addresses.find((a) => a.id === selected);

  const handleNext = () => {
    if (!selectedAddress) return;
    // The delivery step needs the destination country to filter tariffs.
    router.push({
      pathname: '/checkout/delivery',
      params: { addressId: selectedAddress.id, country: selectedAddress.country },
    });
  };

  if (isLoading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      // iOS: pad the screen by the keyboard height minus the header it sits
      // under, so the focused input and the sticky footer both stay visible.
      // Android: no behavior on purpose — Expo's default
      // softwareKeyboardLayoutMode 'resize' shrinks the window, so the
      // ScrollView and footer already move above the keyboard; a 'height'
      // behavior on top of that double-adjusts and jumps.
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + IOS_HEADER_HEIGHT}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Prototype section header: title on the left, a "+" that opens the
            new-address form on the right (hidden while the form is open). */}
        <View style={styles.titleRow}>
          <Text style={styles.sectionTitle}>{t('co.address')}</Text>
          {!adding && (
            <TouchableOpacity
              style={styles.titleAction}
              onPress={() => setAdding(true)}
              accessibilityRole="button"
              accessibilityLabel={t('addresses.add')}
            >
              <Ionicons name="add" size={24} color={COLORS.cream} />
            </TouchableOpacity>
          )}
        </View>

        {addresses.map((addr) => {
          const streetLine = formatStreetLine(t, addr);
          const isSelected = selected === addr.id;
          return (
            <TouchableOpacity
              key={addr.id}
              style={[styles.card, isSelected && styles.cardSelected]}
              onPress={() => setSelected(addr.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected, selected: isSelected }}
            >
              <View style={styles.radio}>
                {isSelected && <View style={styles.radioDot} />}
              </View>
              <View style={styles.cardBody}>
                {addr.label ? <Text style={styles.label}>{addr.label}</Text> : null}
                {streetLine ? <Text style={styles.line}>{streetLine}</Text> : null}
                <Text style={styles.line}>{formatCityLine(t, addr)}</Text>
              </View>
            </TouchableOpacity>
          );
        })}

        {adding ? (
          <View style={styles.formBox}>
            <Text style={styles.formTitle}>{t('checkout.newAddress')}</Text>
            <View style={styles.segmentRow}>
              {COUNTRY_CODES.map((code) => {
                const isActive = form.country === code;
                return (
                  <TouchableOpacity
                    key={code}
                    style={[styles.segment, isActive && styles.segmentActive]}
                    onPress={() => setForm((f) => ({ ...f, country: code }))}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text
                      style={[styles.segmentText, isActive && styles.segmentTextActive]}
                      numberOfLines={1}
                    >
                      {t(`countries.${code}`)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <AddressAutocomplete
              country={form.country}
              // A suggestion never erases an office number the buyer already typed.
              onSelect={(a) => setForm((f) => ({ ...f, ...a, apartment: a.apartment || f.apartment }))}
            />
            {TEXT_FIELDS.map(({ key, placeholderKey }) => (
              <TextInput
                key={key}
                style={styles.input}
                placeholder={t(placeholderKey)}
                placeholderTextColor={COLORS.textMuted}
                value={form[key]}
                onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
              />
            ))}
            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => { setAdding(false); setForm(BLANK_FORM); }}
              >
                <Text style={styles.cancelText} numberOfLines={1}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, create.isPending && styles.btnDisabled]}
                onPress={handleSave}
                disabled={create.isPending}
              >
                {create.isPending ? (
                  <ActivityIndicator size="small" color={COLORS.ink} />
                ) : (
                  <Text style={styles.saveBtnText} numberOfLines={1}>{t('common.save')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity style={styles.addBtn} onPress={() => setAdding(true)}>
            <Ionicons name="add" size={18} color={COLORS.primaryLight} />
            <Text style={styles.addBtnText} numberOfLines={1}>{t('addresses.add')}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TouchableOpacity
          style={[styles.nextBtn, !selectedAddress && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={!selectedAddress}
        >
          <Text
            style={[styles.nextBtnText, !selectedAddress && styles.nextBtnTextDisabled]}
            numberOfLines={1}
          >
            {t('checkout.continueToDelivery')}
          </Text>
          <Ionicons
            name={directional('arrow-forward', 'arrow-back')}
            size={18}
            color={selectedAddress ? COLORS.ink : COLORS.creamDim}
          />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  centered: {
    flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.surfaceDeep,
  },
  scroll: { padding: 16, gap: 10, paddingBottom: 32 },
  titleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    minHeight: MIN_TOUCH_TARGET, marginBottom: 2,
  },
  sectionTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  // 44pt target; the negative margin keeps the glyph on the card edge.
  titleAction: {
    width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, marginRight: -10,
    alignItems: 'center', justifyContent: 'center',
  },
  // Saved-address cards and the new-address form share a 16pt border-inclusive
  // inset (2 + 14 here, 1 + 15 on formBox) so their content edges line up.
  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card, padding: 14,
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    borderWidth: 2, borderColor: COLORS.border,
  },
  // Gold hairline over the app-wide translucent gold wash, so border and fill
  // read as one selected state.
  cardSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryTint },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 2,
    borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginTop: 2,
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary },
  cardBody: { flex: 1, gap: 2 },
  label: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.primaryLight, marginBottom: 2 },
  line: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.cream },
  formBox: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card, padding: 15, gap: 10,
    borderWidth: 1, borderColor: COLORS.border,
  },
  formTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1, minHeight: 44, paddingVertical: 10, paddingHorizontal: 6,
    borderRadius: RADIUS.input, borderWidth: 1, borderColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.field,
  },
  segmentActive: { borderColor: COLORS.primary, backgroundColor: COLORS.surface },
  segmentText: { fontSize: 14, fontFamily: FONTS.serifMedium, color: COLORS.creamDim },
  segmentTextActive: { color: COLORS.primaryLight, fontFamily: FONTS.serifBold },
  input: {
    backgroundColor: COLORS.field, borderRadius: RADIUS.input, padding: 12,
    fontSize: 15, fontFamily: FONTS.serif, borderWidth: 1, borderColor: COLORS.border, color: COLORS.cream,
  },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input, borderWidth: 1,
    borderColor: COLORS.borderStrong, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 8,
  },
  cancelText: { fontSize: 15, fontFamily: FONTS.serifMedium, color: COLORS.creamDim },
  saveBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input, paddingHorizontal: 8,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center',
  },
  saveBtnText: { fontSize: 15, color: COLORS.ink, fontFamily: FONTS.serifBold },
  btnDisabled: { opacity: 0.5 },
  addBtn: {
    flexDirection: 'row', justifyContent: 'center', gap: 6,
    borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed',
    borderRadius: RADIUS.card, padding: 16, alignItems: 'center',
  },
  addBtnText: { color: COLORS.primaryLight, fontSize: 15, fontFamily: FONTS.serifBold, flexShrink: 1 },
  footer: {
    paddingHorizontal: 14, paddingTop: 12, backgroundColor: COLORS.surface,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  nextBtn: {
    flexDirection: 'row', justifyContent: 'center', gap: 8,
    backgroundColor: COLORS.primary, borderRadius: RADIUS.button,
    height: CTA_HEIGHT, paddingHorizontal: 16, alignItems: 'center',
  },
  nextBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
  nextBtnText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold, flexShrink: 1 },
  nextBtnTextDisabled: { color: COLORS.creamDim },
});
