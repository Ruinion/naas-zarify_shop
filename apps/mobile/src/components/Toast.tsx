import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

const VISIBLE_MS = 1600;
const SLIDE_DISTANCE = 16;

interface ToastState {
  message: string;
  // Re-triggering with the same message must restart the animation.
  nonce: number;
}

/**
 * Non-blocking confirmation toast: a dark pill that fades in above the tab
 * bar, holds briefly and fades out. Replaces Alert.alert() for "added to
 * cart"-style feedback, which stole focus and required a tap to dismiss.
 *
 * Usage:
 *   const { toast, showToast } = useToast();
 *   ...
 *   showToast(t('product.addedToCart'));
 *   ...
 *   return <View>{...screen}{toast}</View>; // render last so it overlays
 *
 * `bottomOffset` lifts the pill above sticky footers/action bars so the
 * confirmation never covers the control that triggered it.
 */
export function useToast(bottomOffset = 0) {
  const [state, setState] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string) => {
    setState((prev) => ({ message, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const toast = state ? (
    <ToastView key={state.nonce} message={state.message} bottomOffset={bottomOffset} />
  ) : null;

  return { toast, showToast };
}

function ToastView({ message, bottomOffset }: { message: string; bottomOffset: number }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(SLIDE_DISTANCE)).current;

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.spring(translateY, {
          toValue: 0,
          tension: 80,
          friction: 10,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(VISIBLE_MS),
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, translateY]);

  return (
    <Animated.View
      style={[
        styles.toast,
        { bottom: 16 + bottomOffset, opacity, transform: [{ translateY }] },
      ]}
      pointerEvents="none"
    >
      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
      <Text style={styles.text} numberOfLines={1}>
        {message}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: 16,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '86%',
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    elevation: 6,
    shadowColor: COLORS.black,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  text: {
    color: COLORS.cream,
    fontSize: 14,
    fontFamily: FONTS.serifMedium,
    flexShrink: 1,
  },
});
