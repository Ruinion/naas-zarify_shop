import { useState, useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import NetInfo from '@react-native-community/netinfo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS } from '@/lib/config';

const BANNER_CONTENT_HEIGHT = 40;
// Connectivity often flaps for a moment when switching networks (wifi -> cell).
// Settling the state briefly prevents the banner from flickering in and out.
const CONNECTIVITY_SETTLE_MS = 400;

/**
 * Slides in from the top when the device loses internet connectivity and
 * slides back out when connectivity is restored.
 *
 * Uses absolute positioning + high z-index so it overlays all content
 * without affecting layout. Touch events pass through (pointerEvents="none").
 */
export function OfflineBanner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // Extends under the status bar / notch so it reads as one surface.
  const bannerHeight = BANNER_CONTENT_HEIGHT + insets.top;
  const [isOffline, setIsOffline] = useState(false);
  const translateY = useRef(new Animated.Value(-bannerHeight)).current;
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      // state.isConnected is true | false | null (null = unknown — treat as online)
      const nextOffline = state.isConnected === false;
      // Debounce rapid connectivity flaps: only the last event within the
      // settle window is applied.
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      settleTimerRef.current = setTimeout(() => {
        setIsOffline(nextOffline);
      }, CONNECTIVITY_SETTLE_MS);
    });
    return () => {
      unsubscribe();
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    };
  }, []);

  useEffect(() => {
    Animated.spring(translateY, {
      toValue: isOffline ? 0 : -bannerHeight,
      useNativeDriver: true,
      tension: 60,
      friction: 10,
    }).start();
  }, [isOffline, translateY, bannerHeight]);

  return (
    <Animated.View
      style={[
        styles.banner,
        { height: bannerHeight, paddingTop: insets.top, transform: [{ translateY }] },
      ]}
      pointerEvents="none"
    >
      <Ionicons name="cloud-offline-outline" size={16} color={COLORS.cream} />
      <Text style={styles.text}>{t('common.offline')}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderStrong,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    elevation: 10,
  },
  text: {
    color: COLORS.cream,
    fontSize: 13,
    fontFamily: FONTS.serifSemiBold,
  },
});
