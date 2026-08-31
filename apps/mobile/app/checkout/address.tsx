import { useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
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

function toCreateDto(form: AddressFormState): Omit<Address, 'id'> {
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

export default function AddressScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ['addresses'],
    queryFn: addressApi.list,
  });

  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<AddressFormState>(BLANK_FORM);

  const create = useMutation({
    mutationFn: () => addressApi.create(toCreateDto(form)),
    onSuccess: (addr) => {
      qc.invalidateQueries({ queryKey: ['addresses'] });
      setSelected(addr.id);
      setAdding(false);
      setForm(BLANK_FORM);
    },
    onError: (error: unknown) => Alert.alert(t('addresses.saveError'), getApiErrorMessage(error)),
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
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      // Native-stack header sits above this screen; without the offset the
      // keyboard hides the focused input behind the footer.
      keyboardVerticalOffset={insets.top + 44}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {addresses.map((addr) => {
          const streetLine = [addr.street, addr.building, addr.apartment].filter(Boolean).join(', ');
          return (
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
                {streetLine ? <Text style={styles.line}>{streetLine}</Text> : null}
                <Text style={styles.line}>
                  {addr.city}, {t(`countries.${addr.country}`)}{addr.zipCode ? ` ${addr.zipCode}` : ''}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        {adding ? (
          <View style={styles.formBox}>
            <Text style={styles.formTitle}>{t('checkout.newAddress')}</Text>
            <View style={styles.segmentRow}>
              {COUNTRY_CODES.map((code) => (
                <TouchableOpacity
                  key={code}
                  style={[styles.segment, form.country === code && styles.segmentActive]}
                  onPress={() => setForm((f) => ({ ...f, country: code }))}
                >
                  <Text style={[styles.segmentText, form.country === code && styles.segmentTextActive]}>
                    {t(`countries.${code}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <AddressAutocomplete
              onSelect={(a) => setForm((f) => ({ ...f, city: a.city, street: a.street, zipCode: a.zipCode }))}
            />
            {TEXT_FIELDS.map(({ key, placeholderKey }) => (
              <TextInput
                key={key}
                style={styles.input}
                placeholder={t(placeholderKey)}
                placeholderTextColor={COLORS.gray400}
                value={form[key]}
                onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
              />
            ))}
            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => { setAdding(false); setForm(BLANK_FORM); }}
              >
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, create.isPending && styles.btnDisabled]}
                onPress={handleSave}
                disabled={create.isPending}
              >
                {create.isPending ? (
                  <ActivityIndicator size="small" color={COLORS.obsidian} />
                ) : (
                  <Text style={styles.saveBtnText}>{t('common.save')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity style={styles.addBtn} onPress={() => setAdding(true)}>
            <Ionicons name="add" size={18} color={COLORS.primaryDark} />
            <Text style={styles.addBtnText}>{t('addresses.add')}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity
          style={[styles.nextBtn, !selectedAddress && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={!selectedAddress}
        >
          <Text style={styles.nextBtnText}>{t('checkout.continueToDelivery')}</Text>
          <Ionicons name="arrow-forward" size={18} color={COLORS.obsidian} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16, gap: 10, paddingBottom: 32 },
  card: {
    backgroundColor: COLORS.white, borderRadius: RADIUS.card, padding: 14,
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
  label: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.primaryDark, marginBottom: 2 },
  line: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.gray800 },
  formBox: { backgroundColor: COLORS.white, borderRadius: RADIUS.card, padding: 16, gap: 10 },
  formTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.gray800 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1, paddingVertical: 10, borderRadius: RADIUS.input, borderWidth: 1,
    borderColor: COLORS.gray200, alignItems: 'center', backgroundColor: COLORS.gray100,
  },
  segmentActive: { borderColor: COLORS.primary, backgroundColor: COLORS.white },
  segmentText: { fontSize: 14, fontFamily: FONTS.serifMedium, color: COLORS.gray600 },
  segmentTextActive: { color: COLORS.primaryDark, fontFamily: FONTS.serifBold },
  input: {
    backgroundColor: COLORS.gray100, borderRadius: RADIUS.input, padding: 12,
    fontSize: 15, fontFamily: FONTS.serif, borderWidth: 1, borderColor: COLORS.gray200, color: COLORS.gray800,
  },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input, borderWidth: 1,
    borderColor: COLORS.gray200, alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontSize: 15, fontFamily: FONTS.serifMedium, color: COLORS.gray600 },
  saveBtn: {
    flex: 1, height: 46, borderRadius: RADIUS.input,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center',
  },
  saveBtnText: { fontSize: 15, color: COLORS.obsidian, fontFamily: FONTS.serifSemiBold },
  btnDisabled: { opacity: 0.5 },
  addBtn: {
    flexDirection: 'row', justifyContent: 'center', gap: 6,
    borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed',
    borderRadius: RADIUS.card, padding: 16, alignItems: 'center',
  },
  addBtnText: { color: COLORS.primaryDark, fontSize: 15, fontFamily: FONTS.serifSemiBold },
  footer: {
    padding: 16, backgroundColor: COLORS.white,
    borderTopWidth: 1, borderTopColor: COLORS.gray200,
  },
  nextBtn: {
    flexDirection: 'row', justifyContent: 'center', gap: 8,
    backgroundColor: COLORS.primary, borderRadius: RADIUS.button,
    padding: 16, alignItems: 'center',
  },
  nextBtnDisabled: { backgroundColor: COLORS.gray400 },
  nextBtnText: { color: COLORS.obsidian, fontSize: 16, fontFamily: FONTS.serifBold },
});
