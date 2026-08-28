import { useEffect, useRef } from 'react';
import { Stack, router } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import { useTranslation } from 'react-i18next';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import '@/lib/i18n';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OfflineBanner } from '@/components/OfflineBanner';
import { queryClient } from '@/lib/session';
import {
  registerForPushNotificationsAsync,
  sendPushTokenToServer,
} from '@/lib/notifications';
import { useNotificationsStore } from '@/store/notifications';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden (e.g. Fast Refresh) — nothing to do.
});

function isOrderUpdate(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as Record<string, unknown>).type === 'order_update'
  );
}

export default function RootLayout() {
  const { t } = useTranslation();
  const incrementOrderBadge = useNotificationsStore((s) => s.incrementOrderBadge);
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);

  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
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

    // Foreground notification — increment Orders badge for order_update type
    notificationListener.current = Notifications.addNotificationReceivedListener(
      (notification) => {
        if (isOrderUpdate(notification.request.content.data)) {
          incrementOrderBadge();
        }
      }
    );

    // Notification tap while the app is alive — navigate to Orders tab
    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        if (isOrderUpdate(response.notification.request.content.data)) {
          router.push('/(tabs)/orders');
        }
      }
    );

    // Cold start from a notification tap: the response listener above is not
    // yet attached when the tap happens, so check the last response explicitly.
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response && isOrderUpdate(response.notification.request.content.data)) {
          router.push('/(tabs)/orders');
        }
      })
      .catch(() => {
        // No stored response — normal cold start.
      });

    return () => {
      notificationListener.current?.remove();
      responseListener.current?.remove();
    };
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
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="product/[id]"
              options={{ headerShown: true, title: '', headerBackTitle: '' }}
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
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
