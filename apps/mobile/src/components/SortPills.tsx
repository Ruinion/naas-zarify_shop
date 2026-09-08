import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import type { SortOption } from '@/types';

// Pills are 28pt tall; the slop brings them up to the 44pt touch target.
const PILL_HIT_SLOP = { top: 8, bottom: 8 };

interface SortPillsProps {
  value: SortOption;
  onChange: (sort: SortOption) => void;
}

interface Option {
  key: SortOption;
  label: string;
  a11yLabel: string;
  icon?: 'arrow-up' | 'arrow-down';
}

/**
 * Horizontal sort selector (newest · price ↑ · price ↓) shared by the Home
 * search results and the catalog product lists.
 */
export function SortPills({ value, onChange }: SortPillsProps) {
  const { t } = useTranslation();

  const options: Option[] = [
    { key: 'newest', label: t('home.sortNewest'), a11yLabel: t('home.sortNewest') },
    { key: 'price_asc', label: t('home.sortPriceLow'), a11yLabel: t('home.sortPriceLowA11y'), icon: 'arrow-up' },
    { key: 'price_desc', label: t('home.sortPriceHigh'), a11yLabel: t('home.sortPriceHighA11y'), icon: 'arrow-down' },
  ];

  return (
    <ScrollView
      horizontal
      style={styles.row}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <TouchableOpacity
            key={opt.key}
            style={[styles.pill, active && styles.pillActive]}
            onPress={() => onChange(opt.key)}
            hitSlop={PILL_HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={opt.a11yLabel}
            accessibilityState={{ selected: active }}
          >
            {opt.icon ? (
              <Ionicons name={opt.icon} size={12} color={active ? COLORS.ink : COLORS.creamDim} />
            ) : null}
            <Text style={[styles.text, active && styles.textActive]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // flexGrow: 0 keeps the row at its natural height so it never absorbs free
  // space when the grid below is short or empty.
  row: { flexGrow: 0 },
  container: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
    alignItems: 'center',
  },
  pill: {
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceElevated,
  },
  pillActive: { backgroundColor: COLORS.primaryDark },
  text: { fontSize: 12, color: COLORS.creamDim, fontFamily: FONTS.serifMedium },
  textActive: { color: COLORS.ink, fontFamily: FONTS.serifSemiBold },
});
