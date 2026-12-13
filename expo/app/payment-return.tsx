import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield, CheckCircle2, XCircle } from 'lucide-react-native';
import Colors from '@/constants/colors';

/**
 * Stripe Checkout return handler.
 *
 * When Stripe redirects back to `rork-app://payment-return?...`,
 * `expo-web-browser`'s `openAuthSessionAsync` captures the URL before
 * React Navigation processes it, so this screen is rarely rendered.
 * It exists as a safety net for edge cases where the deep link is
 * opened outside of the auth session flow.
 */
export default function PaymentReturnScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ status?: string }>();
  const redirected = useRef(false);

  useEffect(() => {
    if (redirected.current) return;
    redirected.current = true;

    // Navigate back — the calling payment screen already parsed the URL.
    // A small delay ensures any pending navigation settles.
    const t = setTimeout(() => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    }, 300);
    return () => clearTimeout(t);
  }, [router]);

  const isSuccess = params.status === 'success';
  const isCancel = params.status === 'cancel';

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.card}>
          {isSuccess ? (
            <CheckCircle2 size={48} color={Colors.success} />
          ) : isCancel ? (
            <XCircle size={48} color={Colors.gray400} />
          ) : (
            <ActivityIndicator size="large" color={Colors.accent} />
          )}
          <Text style={styles.title}>
            {isSuccess ? 'Payment Complete' : isCancel ? 'Payment Cancelled' : 'Processing Payment'}
          </Text>
          <Text style={styles.sub}>
            {isSuccess
              ? 'Your payment was successful. Returning to your booking...'
              : isCancel
                ? 'The payment was cancelled. You can try again from your booking.'
                : 'Completing your payment. Please wait...'}
          </Text>
        </View>
        <View style={styles.footer}>
          <Shield size={14} color={Colors.gray400} />
          <Text style={styles.footerText}>Secured by Stripe</Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  safe: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 24,
    padding: 36,
    alignItems: 'center',
    gap: 16,
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderColor: Colors.gray100,
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 20,
    elevation: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.gray800,
    textAlign: 'center' as const,
  },
  sub: {
    fontSize: 14,
    color: Colors.gray500,
    fontWeight: '500' as const,
    textAlign: 'center' as const,
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 40,
  },
  footerText: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
});
