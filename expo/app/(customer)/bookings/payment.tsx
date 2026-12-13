import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  CreditCard,
  Smartphone,
  Wallet,
  Building2,
  CheckCircle2,
  Shield,
  Lock,
  Receipt,
  Banknote,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpc } from '@/lib/trpc';
import { logger } from '@/utils/logger';

type PaymentMethod = 'credit_card' | 'debit_card' | 'paypal' | 'apple_pay' | 'google_pay' | 'bank_transfer';
type PaymentType = 'deposit' | 'full' | 'remaining';

interface PaymentMethodOption {
  id: PaymentMethod;
  label: string;
  sublabel: string;
  icon: typeof CreditCard;
  color: string;
  bg: string;
}

const PAYMENT_METHODS: PaymentMethodOption[] = [
  { id: 'credit_card', label: 'Credit Card', sublabel: 'Visa, Mastercard, Amex', icon: CreditCard, color: '#2563EB', bg: '#EFF6FF' },
  { id: 'debit_card', label: 'Debit Card', sublabel: 'All major banks', icon: CreditCard, color: '#059669', bg: '#ECFDF5' },
  { id: 'paypal', label: 'PayPal', sublabel: 'Pay with your PayPal account', icon: Wallet, color: '#0070BA', bg: '#E8F4FD' },
  { id: 'apple_pay', label: 'Apple Pay', sublabel: 'Quick & secure checkout', icon: Smartphone, color: '#1D1D1F', bg: '#F5F5F7' },
  { id: 'google_pay', label: 'Google Pay', sublabel: 'Pay with Google', icon: Smartphone, color: '#4285F4', bg: '#E8F0FE' },
  { id: 'bank_transfer', label: 'Bank Transfer', sublabel: 'Direct bank payment', icon: Building2, color: '#7C3AED', bg: '#F5F3FF' },
];

