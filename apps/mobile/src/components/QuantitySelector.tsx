import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { toAsciiDigits } from '@/lib/formatters';
import { leading } from '@/lib/rtl';

interface QuantitySelectorProps {
  value: number;
  onChange: (value: number) => void;
  /** Lower bound — pass the product's minOrderQty for B2B lines. Defaults to 1. */
  min?: number;
  max?: number;
}

const BUTTON_SIZE = 40;
// 40pt buttons + 4pt slop on every side reach the 44pt touch-target minimum.
const BUTTON_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

function clamp(raw: number, min: number, max?: number): number {
  if (!Number.isFinite(raw)) return min;
  const floored = Math.floor(raw);
  const lower = Math.max(floored, min);
  return max === undefined ? lower : Math.min(lower, max);
}

export function QuantitySelector({ value, onChange, min = 1, max }: QuantitySelectorProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(String(value));

  // Keep the typed text in sync when the value changes from outside
  // (e.g. +/- buttons or store-side clamping).
  useEffect(() => {
    setText(String(value));
  }, [value]);

  const canDecrement = value > min;
  const canIncrement = max === undefined || value < max;

  const commitTypedValue = () => {
    const parsed = Number.parseInt(text, 10);
    const next = clamp(parsed, min, max);
    setText(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.btn, !canDecrement && styles.btnDisabled]}
        onPress={() => canDecrement && onChange(clamp(value - 1, min, max))}
        disabled={!canDecrement}
        hitSlop={BUTTON_HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel={t('common.decrease')}
      >
        <Ionicons name="remove" size={20} color={COLORS.cream} />
      </TouchableOpacity>

      {/* The input is centered on the buttons' axis; the min-quantity hint
          hangs below without taking part in the row's vertical centering, so
          digits and +/- glyphs share one optical center. */}
      <View style={styles.valueWrap}>
        <TextInput
          style={styles.valueInput}
          value={text}
          // Persian keyboards emit ۰–۹; normalise before stripping non-digits.
          onChangeText={(next) => setText(toAsciiDigits(next).replace(/[^0-9]/g, ''))}
          onBlur={commitTypedValue}
          onSubmitEditing={commitTypedValue}
          keyboardType="number-pad"
          returnKeyType="done"
          selectTextOnFocus
          maxLength={4}
        />
        {min > 1 && (
          <Text style={styles.minLabel} numberOfLines={1}>
            {t('product.minShort', { count: min })}
          </Text>
        )}
      </View>

      <TouchableOpacity
        style={[styles.btn, !canIncrement && styles.btnDisabled]}
        onPress={() => canIncrement && onChange(clamp(value + 1, min, max))}
        disabled={!canIncrement}
        hitSlop={BUTTON_HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel={t('common.increase')}
      >
        <Ionicons name="add" size={20} color={COLORS.cream} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  btn: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnDisabled: { opacity: 0.4 },
  valueWrap: {
    minWidth: 56,
    height: BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueInput: {
    fontSize: 18,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    textAlign: 'center',
    minWidth: 56,
    minHeight: 28,
    padding: 0,
  },
  // Translated hint: leading() lifts the 12pt Latin line box to 16pt in
  // Persian sessions so Vazirmatn's descenders and dots are not clipped. It
  // hangs below the row, outside its centering, so the +/- buttons stay put.
  minLabel: {
    position: 'absolute',
    top: BUTTON_SIZE - 2,
    fontSize: 10,
    lineHeight: leading(10, 12),
    fontFamily: FONTS.serifMedium,
    color: COLORS.creamDim,
  },
});
