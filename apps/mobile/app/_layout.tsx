import { useEffect, useRef } from 'react';
import { Stack, router } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import {
  EBGaramond_400Regular,
  EBGaramond_500Medium,
  EBGaramond_600SemiBold,
  EBGaramond_700Bold,
  EBGaramond_800ExtraBold,
} from '@expo-google-fonts/eb-garamond';
import '@/lib/i18n';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OfflineBanner } from '@/components/OfflineBanner';
import { CONFIG } from '@/lib/config';
import {
  registerForPushNotificationsAsync,
  sendPushTokenToServer,
} from '@/lib/notifications';
import { useNotificationsStore } from '@/store/notifications';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: CONFIG.QUERY_STALE_TIME,
      retry: 2,
    },
  },
});

export default function RootLayout() {
  const incrementOrderBadge = useNotificationsStore((s) => s.incrementOrderBadge);
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);

  const [fontsLoaded, fontError] = useFonts({
    EBGaramond_400Regular,
    EBGaramond_500Medium,
    EBGaramond_600SemiBold,
    EBGaramond_700Bold,
    EBGaramond_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();

    // Request permission + register push token
    registerForPushNotificationsAsync().then((token) => {
      if (token) sendPushTokenToServer(token);
    });

    // Foreground notification — increment Orders badge for order_update type
    notificationListener.current = Notifications.addNotificationReceivedListener(
      (notification) => {
        const data = notification.request.content.data as Record<string, unknown>;
        if (data?.type === 'order_update') {
          incrementOrderBadge();
        }
      }
    );

    // Notification tap — navigate to Orders tab
    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as Record<string, unknown>;
        if (data?.type === 'order_update') {
          router.push('/(tabs)/orders');
        }
      }
    );

    return () => {
      notificationListener.current?.remove();
      responseListener.current?.remove();
    };
  }, [incrementOrderBadge]);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" backgroundColor={CONFIG.BRAND_COLOR} />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="product/[id]"
            options={{ headerShown: true, title: '', headerBackTitle: '' }}
          />
        </Stack>
        <OfflineBanner />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
