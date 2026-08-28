import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '@/lib/config';

interface QuantitySelectorProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}

export function QuantitySelector({ value, onChange, min = 1, max }: QuantitySelectorProps) {
  const canDecrement = value > min;
  const canIncrement = max === undefined || value < max;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.btn, !canDecrement && styles.btnDisabled]}
        onPress={() => canDecrement && onChange(value - 1)}
        disabled={!canDecrement}
      >
        <Text style={styles.btnText}>−</Text>
      </TouchableOpacity>

      <View style={styles.valueWrap}>
        <Text style={styles.value}>{value}</Text>
        {min > 1 && (
          <Text style={styles.minLabel}>min {min}</Text>
        )}
      </View>

      <TouchableOpacity
        style={[styles.btn, !canIncrement && styles.btnDisabled]}
        onPress={() => canIncrement && onChange(value + 1)}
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
  value: { fontSize: 20, fontWeight: 'bold', color: COLORS.gray800 },
  minLabel: { fontSize: 10, color: COLORS.gray600, marginTop: 2 },
});
