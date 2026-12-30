import '../helpers/disable-expo-lazy-fetch';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  registerForPushNotificationsAsync,
  sendPushTokenToServer,
} from '@/lib/notifications';

// All Expo modules here are mocked globally in jest.setup.ts. The module under
// test loads expo-notifications LAZILY (Expo Go on Android throws on static
// import), so the foreground handler registers on the first successful load,
// not at import time.
const setHandlerMock = Notifications.setNotificationHandler as jest.Mock;

const getPermissionsMock = Notifications.getPermissionsAsync as jest.Mock;
const requestPermissionsMock = Notifications.requestPermissionsAsync as jest.Mock;
const getTokenMock = Notifications.getExpoPushTokenAsync as jest.Mock;
const setChannelMock = Notifications.setNotificationChannelAsync as jest.Mock;

const mutableDevice = Device as { isDevice: boolean };
const mutableConstants = Constants as unknown as {
  expoConfig?: { extra?: { eas?: { projectId?: string } } } | null;
  easConfig?: { projectId?: string } | null;
};

const originalPlatformDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS');
const originalExpoConfig = mutableConstants.expoConfig;

function setPlatform(os: string): void {
  Object.defineProperty(Platform, 'OS', {
    value: os,
    configurable: true,
    writable: true,
  });
}

function setProjectId(projectId: string | undefined): void {
  mutableConstants.expoConfig = { extra: projectId ? { eas: { projectId } } : {} };
}

let warnSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mutableDevice.isDevice = true;
  setProjectId('project-abc');
  delete mutableConstants.easConfig;
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  warnSpy.mockRestore();
  mutableConstants.expoConfig = originalExpoConfig;
  delete mutableConstants.easConfig;
  if (originalPlatformDescriptor) {
    Object.defineProperty(Platform, 'OS', originalPlatformDescriptor);
  }
});

describe('lazy initialization', () => {
  // Runs first in this file: the initial registerForPushNotificationsAsync()
  // call performs the one-time lazy load that registers the handler.
  it('registers a foreground handler showing alert, sound, and badge on first load', async () => {
    await registerForPushNotificationsAsync();

    const foregroundHandler = setHandlerMock.mock.calls[0]?.[0] as
      | { handleNotification: () => Promise<Record<string, boolean>> }
      | undefined;
    expect(foregroundHandler).toBeDefined();

    const behavior = await foregroundHandler!.handleNotification();

    expect(behavior).toEqual({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    });
  });
});

describe('registerForPushNotificationsAsync', () => {
  it('returns null on a simulator without touching permissions', async () => {
    mutableDevice.isDevice = false;

    const token = await registerForPushNotificationsAsync();

    expect(token).toBeNull();
    expect(getPermissionsMock).not.toHaveBeenCalled();
    expect(getTokenMock).not.toHaveBeenCalled();
  });

  it('returns null when the user denies the permission request', async () => {
    getPermissionsMock.mockResolvedValueOnce({ status: 'undetermined' });
    requestPermissionsMock.mockResolvedValueOnce({ status: 'denied' });

    const token = await registerForPushNotificationsAsync();

    expect(token).toBeNull();
    expect(requestPermissionsMock).toHaveBeenCalledTimes(1);
    expect(getTokenMock).not.toHaveBeenCalled();
  });

  it('does not re-request permission when it is already granted', async () => {
    getPermissionsMock.mockResolvedValueOnce({ status: 'granted' });

    await registerForPushNotificationsAsync();

    expect(requestPermissionsMock).not.toHaveBeenCalled();
  });

  it('returns null without asking for permission when no EAS projectId is configured', async () => {
    setProjectId(undefined);

    const token = await registerForPushNotificationsAsync();

    expect(token).toBeNull();
    expect(getPermissionsMock).not.toHaveBeenCalled();
    expect(requestPermissionsMock).not.toHaveBeenCalled();
    expect(getTokenMock).not.toHaveBeenCalled();
  });

  it('returns the Expo push token when a projectId is configured', async () => {
    getTokenMock.mockResolvedValueOnce({ data: 'ExponentPushToken[real]' });

    const token = await registerForPushNotificationsAsync();

    expect(token).toBe('ExponentPushToken[real]');
    expect(getTokenMock).toHaveBeenCalledWith({ projectId: 'project-abc' });
  });

  it('falls back to easConfig.projectId when expoConfig has none', async () => {
    setProjectId(undefined);
    mutableConstants.easConfig = { projectId: 'eas-project' };

    await registerForPushNotificationsAsync();

    expect(getTokenMock).toHaveBeenCalledWith({ projectId: 'eas-project' });
  });

  it('returns null when fetching the push token throws', async () => {
    getTokenMock.mockRejectedValueOnce(new Error('EAS unreachable'));

    const token = await registerForPushNotificationsAsync();

    expect(token).toBeNull();
  });

  it('creates the orders notification channel on Android', async () => {
    setPlatform('android');

    await registerForPushNotificationsAsync();

    expect(setChannelMock).toHaveBeenCalledWith(
      'orders',
      expect.objectContaining({
        name: 'Order Updates',
        importance: Notifications.AndroidImportance.MAX,
        sound: 'default',
      })
    );
  });

  it('does not create an Android channel on iOS', async () => {
    setPlatform('ios');

    await registerForPushNotificationsAsync();

    expect(setChannelMock).not.toHaveBeenCalled();
  });
});

describe('sendPushTokenToServer', () => {
  it('resolves without doing anything (no backend endpoint yet)', async () => {
    await expect(sendPushTokenToServer('ExponentPushToken[x]')).resolves.toBeUndefined();
  });
});
