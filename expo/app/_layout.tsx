import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as Notifications from "expo-notifications";
import { AuthProvider } from "@/contexts/AuthContext";
import { JobSyncProvider } from "@/contexts/JobSyncContext";
import { PurchasesProvider } from "@/contexts/PurchasesContext";
import { trpc, trpcReactClient } from "@/lib/trpc";
import { registerForPushNotifications } from "@/utils/notifications";
import { configureRevenueCat } from "@/utils/revenuecat";
import { logger } from "@/utils/logger";

try {
  configureRevenueCat();
} catch {
  // RevenueCat native module may not be available in Expo Go / cloud preview
}

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      retryDelay: (attemptIndex) => Math.min(800 * 2 ** attemptIndex, 4000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: 'always',
      refetchOnMount: false,
      staleTime: 30 * 1000,
      gcTime: 10 * 60 * 1000,
    },
    mutations: {
      retry: 1,
      retryDelay: (attemptIndex) => Math.min(800 * 2 ** attemptIndex, 3000),
    },
  },
});

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false, headerBackTitle: "Back" }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="(customer)" />
      <Stack.Screen name="(worker)" />
      <Stack.Screen name="(admin)" />
    </Stack>
  );
}

export default function RootLayout() {
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  const responseListener = useRef<Notifications.EventSubscription | null>(null);

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    void registerForPushNotifications();

    notificationListener.current = Notifications.addNotificationReceivedListener((notification) => {
      logger.debug('[Notifications] Received', { title: notification.request.content.title });
    });

    responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
      logger.debug('[Notifications] Response', { data: response.notification.request.content.data });
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  return (
    <trpc.Provider client={trpcReactClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <AuthProvider>
            <PurchasesProvider>
              <JobSyncProvider>
                <RootLayoutNav />
              </JobSyncProvider>
            </PurchasesProvider>
          </AuthProvider>
        </GestureHandlerRootView>
      </QueryClientProvider>
    </trpc.Provider>
  );
}
