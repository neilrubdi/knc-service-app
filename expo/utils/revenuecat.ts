/**
 * RevenueCat configuration and helpers.
 *
 * On iOS/Android production builds the platform-specific API key is used.
 * In development or on web the iOS key is used as a fallback (Test Store
 * is not provisioned for this project yet).
 *
 * NOTE: react-native-purchases requires a native module that is NOT
 * available in Expo Go or Rork's cloud preview. The configure call is
 * wrapped in try/catch so the app doesn't crash in those environments.
 */
import { Platform } from 'react-native';

const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

function getRCToken(): string {
  // Prefer the Test Store key in dev/web when available
  const testKey = process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY?.trim();
  if ((isDev || Platform.OS === 'web') && testKey) {
    return testKey;
  }
  return (
    Platform.select({
      ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY?.trim() ?? '',
      android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim() ?? '',
      default: testKey ?? '',
    }) ?? ''
  );
}

let configured = false;

export function configureRevenueCat(): void {
  if (configured) return;
  configured = true; // Mark early so we never retry a failing init
  const apiKey = getRCToken();
  if (!apiKey) return;

  try {
    // Dynamic require so the module isn't eagerly evaluated before the guard
    const Purchases = require('react-native-purchases');
    Purchases.setLogLevel(isDev ? Purchases.LOG_LEVEL?.DEBUG ?? 0 : Purchases.LOG_LEVEL?.ERROR ?? 3);
    Purchases.default.configure({ apiKey });
  } catch {
    // Native module unavailable (Expo Go / Rork cloud preview / web).
    // The app continues without RevenueCat — safe to ignore.
  }
}

export { getRCToken };
