import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { COLORS } from './config';

// expo-notifications must NEVER be imported statically anywhere in the app:
// since SDK 53, Expo Go on Android has no remote-push support and the package
// THROWS during module evaluation there (warnOfExpoGoPushUsage, reached via
// TokenEmitter at import time) — the whole app dies on the import line. This
// module is the single gateway: it loads the package lazily via require() and
// only when the runtime supports it, so the app runs in Expo Go (without push)
// and gets full push behavior in development/production builds.

type NotificationsModule = typeof import('expo-notifications');

// 'storeClient' is expo-constants' ExecutionEnvironment.StoreClient, compared
// as a literal so this module stays import-safe under jest's partial mocks.
const isExpoGo = Constants.executionEnvironment === 'storeClient';

/** Push notifications work everywhere except web and Expo Go on Android. */
export const isPushSupported =
  Platform.OS !== 'web' && !(isExpoGo && Platform.OS === 'android');

let cachedModule: NotificationsModule | null = null;

function loadNotifications(): NotificationsModule | null {
  if (!isPushSupported) {
    return null;
  }
  if (!cachedModule) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cachedModule = require('expo-notifications') as NotificationsModule;
    // Configure foreground presentation once, on first successful load.
    cachedModule.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }
  return cachedModule;
}

function isOrderUpdate(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as Record<string, unknown>).type === 'order_update'
  );
}

/**
 * Registers for Expo push notifications and returns the Expo push token.
 *
 * Returns null (without throwing) when push is unavailable: Expo Go on
 * Android, web, simulator, permission denied, or no EAS project configured.
 * Getting a push token REQUIRES an EAS projectId (`extra.eas.projectId`,
 * written by `eas init`) — without one we skip the attempt instead of
 * throwing inside expo-notifications.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  const Notifications = loadNotifications();
  if (!Notifications) {
    if (__DEV__ && isExpoGo) {
      console.warn(
        '[push] Remote push is unavailable in Expo Go on Android (removed in SDK 53); use a development build to test push.'
      );
    }
    return null;
  }

  // Push notifications only work on physical devices
  if (!Device.isDevice) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Order Updates',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: COLORS.primary,
      sound: 'default',
    });
  }

  // Checked before the permission prompt: without a project no push can ever
  // arrive, and iOS lets an app ask only once.
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) {
    if (__DEV__) {
      console.warn(
        '[push] No EAS projectId configured (run `eas init`); skipping push-token registration.'
      );
    }
    return null;
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') return null;

  try {
    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    return tokenData.data;
  } catch (error) {
    if (__DEV__) console.warn('[push] getExpoPushTokenAsync failed:', error);
    return null;
  }
}

/**
 * Placeholder for binding the push token to the logged-in user.
 *
 * The backend currently has NO push-token endpoint (see apps/api controllers:
 * `/users/*` routes are admin-facing and none accepts a device token), so this
 * intentionally does nothing instead of 404-spamming /users/push-token on every
 * launch. When the endpoint ships, wire it here and call this after login and
 * from performLogout (to unbind).
 */
export async function sendPushTokenToServer(_token: string): Promise<void> {
  // no-op until the backend exposes a push-token binding endpoint
}

/**
 * Wires foreground/tap listeners for order_update pushes. Returns a cleanup
 * function (a no-op when push is unsupported: web, Expo Go on Android).
 */
export function addOrderUpdateListeners(handlers: {
  onReceived: () => void;
  onTapped: () => void;
}): () => void {
  const Notifications = loadNotifications();
  if (!Notifications) return () => undefined;

  const received = Notifications.addNotificationReceivedListener((notification) => {
    if (isOrderUpdate(notification.request.content.data)) {
      handlers.onReceived();
    }
  });

  const response = Notifications.addNotificationResponseReceivedListener((event) => {
    if (isOrderUpdate(event.notification.request.content.data)) {
      handlers.onTapped();
    }
  });

  return () => {
    received.remove();
    response.remove();
  };
}

/**
 * Cold start from a notification tap: response listeners are not yet attached
 * when the tap happens, so the stored last response must be checked explicitly.
 */
export function checkColdStartOrderTap(onTapped: () => void): void {
  const Notifications = loadNotifications();
  if (!Notifications) return;

  Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      if (response && isOrderUpdate(response.notification.request.content.data)) {
        onTapped();
      }
    })
    .catch(() => {
      // No stored response — normal cold start.
    });
}
