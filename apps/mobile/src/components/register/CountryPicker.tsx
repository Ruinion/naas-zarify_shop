import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { REGISTRATION_COUNTRIES, isSignupCountry, type SignupCountry } from '@zarify/shared-types';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { currentAppLanguage } from '@/lib/language';
import { tracking } from '@/lib/rtl';

const open = REGISTRATION_COUNTRIES.filter((c) => c.enabled);
const soon = REGISTRATION_COUNTRIES.filter((c) => !c.enabled);

/** First sign-up step: where the buyer does business. */
export function CountryPicker({ onSelect }: { onSelect: (country: SignupCountry) => void }) {
  const { t } = useTranslation();
  const lang = currentAppLanguage();

  return (
    <View style={styles.wrap}>
      <View style={styles.openRow}>
        {open.map((c) => (
          <TouchableOpacity
            key={c.code}
            style={styles.openCard}
            onPress={() => isSignupCountry(c.code) && onSelect(c.code)}
            accessibilityRole="button"
            accessibilityLabel={c.names[lang]}
          >
            <Text style={styles.openFlag}>{c.flag}</Text>
            <Text style={styles.openName}>{c.names[lang]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.soonTitle}>{t('auth.comingSoon')}</Text>
      <View style={styles.soonGrid}>
        {soon.map((c) => (
          <View key={c.code} style={styles.soonChip} accessibilityState={{ disabled: true }}>
            <Text style={styles.soonFlag}>{c.flag}</Text>
            <Text style={styles.soonName} numberOfLines={1}>{c.names[lang]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  // Two columns so all five signup countries stay tappable on a phone.
  openRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  openCard: {
    // ~half row minus gap; do not flexGrow so a lone 5th card stays half-width.
    width: '47%',
    flexGrow: 0,
    borderWidth: 1,
    borderColor: COLORS.primaryDark,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surface,
    padding: 16,
    gap: 12,
    minHeight: 110,
    justifyContent: 'space-between',
  },
  openFlag: { fontSize: 34 },
  openName: { fontSize: 17, fontFamily: FONTS.serifBold, color: COLORS.cream },
  soonTitle: {
    marginTop: 8,
    fontSize: 11,
    fontFamily: FONTS.serif,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: tracking(2),
  },
  soonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  soonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    opacity: 0.55,
  },
  soonFlag: { fontSize: 15 },
  soonName: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim, maxWidth: 120 },
});
