import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { logger } from '@/utils/logger';

const debugLog: (...args: any[]) => void =
  typeof __DEV__ !== 'undefined' && __DEV__ ? console.log.bind(console) : () => {};

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'web') {
    debugLog('[Notifications] Web platform - skipping push registration');
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      debugLog('[Notifications] Permission not granted');
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#E8A838',
        sound: 'default',
        enableVibrate: true,
        showBadge: true,
      });
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: process.env.EXPO_PUBLIC_PROJECT_ID,
    });

    debugLog('[Notifications] Push token obtained');
    return tokenData.data;
  } catch (err: any) {
    logger.error('[Notifications] Registration error', { error: err?.message });
    return null;
  }
}

export async function scheduleLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  if (Platform.OS === 'web') {
    debugLog('[Notifications] Web platform - skipping local notification');
    return;
  }
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: data ?? {},
        sound: 'default',
      },
      trigger: null,
    });
    debugLog('[Notifications] Local notification scheduled:', title);
  } catch (err: any) {
    logger.error('[Notifications] Schedule error', { error: err?.message });
  }
}

export async function setBadgeCount(count: number): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.setBadgeCountAsync(count);
  } catch (err: any) {
    logger.error('[Notifications] Badge error', { error: err?.message });
  }
}
