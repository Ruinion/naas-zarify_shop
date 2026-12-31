import { useState } from 'react';
import { Text, TouchableOpacity, View, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { REGISTRATION_COUNTRIES, isSignupCountry, type SignupCountry } from '@zarify/shared-types';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { currentAppLanguage } from '@/lib/language';
import { tracking } from '@/lib/rtl';

const open = REGISTRATION_COUNTRIES.filter((c) => c.enabled);
const soon = REGISTRATION_COUNTRIES.filter((c) => !c.enabled);

const OPEN_GAP = 12;
/** Form padding in register.tsx — fallback before onLayout measures. */
const FORM_GUTTER = 24;

/** First sign-up step: country of residence or company registration. */
export function CountryPicker({ onSelect }: { onSelect: (country: SignupCountry) => void }) {
  const { t } = useTranslation();
  const lang = currentAppLanguage();
  const [rowWidth, setRowWidth] = useState(0);

  function onRowLayout(e: LayoutChangeEvent) {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next > 0 && next !== rowWidth) setRowWidth(next);
  }

  // Exact half-width (minus gap) so labels never collapse into a 5-up letter stack.
  const cardWidth = rowWidth > 0 ? (rowWidth - OPEN_GAP) / 2 : undefined;

  return (
    <View style={styles.wrap}>
      <View style={styles.openRow} onLayout={onRowLayout}>
        {open.map((c) => (
          <TouchableOpacity
            key={c.code}
            style={[styles.openCard, cardWidth != null ? { width: cardWidth } : styles.openCardFallback]}
            onPress={() => isSignupCountry(c.code) && onSelect(c.code)}
            accessibilityRole="button"
            accessibilityLabel={c.names[lang]}
          >
            <Text style={styles.openFlag}>{c.flag}</Text>
            <Text style={styles.openName} numberOfLines={2}>
              {c.names[lang]}
            </Text>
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
  openRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: OPEN_GAP,
  },
  openCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.primaryDark,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surface,
    paddingVertical: 14,
    paddingHorizontal: 12,
    minHeight: 56,
  },
  // Before measure: ~half of a typical phone content width so we never paint 5-up.
  openCardFallback: {
    width: Math.max(140, (360 - FORM_GUTTER * 2 - OPEN_GAP) / 2),
  },
  openFlag: { fontSize: 22, lineHeight: 28 },
  openName: {
    flex: 1,
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },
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
