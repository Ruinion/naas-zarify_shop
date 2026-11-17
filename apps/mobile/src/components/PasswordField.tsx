import { forwardRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

interface PasswordFieldProps extends Omit<TextInputProps, 'secureTextEntry'> {
  error?: string;
  /** Outer wrapper (register form gap). */
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

/** Password input with an eye toggle to show or hide the value. */
export const PasswordField = forwardRef<TextInput, PasswordFieldProps>(
  function PasswordField({ error, containerStyle, style, inputStyle, ...input }, ref) {
    const { t } = useTranslation();
    const [visible, setVisible] = useState(false);

    return (
      <View style={[styles.field, containerStyle]}>
        <View style={[styles.row, !!error && styles.rowError, style]}>
          <TextInput
            ref={ref}
            style={[styles.input, inputStyle]}
            placeholderTextColor={COLORS.textMuted}
            secureTextEntry={!visible}
            autoCorrect={false}
            {...input}
          />
          <Pressable
            onPress={() => setVisible((v) => !v)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={visible ? t('auth.hidePassword') : t('auth.showPassword')}
            style={styles.toggle}
          >
            <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={COLORS.creamDim} />
          </Pressable>
        </View>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  field: { gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.field,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowError: { borderColor: COLORS.error },
  input: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: FONTS.serif,
    color: COLORS.cream,
  },
  toggle: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.error },
});
