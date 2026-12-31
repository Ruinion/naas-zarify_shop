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
import {
  Vazirmatn_400Regular,
  Vazirmatn_500Medium,
  Vazirmatn_600SemiBold,
  Vazirmatn_700Bold,
  Vazirmatn_800ExtraBold,
  Vazirmatn_900Black,
} from '@expo-google-fonts/vazirmatn';
import '@/lib/i18n';
import { isRTL } from '@/lib/rtl';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OfflineBanner } from '@/components/OfflineBanner';
import { CurrencyBootstrap } from '@/components/CurrencyBootstrap';
import { queryClient } from '@/lib/session';
import { queryKeys } from '@/lib/queryKeys';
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
import { useAuthStore } from '@/store/auth';
import { isAuthenticated } from '@/lib/auth';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden (e.g. Fast Refresh) — nothing to do.
});

// One family per session: the typeface follows the boot-time reading
// direction (src/lib/config.ts FONTS), so a Persian session loads Vazirmatn
// and everything else loads Inter. Loading both scales would only delay the
// splash; Latin sessions add the single Vazirmatn regular face so the
// "فارسی" row of the language pickers is drawn in its own script's face.
const FONT_ASSETS: Record<string, number> = isRTL()
  ? {
      Vazirmatn_400Regular,
      Vazirmatn_500Medium,
      Vazirmatn_600SemiBold,
      Vazirmatn_700Bold,
      Vazirmatn_800ExtraBold,
      Vazirmatn_900Black,
    }
  : {
      Inter_400Regular,
      Inter_500Medium,
      Inter_600SemiBold,
      Inter_700Bold,
      Inter_800ExtraBold,
      Inter_900Black,
      Vazirmatn_400Regular,
    };

export default function RootLayout() {
  const { t } = useTranslation();
  const incrementOrderBadge = useNotificationsStore((s) => s.incrementOrderBadge);
  const authStatus = useAuthStore((s) => s.status);

  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);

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
    if (authStatus === 'unknown') {
      isAuthenticated().catch(() => useAuthStore.getState().setStatus('anonymous'));
      return undefined;
    }
    // Guests never register a device token or subscribe to private orders.
    if (authStatus !== 'authenticated') return undefined;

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
    // An order update can change what is payable (a manager confirmed the
    // final price): cached orders must not keep showing the old stage.
    const refreshOrders = () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders() });
      queryClient.invalidateQueries({ queryKey: queryKeys.orderDetails() });
    };
    const removeListeners = addOrderUpdateListeners({
      onReceived: () => {
        incrementOrderBadge();
        refreshOrders();
      },
      onTapped: () => {
        refreshOrders();
        router.push('/orders');
      },
    });

    // Cold start from a notification tap: the listeners above were not yet
    // attached when the tap happened.
    checkColdStartOrderTap(() => router.push('/orders'));

    return removeListeners;
  }, [authStatus, incrementOrderBadge]);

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
              name="orders/[id]/index"
              options={{ headerShown: true, title: t('orders.title') }}
            />
            <Stack.Screen
              name="orders/[id]/pay"
              options={{ headerShown: true, title: t('payments.title') }}
            />
            <Stack.Screen
              name="settings"
              options={{ headerShown: true, title: t('profile.settings') }}
            />
            <Stack.Screen
              name="delete-account"
              options={{ headerShown: true, title: t('deleteAccount.title') }}
            />
            <Stack.Screen
              name="profile/edit"
              options={{ headerShown: true, title: t('profile.editProfile') }}
            />
            <Stack.Screen
              name="profile/addresses"
              options={{ headerShown: true, title: t('profile.addresses') }}
            />
            {/* Open signed out too (login and sign-up link here). The document
                screen sets its own title from the slug. */}
            <Stack.Screen
              name="legal/index"
              options={{ headerShown: true, title: t('legal.title') }}
            />
            <Stack.Screen
              name="legal/[doc]"
              options={{ headerShown: true, title: '' }}
            />
          </Stack>
          <OfflineBanner />
          <CurrencyBootstrap />
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
