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
  Animated,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield, Mail, Lock, Eye, EyeOff, ArrowLeft } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types';
import { logger } from '@/utils/logger';

export default function LoginScreen() {
  const router = useRouter();
  const { role } = useLocalSearchParams<{ role: string }>();
  const { login } = useAuth();

  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  const isCustomer = role === 'customer';
  const isAdmin = role === 'admin';
  const userRole: UserRole = isCustomer ? 'customer' : isAdmin ? 'admin' : 'worker';

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      shake();
      Alert.alert('Missing fields', 'Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      const user = await login(email.trim(), password, userRole);
      // Login successful
      if (user.role === 'customer') {
        router.replace('/(customer)/home' as any);
      } else if (user.role === 'admin') {
        router.replace('/(admin)/dashboard' as any);
      } else {
        router.replace('/(worker)/dashboard' as any);
      }
    } catch (e: any) {
      logger.error('Login error', { error: e instanceof Error ? e.message : String(e) });
      let message = 'Please check your credentials and try again.';
      if (e?.message) {
        message = e.message;
      } else if (e?.data?.message) {
        message = e.data.message;
      }
      const lower = message.toLowerCase();
      if (
        lower.includes('temporarily unavailable') ||
        lower.includes('server is busy') ||
        lower.includes('rate limit') ||
        e?.name === 'ServerBusyError'
      ) {
        message = 'The server is temporarily unavailable. Please wait a minute and try again.';
      } else if (lower.includes('fetch') || lower.includes('network')) {
        message = 'Unable to connect to the server. Please check your internet connection and try again.';
      }
      Alert.alert('Login failed', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.topBar, isAdmin ? styles.topBarAdmin : isCustomer ? styles.topBarCustomer : styles.topBarWorker]}>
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
          <View style={styles.header}>
            <View style={[styles.roleBadge, isAdmin ? styles.adminBadge : isCustomer ? styles.customerBadge : styles.workerBadge]}>
              <Text style={[styles.roleBadgeText, isAdmin && styles.adminBadgeText]}>
                {isAdmin ? 'Admin' : isCustomer ? 'Customer' : 'Worker'}
              </Text>
            </View>
            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>
              Sign in to your {isAdmin ? 'admin' : isCustomer ? 'customer' : 'worker'} account
            </Text>
          </View>

          <Animated.View style={[styles.form, { transform: [{ translateX: shakeAnim }] }]}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email</Text>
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
                  testID="email-input"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputRow}>
                <Lock size={18} color={Colors.gray400} />
                <TextInput
                  style={styles.input}
                  placeholder="Enter password"
                  placeholderTextColor={Colors.gray300}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  testID="password-input"
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  {showPassword ? (
                    <EyeOff size={18} color={Colors.gray400} />
                  ) : (
                    <Eye size={18} color={Colors.gray400} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity style={styles.forgotBtn} onPress={() => router.push('/forgot-password' as any)}>
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.loginBtn, isAdmin ? styles.adminLoginBtn : isCustomer ? styles.customerLoginBtn : styles.workerLoginBtn]}
              onPress={handleLogin}
              activeOpacity={0.85}
              disabled={loading}
              testID="login-submit-btn"
            >
              {loading ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={[styles.loginBtnText, isAdmin ? styles.adminLoginText : isCustomer ? styles.customerLoginText : styles.workerLoginText]}>
                  Sign In
                </Text>
              )}
            </TouchableOpacity>
          </Animated.View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Don&apos;t have an account? </Text>
            <TouchableOpacity onPress={() => router.push({ pathname: '/register', params: { role: role ?? 'customer' } } as any)}>
              <Text style={styles.footerLink}>Create one</Text>
            </TouchableOpacity>
          </View>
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
    paddingBottom: 16,
  },
  topBarCustomer: {
    backgroundColor: Colors.primary,
  },
  topBarWorker: {
    backgroundColor: Colors.primaryDark,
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
    paddingTop: 36,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 32,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 16,
  },
  customerBadge: {
    backgroundColor: Colors.accentLight,
  },
  workerBadge: {
    backgroundColor: Colors.primaryLight,
  },
  adminBadge: {
    backgroundColor: '#1A1A2E',
  },
  adminBadgeText: {
    color: '#E74C3C',
  },
  topBarAdmin: {
    backgroundColor: '#1A1A2E',
  },
  roleBadgeText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  title: {
    fontSize: 30,
    fontWeight: '800' as const,
    color: Colors.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: Colors.gray500,
  },
  form: {
    gap: 20,
  },
  inputGroup: {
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
  input: {
    flex: 1,
    fontSize: 16,
    color: Colors.gray800,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
  },
  forgotText: {
    fontSize: 14,
    color: Colors.accent,
    fontWeight: '600' as const,
  },
  loginBtn: {
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  customerLoginBtn: {
    backgroundColor: Colors.accent,
  },
  workerLoginBtn: {
    backgroundColor: Colors.primary,
  },
  adminLoginBtn: {
    backgroundColor: '#E74C3C',
  },
  adminLoginText: {
    color: Colors.white,
  },
  loginBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
  },
  customerLoginText: {
    color: Colors.primary,
  },
  workerLoginText: {
    color: Colors.white,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 32,
  },
  footerText: {
    fontSize: 15,
    color: Colors.gray500,
  },
  footerLink: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
});
