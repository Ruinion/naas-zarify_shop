import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { REGISTRATION_COUNTRIES } from '@zarify/shared-types';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { setSelectedCountry, STORE_COUNTRY_CODES, type StoreCountry } from '@/lib/country';
import { currentAppLanguage } from '@/lib/language';
import { directional, leading } from '@/lib/rtl';

const countries = REGISTRATION_COUNTRIES.filter((country) =>
  (STORE_COUNTRY_CODES as readonly string[]).includes(country.code),
);

/** First-run storefront gate: browsing itself does not require an account. */
export default function CountryScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const language = currentAppLanguage();
  const [saving, setSaving] = useState<StoreCountry | null>(null);

  const chooseCountry = async (country: StoreCountry) => {
    if (saving) return;
    setSaving(country);
    try {
      await setSelectedCountry(country);
      router.replace('/(tabs)');
    } catch {
      Alert.alert(t('common.errorTitle'), t('common.genericError'));
      setSaving(null);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.brandBlock}>
        <Text style={styles.logo}>Naas-Zarify</Text>
        <Text style={styles.tagline}>{t('auth.tagline')}</Text>
      </View>

      <View style={styles.intro}>
        <Text style={styles.title}>{t('auth.stepCountryTitle')}</Text>
        <Text style={styles.description}>{t('auth.stepCountryDesc')}</Text>
      </View>

      <View style={styles.list} accessibilityRole="radiogroup">
        {countries.map((country) => {
          const code = country.code as StoreCountry;
          const disabled = saving !== null;
          return (
            <Pressable
              key={code}
              style={({ pressed }) => [
                styles.country,
                pressed && styles.countryPressed,
                disabled && styles.countryDisabled,
              ]}
              onPress={() => chooseCountry(code)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={country.names[language]}
              accessibilityState={{ busy: saving === code, disabled }}
            >
              <Text style={styles.flag}>{country.flag}</Text>
              <Text style={styles.countryName}>{country.names[language]}</Text>
              <Ionicons
                name={saving === code ? 'hourglass-outline' : directional('chevron-forward', 'chevron-back')}
                size={20}
                color={COLORS.primaryLight}
              />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  content: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'center' },
  brandBlock: { alignItems: 'center', marginBottom: 42 },
  logo: {
    fontSize: 34,
    fontFamily: FONTS.serifBold,
    color: COLORS.primary,
    letterSpacing: 3,
    textAlign: 'center',
  },
  tagline: {
    marginTop: 8,
    fontSize: 12,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    letterSpacing: 2,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  intro: { gap: 10, marginBottom: 24 },
  title: {
    fontSize: 26,
    lineHeight: leading(26, 33),
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    lineHeight: leading(14, 21),
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
  list: { gap: 10 },
  country: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surface,
  },
  countryPressed: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryTint },
  countryDisabled: { opacity: 0.65 },
  flag: { fontSize: 28 },
  countryName: { flex: 1, fontSize: 17, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
});
