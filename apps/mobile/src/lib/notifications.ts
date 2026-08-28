import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Configure how notifications are shown when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Registers for Expo push notifications and returns the Expo push token.
 *
 * Returns null (without throwing) when push is unavailable: simulator/web,
 * permission denied, or no EAS project configured. Getting a push token
 * REQUIRES an EAS projectId (`extra.eas.projectId`, written by `eas init`) —
 * without one we skip the attempt instead of throwing inside expo-notifications.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  // Push notifications only work on physical devices
  if (!Device.isDevice) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Order Updates',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#D4AF37',
      sound: 'default',
    });
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') return null;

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
