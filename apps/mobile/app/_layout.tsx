import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { useTranslation } from 'react-i18next';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
} from '@expo-google-fonts/inter';
import '@/lib/i18n';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OfflineBanner } from '@/components/OfflineBanner';
import { CurrencyBootstrap } from '@/components/CurrencyBootstrap';
import { queryClient } from '@/lib/session';
import { COLORS, FONTS } from '@/lib/config';
// expo-notifications is NEVER imported directly here: it throws at import time
// in Expo Go on Android (SDK 53+). All push wiring goes through the lazy,
// environment-gated gateway in @/lib/notifications.
import {
  registerForPushNotificationsAsync,
  sendPushTokenToServer,
  addOrderUpdateListeners,
  checkColdStartOrderTap,
} from '@/lib/notifications';
import { useNotificationsStore } from '@/store/notifications';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden (e.g. Fast Refresh) — nothing to do.
});

export default function RootLayout() {
  const { t } = useTranslation();
  const incrementOrderBadge = useNotificationsStore((s) => s.incrementOrderBadge);

  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
  });

  // Splash lifecycle is keyed on the font state: the effect must re-run when
  // fontsLoaded flips true after the async load — a mount-once effect here
  // left the app on the native splash forever.
  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {
        // Already hidden — safe to ignore.
      });
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    registerForPushNotificationsAsync()
      .then((token) => {
        if (token) return sendPushTokenToServer(token);
        return undefined;
      })
      .catch((error) => {
        if (__DEV__) console.warn('[push] registration failed:', error);
      });

    // Foreground badge + tap navigation for order_update pushes; no-op cleanup
    // where push is unsupported (web, Expo Go on Android).
    const removeListeners = addOrderUpdateListeners({
      onReceived: () => incrementOrderBadge(),
      onTapped: () => router.push('/orders'),
    });

    // Cold start from a notification tap: the listeners above were not yet
    // attached when the tap happened.
    checkColdStartOrderTap(() => router.push('/orders'));

    return removeListeners;
  }, [incrementOrderBadge]);

  // Hold the (already visible) native splash until fonts resolve so no text
  // renders with fallback fonts.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="light" />
          {/* Screens that opt back into a header (product, order details,
              settings, profile subpages) inherit the obsidian brand header
              used by the tabs and checkout stacks. */}
          <Stack
            screenOptions={{
              headerShown: false,
              headerStyle: { backgroundColor: COLORS.surfaceDeep },
              headerShadowVisible: false,
              headerTintColor: COLORS.primary,
              headerTitleStyle: {
                fontFamily: FONTS.serifSemiBold,
                fontSize: 18,
                color: COLORS.cream,
              },
              contentStyle: { backgroundColor: COLORS.surfaceDeep },
              // Chevron-only back button: without this iOS labels it with the
              // previous route's name, which surfaces as a literal "(tabs)".
              headerBackButtonDisplayMode: 'minimal',
            }}
          >
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="product/[id]"
              options={{ headerShown: true, title: '', headerBackTitle: '' }}
            />
            <Stack.Screen
              name="orders/index"
              options={{ headerShown: true, title: t('orders.title') }}
            />
            <Stack.Screen
              name="orders/[id]"
              options={{ headerShown: true, title: t('orders.title') }}
            />
            <Stack.Screen
              name="settings"
              options={{ headerShown: true, title: t('profile.settings') }}
            />
            <Stack.Screen
              name="profile/edit"
              options={{ headerShown: true, title: t('profile.editProfile') }}
            />
            <Stack.Screen
              name="profile/addresses"
              options={{ headerShown: true, title: t('profile.addresses') }}
            />
          </Stack>
          <OfflineBanner />
          <CurrencyBootstrap />
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
