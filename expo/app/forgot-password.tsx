import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield, Mail, ArrowLeft, KeyRound, CheckCircle } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { trpcClient } from '@/lib/trpc';
import { logger } from '@/utils/logger';

type Step = 'email' | 'code' | 'newPassword' | 'success';

export default function ForgotPasswordScreen() {
  const router = useRouter();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState<string>('');
  const [code, setCode] = useState<string>('');
  const [resetToken, setResetToken] = useState<string>('');
  const [maskedEmail, setMaskedEmail] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const animateTransition = (callback: () => void) => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      callback();
      Animated.timing(fadeAnim, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    });
  };

  const handleRequestReset = async () => {
    if (!email.trim()) {
      shake();
      Alert.alert('Missing Email', 'Please enter your email address.');
      return;
    }

    setLoading(true);
    try {
      const result = await trpcClient.auth.forgotPassword.mutate({ email: email.trim() });
      // Code sent
      setMaskedEmail(result.maskedEmail);
      if (result.resetToken) {
        setResetToken(result.resetToken);
      }
      animateTransition(() => setStep('code'));
    } catch (e: any) {
      logger.error('Forgot password error', { error: e instanceof Error ? e.message : String(e) });
      const message = e?.message || 'Something went wrong. Please try again.';
      Alert.alert('Error', message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async () => {
    if (code.length !== 6) {
      shake();
      Alert.alert('Invalid Code', 'Please enter the 6-digit code.');
      return;
    }

    setLoading(true);
    try {
      await trpcClient.auth.verifyResetCode.mutate({ token: resetToken, code });
      animateTransition(() => setStep('newPassword'));
    } catch (e: any) {
      logger.error('Verify code error', { error: e instanceof Error ? e.message : String(e) });
      shake();
      const message = e?.message || 'Invalid or expired code. Please try again.';
      Alert.alert('Verification Failed', message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 8) {
      shake();
      Alert.alert('Weak Password', 'Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      shake();
      Alert.alert('Mismatch', 'Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await trpcClient.auth.resetPassword.mutate({
        token: resetToken,
        code,
        newPassword,
      });
      animateTransition(() => setStep('success'));
    } catch (e: any) {
      logger.error('Reset password error', { error: e instanceof Error ? e.message : String(e) });
      const message = e?.message || 'Failed to reset password. Please try again.';
      Alert.alert('Error', message);
    } finally {
      setLoading(false);
    }
  };

  const renderEmailStep = () => (
    <View style={styles.stepContent}>
      <View style={styles.iconCircle}>
        <Mail size={32} color={Colors.primary} />
      </View>
      <Text style={styles.stepTitle}>Forgot your password?</Text>
      <Text style={styles.stepDesc}>
        Enter the email address associated with your account and we'll send you a verification code.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Email Address</Text>
        <View style={styles.inputRow}>
          <Mail size={18} color={Colors.gray400} />
          <TextInput
            style={styles.input}
            placeholder="john@example.com"
            placeholderTextColor={Colors.gray300}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
            testID="forgot-email-input"
          />
        </View>
      </View>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={handleRequestReset}
        activeOpacity={0.85}
        disabled={loading}
        testID="request-reset-btn"
      >
        {loading ? (
          <ActivityIndicator color={Colors.white} />
        ) : (
          <Text style={styles.primaryBtnText}>Send Reset Code</Text>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderCodeStep = () => (
    <View style={styles.stepContent}>
      <View style={styles.iconCircle}>
        <KeyRound size={32} color={Colors.primary} />
      </View>
      <Text style={styles.stepTitle}>Enter verification code</Text>
      <Text style={styles.stepDesc}>
        We've sent a 6-digit code to {maskedEmail}. Please check your email and enter the code below.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Verification Code</Text>
        <View style={styles.inputRow}>
          <KeyRound size={18} color={Colors.gray400} />
          <TextInput
            style={[styles.input, styles.codeInput]}
            placeholder="000000"
            placeholderTextColor={Colors.gray300}
            keyboardType="number-pad"
            maxLength={6}
            value={code}
            onChangeText={setCode}
            testID="reset-code-input"
          />
        </View>
      </View>

      <View style={styles.codeNote}>
        <Text style={styles.codeNoteText}>
          Code expires in 15 minutes. Check your spam folder if you don't see it.
        </Text>
      </View>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={handleVerifyCode}
        activeOpacity={0.85}
        disabled={loading}
        testID="verify-code-btn"
      >
        {loading ? (
          <ActivityIndicator color={Colors.white} />
        ) : (
          <Text style={styles.primaryBtnText}>Verify Code</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.secondaryBtn}
        onPress={() => {
          setCode('');
          animateTransition(() => setStep('email'));
        }}
      >
        <Text style={styles.secondaryBtnText}>Didn't receive it? Try again</Text>
      </TouchableOpacity>
    </View>
  );

  const renderNewPasswordStep = () => (
    <View style={styles.stepContent}>
      <View style={styles.iconCircle}>
        <KeyRound size={32} color={Colors.primary} />
      </View>
      <Text style={styles.stepTitle}>Create new password</Text>
      <Text style={styles.stepDesc}>
        Your new password must be at least 8 characters with a mix of uppercase, lowercase, numbers, and special characters.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>New Password</Text>
        <View style={styles.inputRow}>
          <KeyRound size={18} color={Colors.gray400} />
          <TextInput
            style={styles.input}
            placeholder="Min 8 characters"
            placeholderTextColor={Colors.gray300}
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
            testID="new-password-input"
          />
        </View>
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Confirm New Password</Text>
        <View style={[
          styles.inputRow,
          confirmPassword.length > 0 && newPassword !== confirmPassword && styles.inputRowError,
          confirmPassword.length > 0 && newPassword === confirmPassword && styles.inputRowSuccess,
        ]}>
          <KeyRound size={18} color={Colors.gray400} />
          <TextInput
            style={styles.input}
            placeholder="Re-enter password"
            placeholderTextColor={Colors.gray300}
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            testID="confirm-new-password-input"
          />
        </View>
        {confirmPassword.length > 0 && newPassword !== confirmPassword && (
          <Text style={styles.errorHint}>Passwords do not match</Text>
        )}
        {confirmPassword.length > 0 && newPassword === confirmPassword && (
          <Text style={styles.successHint}>Passwords match</Text>
        )}
      </View>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={handleResetPassword}
        activeOpacity={0.85}
        disabled={loading}
        testID="reset-password-btn"
      >
        {loading ? (
          <ActivityIndicator color={Colors.white} />
        ) : (
          <Text style={styles.primaryBtnText}>Reset Password</Text>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderSuccessStep = () => (
    <View style={styles.stepContent}>
      <View style={[styles.iconCircle, styles.successCircle]}>
        <CheckCircle size={32} color={Colors.success} />
      </View>
      <Text style={styles.stepTitle}>Password Reset!</Text>
      <Text style={styles.stepDesc}>
        Your password has been successfully reset. You can now sign in with your new password.
      </Text>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={() => router.back()}
        activeOpacity={0.85}
        testID="back-to-login-btn"
      >
        <Text style={styles.primaryBtnText}>Back to Sign In</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.topBar}>
        <SafeAreaView edges={['top']}>
          <View style={styles.topBarContent}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <ArrowLeft size={22} color={Colors.white} />
            </TouchableOpacity>
            <View style={styles.topBarCenter}>
              <Shield size={20} color={Colors.accent} />
              <Text style={styles.topBarTitle}>KNC Solutions</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>
        </SafeAreaView>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.progressRow}>
            {(['email', 'code', 'newPassword', 'success'] as Step[]).map((s, i) => (
              <View
                key={s}
                style={[
                  styles.progressDot,
                  (step === s || (['email', 'code', 'newPassword', 'success'].indexOf(step) > i)) && styles.progressDotActive,
                ]}
              />
            ))}
          </View>

          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateX: shakeAnim }] }}>
            {step === 'email' && renderEmailStep()}
            {step === 'code' && renderCodeStep()}
            {step === 'newPassword' && renderNewPasswordStep()}
            {step === 'success' && renderSuccessStep()}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    backgroundColor: Colors.primary,
    paddingBottom: 16,
  },
  topBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBarCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 40,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 32,
  },
  progressDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.gray200,
  },
  progressDotActive: {
    backgroundColor: Colors.accent,
    width: 24,
  },
  stepContent: {
    gap: 20,
    alignItems: 'center',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primaryLight + '22',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  successCircle: {
    backgroundColor: Colors.successLight,
  },
  stepTitle: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.primary,
    textAlign: 'center',
  },
  stepDesc: {
    fontSize: 14,
    color: Colors.gray500,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  inputGroup: {
    width: '100%',
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.gray700,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.gray100,
    paddingHorizontal: 16,
    gap: 12,
    height: 54,
  },
  inputRowError: {
    borderColor: Colors.danger,
    borderWidth: 1.5,
  },
  inputRowSuccess: {
    borderColor: Colors.success,
    borderWidth: 1.5,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: Colors.gray800,
  },
  codeInput: {
    fontSize: 24,
    letterSpacing: 8,
    fontWeight: '700' as const,
    textAlign: 'center',
  },
  codeNote: {
    backgroundColor: Colors.infoLight,
    borderRadius: 10,
    padding: 12,
    width: '100%',
  },
  codeNoteText: {
    fontSize: 13,
    color: Colors.info,
    textAlign: 'center',
    lineHeight: 18,
  },
  primaryBtn: {
    width: '100%',
    height: 56,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  primaryBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  secondaryBtn: {
    paddingVertical: 12,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  errorHint: {
    fontSize: 12,
    color: Colors.danger,
    fontWeight: '500' as const,
    paddingLeft: 4,
  },
  successHint: {
    fontSize: 12,
    color: Colors.success,
    fontWeight: '500' as const,
    paddingLeft: 4,
  },
});
