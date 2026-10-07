import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import type { PaymentMethodOption } from '@/types';

interface Props {
  methods: PaymentMethodOption[];
  selected: string | null;
  onSelect: (code: string) => void;
  disabled?: boolean;
}

/** Radio cards: the region's methods as the server offers them, in its order. */
export function PaymentMethodPicker({ methods, selected, onSelect, disabled = false }: Props) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {methods.map((method) => {
        const checked = method.code === selected;
        return (
          <TouchableOpacity
            key={method.code}
            style={[styles.card, checked && styles.cardChecked]}
            onPress={() => onSelect(method.code)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled }}
            accessibilityLabel={method.name}
          >
            <Ionicons
              name={method.flow === 'offline' ? 'business-outline' : 'card-outline'}
              size={22}
              color={checked ? COLORS.primaryLight : COLORS.creamDim}
            />
            <View style={styles.texts}>
              <Text style={styles.name}>{method.name}</Text>
              {method.description ? (
                <Text style={styles.description}>{method.description}</Text>
              ) : null}
            </View>
            <Ionicons
              name={checked ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={checked ? COLORS.primary : COLORS.textMuted}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  card: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  cardChecked: { borderColor: COLORS.primaryTintBorder, backgroundColor: COLORS.primaryTint },
  texts: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  description: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.serif, color: COLORS.creamDim },
});
