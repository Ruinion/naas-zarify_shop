import { useState, useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

const BANNER_HEIGHT = 40;

/**
 * Slides in from the top when the device loses internet connectivity and
 * slides back out when connectivity is restored.
 *
 * Uses absolute positioning + high z-index so it overlays all content
 * without affecting layout. Touch events pass through (pointerEvents="none").
 */
export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);
  const translateY = useRef(new Animated.Value(-BANNER_HEIGHT)).current;

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      // state.isConnected is true | false | null (null = unknown — treat as online)
      setIsOffline(state.isConnected === false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    Animated.spring(translateY, {
      toValue: isOffline ? 0 : -BANNER_HEIGHT,
      useNativeDriver: true,
      tension: 60,
      friction: 10,
    }).start();
  }, [isOffline, translateY]);

  return (
    <Animated.View
      style={[styles.banner, { transform: [{ translateY }] }]}
      pointerEvents="none"
    >
      <Text style={styles.text}>📡  No internet connection</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: BANNER_HEIGHT,
    backgroundColor: '#333333',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    elevation: 10,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
});