export default function PaymentScreen() {
  const { quoteId, jobId, amount, depositAmount, depositPercent, totalPaid, customerName } =
    useLocalSearchParams<{
      quoteId: string;
      jobId: string;
      amount: string;
      depositAmount: string;
      depositPercent: string;
      totalPaid: string;
      customerName: string;
    }>();
  const router = useRouter();
  const { user } = useAuth();

  const totalAmount = parseFloat(amount ?? '0');
  const deposit = parseFloat(depositAmount ?? '0');
  const paidSoFar = parseFloat(totalPaid ?? '0');
  const depositPaid = paidSoFar >= deposit;
  const remainingBalance = Math.max(0, totalAmount - paidSoFar);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const [paymentType, setPaymentType] = useState<PaymentType>(
    depositPaid ? 'remaining' : 'deposit'
  );
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [paymentSuccess, setPaymentSuccess] = useState<boolean>(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const successScale = useRef(new Animated.Value(0)).current;
  const checkAnim = useRef(new Animated.Value(0)).current;

  const utils = trpc.useUtils();

  const createIntentMut = trpc.customerFinance.createPaymentIntent.useMutation();
  const makePaymentMut = trpc.customerFinance.makePayment.useMutation();

  const [intent, setIntent] = useState<{
    clientSecret: string;
    publishableKey: string;
    paymentIntentId: string;
    env: 'live';
    amount: number;
  } | null>(null);
  const [sheetVisible, setSheetVisible] = useState<boolean>(false);

  const showSuccess = useCallback(() => {
    setIsProcessing(false);
    setPaymentSuccess(true);
    Animated.sequence([
      Animated.spring(successScale, { toValue: 1, friction: 4, tension: 40, useNativeDriver: true }),
      Animated.timing(checkAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
    utils.customerFinance.getQuoteForJob.invalidate({ jobId: jobId ?? '' });
    utils.customerFinance.getCustomerPayments.invalidate({ customerId: user?.id ?? '' });
  }, [successScale, checkAnim, utils, jobId, user]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const getPayAmount = useCallback((): number => {
    if (paymentType === 'deposit') return deposit;
    if (paymentType === 'remaining') return remainingBalance;
    return totalAmount;
  }, [paymentType, deposit, remainingBalance, totalAmount]);

  const env: 'live' = 'live' as const;

  const startPayment = useCallback(async () => {
    if (!selectedMethod) return;
    const payAmount = getPayAmount();
    setIsProcessing(true);
    try {
      const res: any = await createIntentMut.mutateAsync({
        invoiceId: quoteId ?? '',
        customerId: user?.id ?? '',
        env,
      });

      const clientSecret: string | undefined = res?.client_secret ?? res?.clientSecret;
      const paymentIntentId: string | undefined = res?.payment_intent_id ?? res?.paymentIntentId;
      const pkFromGateway: string | undefined = res?.publishable_key_env ?? res?.publishable_key ?? res?.publishableKey;
      const publishableKey = (pkFromGateway && pkFromGateway.startsWith('pk_'))
        ? pkFromGateway
        : (process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '');

      if (!clientSecret || !paymentIntentId) {
        throw new Error('Payment gateway did not return a client secret. Please try again.');
      }
      if (!publishableKey) {
        throw new Error('Stripe publishable key is not configured.');
      }

      setIntent({
        clientSecret,
        publishableKey,
        paymentIntentId,
        env,
        amount: payAmount,
      });
      setSheetVisible(true);
      setIsProcessing(false);
    } catch (err: any) {
      logger.error('createPaymentIntent failed', { error: err?.message });
      setIsProcessing(false);
      Alert.alert('Payment Failed', err?.message ?? 'Something went wrong. Please try again.');
    }
  }, [selectedMethod, getPayAmount, createIntentMut, quoteId, jobId, user, env]);

  const finalizePayment = useCallback(async (paymentIntentId: string) => {
    setSheetVisible(false);
    setIsProcessing(true);
    try {
      await makePaymentMut.mutateAsync({
        customerId: user?.id ?? '',
        invoiceId: quoteId ?? '',
        amount: Number(getPayAmount().toFixed(2)),
        method: 'card',
        paymentIntentId,
        env,
      });
      showSuccess();
    } catch (err: any) {
      logger.error('makePayment failed', { error: err?.message });
      setIsProcessing(false);
      Alert.alert(
        'Payment Recorded Issue',
        err?.message ?? 'Payment succeeded but we could not record it. Please contact support.',
      );
    }
  }, [makePaymentMut, user, quoteId, jobId, getPayAmount, selectedMethod, paymentType, env, showSuccess]);

  const onWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as {
        type: 'success' | 'pending' | 'error' | 'cancel';
        paymentIntentId?: string;
        message?: string;
        status?: string;
      };
      // WebView payment message received
      if (data.type === 'success' && data.paymentIntentId) {
        void finalizePayment(data.paymentIntentId);
      } else if (data.type === 'cancel') {
        setSheetVisible(false);
      } else if (data.type === 'pending') {
        setSheetVisible(false);
        Alert.alert('Payment Pending', 'Your payment is still processing. We\u2019ll update your booking shortly.');
      } else if (data.type === 'error') {
        Alert.alert('Payment Failed', data.message ?? 'Please try a different card.');
      }
    } catch (e) {
      logger.error('WebView message parse failed', { error: e instanceof Error ? e.message : String(e) });
    }
  }, [finalizePayment]);

  const handlePayment = useCallback(() => {
    if (!selectedMethod) {
      Alert.alert('Select Payment Method', 'Please choose a payment method to continue.');
      return;
    }
    const payAmount = getPayAmount();
    Alert.alert(
      'Confirm Payment',
      `Pay \u00a3${payAmount.toFixed(2)} securely via Stripe?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', onPress: () => { void startPayment(); } },
      ]
    );
  }, [selectedMethod, getPayAmount, startPayment]);

  if (paymentSuccess) {
    return (
      <View style={styles.container}>
        <View style={styles.successContainer}>
          <Animated.View style={[styles.successCircle, { transform: [{ scale: successScale }] }]}>
            <Animated.View style={{ opacity: checkAnim }}>
              <CheckCircle2 size={56} color={Colors.white} />
            </Animated.View>
          </Animated.View>
          <Text style={styles.successTitle}>Payment Successful</Text>
          <Text style={styles.successAmount}>£{getPayAmount().toFixed(2)}</Text>
          <Text style={styles.successSub}>
            {paymentType === 'deposit' ? 'Deposit paid successfully' : paymentType === 'remaining' ? 'Remaining balance paid' : 'Full payment received'}
          </Text>
          <View style={styles.successDetails}>
            <View style={styles.successDetailRow}>
              <Text style={styles.successDetailLabel}>Method</Text>
              <Text style={styles.successDetailValue}>{selectedMethod?.replace(/_/g, ' ')}</Text>
            </View>
            <View style={styles.successDetailRow}>
              <Text style={styles.successDetailLabel}>Job</Text>
              <Text style={styles.successDetailValue}>{jobId}</Text>
            </View>
            <View style={styles.successDetailRow}>
              <Text style={styles.successDetailLabel}>Status</Text>
              <View style={styles.successStatusBadge}>
                <Text style={styles.successStatusText}>Completed</Text>
              </View>
            </View>
          </View>
          <TouchableOpacity
            style={styles.successBtn}
            onPress={() => router.back()}
            testID="back-to-booking"
          >
            <Text style={styles.successBtnText}>Back to Booking</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => router.back()}
              testID="payment-back"
            >
              <ArrowLeft size={20} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Make Payment</Text>
            <View style={styles.backBtn} />
          </View>
        </SafeAreaView>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
            <View style={styles.quoteCard}>
              <View style={styles.quoteCardHeader}>
                <Receipt size={18} color={Colors.accent} />
                <Text style={styles.quoteCardTitle}>Quote Summary</Text>
              </View>
              <View style={styles.quoteAmountRow}>
                <Text style={styles.quoteLabel}>Total Quote</Text>
                <Text style={styles.quoteAmount}>£{totalAmount.toFixed(2)}</Text>
              </View>
              <View style={styles.quoteDivider} />
              <View style={styles.quoteBreakdown}>
                <View style={styles.quoteBreakdownRow}>
                  <Text style={styles.breakdownLabel}>Deposit ({depositPercent ?? '30'}%)</Text>
                  <Text style={styles.breakdownValue}>£{deposit.toFixed(2)}</Text>
                </View>
                <View style={styles.quoteBreakdownRow}>
                  <Text style={styles.breakdownLabel}>Paid so far</Text>
                  <Text style={[styles.breakdownValue, { color: Colors.success }]}>£{paidSoFar.toFixed(2)}</Text>
                </View>
                <View style={styles.quoteBreakdownRow}>
                  <Text style={styles.breakdownLabel}>Remaining</Text>
                  <Text style={[styles.breakdownValue, { color: remainingBalance > 0 ? Colors.danger : Colors.success }]}>
                    £{remainingBalance.toFixed(2)}
                  </Text>
                </View>
              </View>
            </View>

            {remainingBalance > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>What would you like to pay?</Text>
                <View style={styles.paymentTypeRow}>
                  {!depositPaid && (
                    <TouchableOpacity
                      style={[
                        styles.paymentTypeBtn,
                        paymentType === 'deposit' && styles.paymentTypeBtnActive,
                      ]}
                      onPress={() => setPaymentType('deposit')}
                      testID="pay-type-deposit"
                    >
                      <View style={[styles.paymentTypeIcon, paymentType === 'deposit' && styles.paymentTypeIconActive]}>
                        <Banknote size={18} color={paymentType === 'deposit' ? Colors.white : Colors.accent} />
                      </View>
                      <Text style={[styles.paymentTypeLabel, paymentType === 'deposit' && styles.paymentTypeLabelActive]}>
                        Deposit
                      </Text>
                      <Text style={[styles.paymentTypeAmount, paymentType === 'deposit' && styles.paymentTypeAmountActive]}>
                        £{deposit.toFixed(2)}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {depositPaid && (
                    <TouchableOpacity
                      style={[
                        styles.paymentTypeBtn,
                        paymentType === 'remaining' && styles.paymentTypeBtnActive,
                      ]}
                      onPress={() => setPaymentType('remaining')}
                      testID="pay-type-remaining"
                    >
                      <View style={[styles.paymentTypeIcon, paymentType === 'remaining' && styles.paymentTypeIconActive]}>
                        <Banknote size={18} color={paymentType === 'remaining' ? Colors.white : Colors.info} />
                      </View>
                      <Text style={[styles.paymentTypeLabel, paymentType === 'remaining' && styles.paymentTypeLabelActive]}>
                        Remaining
                      </Text>
                      <Text style={[styles.paymentTypeAmount, paymentType === 'remaining' && styles.paymentTypeAmountActive]}>
                        £{remainingBalance.toFixed(2)}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[
                      styles.paymentTypeBtn,
                      paymentType === 'full' && styles.paymentTypeBtnActive,
                    ]}
                    onPress={() => setPaymentType('full')}
                    testID="pay-type-full"
                  >
                    <View style={[styles.paymentTypeIcon, paymentType === 'full' && styles.paymentTypeIconActive]}>
                      <CreditCard size={18} color={paymentType === 'full' ? Colors.white : Colors.success} />
                    </View>
                    <Text style={[styles.paymentTypeLabel, paymentType === 'full' && styles.paymentTypeLabelActive]}>
                      {depositPaid ? 'Full Amount' : 'Pay in Full'}
                    </Text>
                    <Text style={[styles.paymentTypeAmount, paymentType === 'full' && styles.paymentTypeAmountActive]}>
                      £{(depositPaid ? remainingBalance : totalAmount).toFixed(2)}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Payment Method</Text>
              <View style={styles.methodsGrid}>
                {PAYMENT_METHODS.map((method) => {
                  const isSelected = selectedMethod === method.id;
                  const MethodIcon = method.icon;
                  return (
                    <TouchableOpacity
                      key={method.id}
                      style={[
                        styles.methodCard,
                        isSelected && styles.methodCardActive,
                        isSelected && { borderColor: method.color },
                      ]}
                      onPress={() => setSelectedMethod(method.id)}
                      activeOpacity={0.7}
                      testID={`method-${method.id}`}
                    >
                      <View style={[styles.methodIconWrap, { backgroundColor: isSelected ? method.color : method.bg }]}>
                        <MethodIcon size={20} color={isSelected ? Colors.white : method.color} />
                      </View>
                      <Text style={[styles.methodLabel, isSelected && { color: method.color, fontWeight: '700' as const }]}>
                        {method.label}
                      </Text>
                      <Text style={styles.methodSublabel}>{method.sublabel}</Text>
                      {isSelected && (
                        <View style={[styles.methodCheck, { backgroundColor: method.color }]}>
                          <CheckCircle2 size={12} color={Colors.white} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {selectedMethod && (
              <View style={styles.stripeNotice}>
                <Lock size={14} color={Colors.primary} />
                <Text style={styles.stripeNoticeText}>
                  Your card details are entered securely inside a Stripe-hosted form. We never see your card.
                </Text>
              </View>
            )}

            <View style={styles.securityRow}>
              <Shield size={14} color={Colors.success} />
              <Text style={styles.securityText}>Payments powered by Stripe · PCI DSS compliant</Text>
            </View>
          </Animated.View>
        </ScrollView>

        {remainingBalance > 0 && (
          <View style={styles.bottomBar}>
            <SafeAreaView edges={['bottom']}>
              <View style={styles.bottomBarInner}>
                <View style={styles.bottomBarLeft}>
                  <Text style={styles.bottomBarLabel}>Total to pay</Text>
                  <Text style={styles.bottomBarAmount}>£{getPayAmount().toFixed(2)}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.payBtn, isProcessing && styles.payBtnDisabled]}
                  onPress={handlePayment}
                  disabled={isProcessing || !selectedMethod}
                  activeOpacity={0.8}
                  testID="pay-now-btn"
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color={Colors.white} />
                  ) : (
                    <>
                      <Lock size={16} color={Colors.white} />
                      <Text style={styles.payBtnText}>Pay Now</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </SafeAreaView>
          </View>
        )}
      </KeyboardAvoidingView>

      <Modal
        visible={sheetVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSheetVisible(false)}
      >
        <SafeAreaView style={styles.sheetContainer} edges={['top']}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Secure Payment</Text>
            <TouchableOpacity onPress={() => setSheetVisible(false)} style={styles.sheetClose} testID="sheet-close">
              <Text style={styles.sheetCloseText}>Cancel</Text>
            </TouchableOpacity>
          </View>
          {intent ? (
            <WebView
              originWhitelist={["*"]}
              source={{ html: buildStripeHtml(intent.publishableKey, intent.clientSecret, intent.amount) }}
              onMessage={onWebViewMessage}
              javaScriptEnabled
              domStorageEnabled
              style={styles.webview}
              startInLoadingState
              renderLoading={() => (
                <View style={styles.webviewLoader}>
                  <ActivityIndicator size="large" color={Colors.accent} />
                </View>
              )}
            />
          ) : (
            <View style={styles.webviewLoader}>
              <ActivityIndicator size="large" color={Colors.accent} />
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function buildStripeHtml(publishableKey: string, clientSecret: string, amount: number): string {
  const safePk = publishableKey.replace(/'/g, "");
  const safeCs = clientSecret.replace(/'/g, "");
  const amountLabel = `£${amount.toFixed(2)}`;
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1">
<script src="https://js.stripe.com/v3/"></script>
<style>
* { box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin:0; padding:20px; background:#F7F8FA; color:#111827; }
.label { font-size:11px; font-weight:700; color:#6B7280; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px; }
#payment-element { background:#FFFFFF; padding:16px; border-radius:14px; border:1px solid #E5E7EB; }
button { width:100%; padding:16px; border-radius:14px; border:none; background:#16A34A; color:#FFFFFF; font-size:16px; font-weight:700; margin-top:18px; cursor:pointer; }
button:disabled { opacity:0.6; }
.err { color:#B91C1C; font-size:13px; margin-top:10px; min-height:18px; font-weight:500; }
.lock { display:flex; align-items:center; justify-content:center; gap:6px; margin-top:14px; font-size:11px; color:#9CA3AF; }
</style>
</head>
<body>
<div class="label">Payment Details</div>
<div id="payment-element"></div>
<div class="err" id="err"></div>
<button id="submit">Pay ${amountLabel}</button>
<div class="lock">🔒 Secured by Stripe</div>
<script>
(function() {
  function post(msg) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    }
  }
  try {
    var stripe = Stripe('${safePk}');
    var elements = stripe.elements({ clientSecret: '${safeCs}', appearance: { theme: 'stripe', variables: { colorPrimary: '#0F4C81', borderRadius: '10px' } } });
    var paymentElement = elements.create('payment', { layout: 'tabs' });
    paymentElement.mount('#payment-element');
    var btn = document.getElementById('submit');
    var errEl = document.getElementById('err');
    btn.addEventListener('click', async function() {
      btn.disabled = true; errEl.textContent = '';
      try {
        var result = await stripe.confirmPayment({ elements: elements, redirect: 'if_required' });
        if (result.error) {
          errEl.textContent = result.error.message || 'Payment failed';
          btn.disabled = false;
          post({ type: 'error', message: result.error.message });
          return;
        }
        var pi = result.paymentIntent;
        if (pi && (pi.status === 'succeeded' || pi.status === 'requires_capture')) {
          post({ type: 'success', paymentIntentId: pi.id, status: pi.status });
        } else {
          post({ type: 'pending', status: pi ? pi.status : 'unknown' });
        }
      } catch (e) {
        errEl.textContent = (e && e.message) || 'Unexpected error';
        btn.disabled = false;
        post({ type: 'error', message: errEl.textContent });
      }
    });
  } catch (e) {
    document.body.innerHTML = '<div style="padding:20px;color:#B91C1C">Failed to load payment form: ' + (e.message || e) + '</div>';
    post({ type: 'error', message: (e && e.message) || 'init error' });
  }
})();
</script>
</body>
</html>`;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  headerBg: {
    backgroundColor: Colors.primary,
    paddingBottom: 16,
    paddingHorizontal: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 120,
  },
  quoteCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.gray100,
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 3,
  },
  quoteCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  quoteCardTitle: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.gray700,
  },
  quoteAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  quoteLabel: {
    fontSize: 14,
    color: Colors.gray500,
    fontWeight: '500' as const,
  },
  quoteAmount: {
    fontSize: 28,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  quoteDivider: {
    height: 1,
    backgroundColor: Colors.gray100,
    marginBottom: 14,
  },
  quoteBreakdown: {
    gap: 10,
  },
  quoteBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 13,
    color: Colors.gray500,
    fontWeight: '500' as const,
  },
  breakdownValue: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.gray700,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.gray700,
    marginBottom: 14,
  },
  paymentTypeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  paymentTypeBtn: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.gray100,
    gap: 8,
  },
  paymentTypeBtnActive: {
    borderColor: Colors.accent,
    backgroundColor: '#FFFBF0',
  },
  paymentTypeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.gray50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paymentTypeIconActive: {
    backgroundColor: Colors.accent,
  },
  paymentTypeLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.gray600,
    textAlign: 'center' as const,
  },
  paymentTypeLabelActive: {
    color: Colors.primary,
    fontWeight: '700' as const,
  },
  paymentTypeAmount: {
    fontSize: 15,
    fontWeight: '800' as const,
    color: Colors.gray400,
  },
  paymentTypeAmountActive: {
    color: Colors.primary,
  },
  methodsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  methodCard: {
    width: '47%' as unknown as number,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: Colors.gray100,
    gap: 8,
    position: 'relative',
  },
  methodCardActive: {
    backgroundColor: Colors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  methodIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  methodLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray700,
  },
  methodSublabel: {
    fontSize: 11,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  methodCheck: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardForm: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    gap: 16,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  cardField: {
    gap: 6,
  },
  cardFieldLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.gray500,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  cardInput: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
    color: Colors.gray800,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  cardInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  cardFieldRow: {
    flexDirection: 'row',
    gap: 12,
  },
  stripeNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  stripeNoticeText: {
    flex: 1,
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '500' as const,
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
    marginBottom: 20,
  },
  securityText: {
    fontSize: 11,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  bottomBar: {
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  bottomBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
  },
  bottomBarLeft: {
    gap: 2,
  },
  bottomBarLabel: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  bottomBarAmount: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.success,
    paddingHorizontal: 28,
    paddingVertical: 16,
    borderRadius: 14,
  },
  payBtnDisabled: {
    opacity: 0.6,
  },
  payBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  successContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    backgroundColor: Colors.offWhite,
  },
  successCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: Colors.success,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.primary,
    marginBottom: 8,
  },
  successAmount: {
    fontSize: 36,
    fontWeight: '800' as const,
    color: Colors.success,
    marginBottom: 6,
  },
  successSub: {
    fontSize: 15,
    color: Colors.gray500,
    fontWeight: '500' as const,
    marginBottom: 30,
  },
  successDetails: {
    width: '100%',
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 20,
    gap: 14,
    marginBottom: 30,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  successDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  successDetailLabel: {
    fontSize: 13,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  successDetailValue: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.gray700,
    textTransform: 'capitalize' as const,
  },
  successStatusBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  successStatusText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.success,
  },
  successBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 36,
    paddingVertical: 16,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  successBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  sheetContainer: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
    backgroundColor: Colors.white,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.gray800,
  },
  sheetClose: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  sheetCloseText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.danger,
  },
  webview: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  webviewLoader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
