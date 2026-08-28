import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS } from '@/lib/config';

interface QuantitySelectorProps {
  value: number;
  onChange: (value: number) => void;
  /** Lower bound — pass the product's minOrderQty for B2B lines. Defaults to 1. */
  min?: number;
  max?: number;
}

function clamp(raw: number, min: number, max?: number): number {
  if (!Number.isFinite(raw)) return min;
  const floored = Math.floor(raw);
  const lower = Math.max(floored, min);
  return max === undefined ? lower : Math.min(lower, max);
}

export function QuantitySelector({ value, onChange, min = 1, max }: QuantitySelectorProps) {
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
      >
        <Text style={styles.btnText}>−</Text>
      </TouchableOpacity>

      <View style={styles.valueWrap}>
        <TextInput
          style={styles.valueInput}
          value={text}
          onChangeText={(t) => setText(t.replace(/[^0-9]/g, ''))}
          onBlur={commitTypedValue}
          onSubmitEditing={commitTypedValue}
          keyboardType="number-pad"
          returnKeyType="done"
          selectTextOnFocus
          maxLength={4}
        />
        {min > 1 && (
          <Text style={styles.minLabel}>min {min}</Text>
        )}
      </View>

      <TouchableOpacity
        style={[styles.btn, !canIncrement && styles.btnDisabled]}
        onPress={() => canIncrement && onChange(clamp(value + 1, min, max))}
        disabled={!canIncrement}
      >
        <Text style={styles.btnText}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  btn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.gray100,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontSize: 20, fontWeight: 'bold', color: COLORS.gray800 },
  valueWrap: { alignItems: 'center', minWidth: 40 },
  valueInput: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.gray800,
    textAlign: 'center',
    minWidth: 40,
    padding: 0,
  },
  minLabel: { fontSize: 10, color: COLORS.gray600, marginTop: 2 },
});
