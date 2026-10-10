import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { COLORS, FONTS } from '@/lib/config';

interface ConsentRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

/** Checkbox + text; the whole row is the touch target. */
export function ConsentRow({ checked, onChange, label }: ConsentRowProps) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>
        {checked && <Text style={styles.tick}>✓</Text>}
      </View>
      <Text style={styles.label}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 44, paddingVertical: 6 },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxChecked: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tick: { color: COLORS.ink, fontSize: 14, fontFamily: FONTS.serifBold, lineHeight: 16 },
  label: { flex: 1, color: COLORS.creamDim, fontSize: 14, fontFamily: FONTS.serif, lineHeight: 20 },
});
