import { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS } from '@/lib/config';

const SLIDE_DISTANCE = 320;

interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Selector sheet used for language / currency pickers: dimmed backdrop,
 * handle, title, scrollable body. Mirrors the prototype's `.sh-panel`
 * (24pt top radius, ~72% max height) in the dark token set.
 */
export function BottomSheet({ visible, title, onClose, children }: BottomSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(SLIDE_DISTANCE)).current;
  const backdrop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    translateY.setValue(SLIDE_DISTANCE);
    backdrop.setValue(0);
    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, tension: 70, friction: 12, useNativeDriver: true }),
      Animated.timing(backdrop, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [visible, translateY, backdrop]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity: backdrop }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
      </Animated.View>
      <Animated.View
        style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 22), transform: [{ translateY }] }]}
      >
        <View style={styles.handle} />
        <Text style={styles.title}>{title}</Text>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

interface SheetRowProps {
  leading?: React.ReactNode;
  code: string;
  name: string;
  /**
   * Face for `name` when the session font cannot render its script (the
   * Persian native name in Inter sessions); omitted, the row's own font is used.
   */
  nameFontFamily?: string;
  trailing?: string;
  selected: boolean;
  onPress: () => void;
}

/** One selectable row: [flag] CODE  Name ........ sym ✓ */
export function SheetRow({
  leading,
  code,
  name,
  nameFontFamily,
  trailing,
  selected,
  onPress,
}: SheetRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      {leading}
      <Text style={[styles.code, selected && styles.codeSelected]}>{code}</Text>
      <Text
        style={[styles.name, nameFontFamily ? { fontFamily: nameFontFamily } : null]}
        numberOfLines={1}
      >
        {name}
      </Text>
      {trailing ? <Text style={styles.trailing}>{trailing}</Text> : null}
      {selected ? <Ionicons name="checkmark" size={18} color={COLORS.primary} /> : null}
    </Pressable>
  );
}

export function SheetDivider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.scrim,
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '72%',
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingTop: 8,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  title: {
    fontSize: 17,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 20,
    minHeight: 48,
  },
  rowSelected: { backgroundColor: COLORS.primaryTint },
  rowPressed: { backgroundColor: COLORS.surfaceElevated },
  code: {
    minWidth: 42,
    fontSize: 15,
    fontFamily: FONTS.serifSemiBold,
    fontVariant: ['tabular-nums'],
    color: COLORS.cream,
  },
  codeSelected: { color: COLORS.primaryLight },
  name: { flex: 1, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  trailing: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.creamDim },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 6, marginHorizontal: 20 },
});
