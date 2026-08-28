import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';

interface StarPickerProps {
  value: number;
  onChange: (rating: number) => void;
  size?: number;
}

export function StarPicker({ value, onChange, size = 32 }: StarPickerProps) {
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity
          key={star}
          onPress={() => onChange(star)}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        >
          <Text style={[styles.star, { fontSize: size }]}>
            {star <= value ? '★' : '☆'}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  star: { color: '#FFB300' },
});
