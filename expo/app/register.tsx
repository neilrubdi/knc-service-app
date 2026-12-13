import React, { useState, useMemo, useRef } from 'react';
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
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield, User, Mail, Lock, Phone, ArrowLeft, Eye, EyeOff, Check, Square, CheckSquare } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types';
import { logger } from '@/utils/logger';

interface PasswordStrength {
  score: number;
  label: string;
  color: string;
}

function getPasswordStrength(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) return { score, label: 'Weak', color: Colors.danger };
  if (score <= 3) return { score, label: 'Fair', color: '#F59E0B' };
  if (score <= 4) return { score, label: 'Good', color: '#3B82F6' };
  return { score, label: 'Strong', color: Colors.success };
}

export default function RegisterScreen() {
  const router = useRouter();
  const { role } = useLocalSearchParams<{ role: string }>();
  const { register } = useAuth();

  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [specialty, setSpecialty] = useState<string>('');
  const [showSpecialtyPicker, setShowSpecialtyPicker] = useState<boolean>(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  const SPECIALTIES = [
    'General Maintenance',
    'Electrician',
    'Plumber',
    'Carpenter',
    'Painter & Decorator',
    'Roofer',
    'Plasterer',
    'Tiler',
    'Bricklayer',
    'Gas Engineer',
    'Locksmith',
    'IT & Networking',
    'Multi-Trade',
  ];

  const isCustomer = role === 'customer';
  const userRole: UserRole = isCustomer ? 'customer' : 'worker';

  const passwordStrength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const strengthBarWidth = useMemo(() => {
    if (password.length === 0) return 0;
    return Math.min((passwordStrength.score / 6) * 100, 100);
  }, [password, passwordStrength.score]);

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password.trim()) {
      shake();
      Alert.alert('Missing fields', 'Please fill in all required fields.');
      return;
    }
    if (password.length < 8) {
      shake();
      Alert.alert('Weak Password', 'Password must be at least 8 characters long.');
      return;
    }
    if (passwordStrength.score < 3) {
      shake();
      Alert.alert('Weak Password', 'Please use a stronger password with uppercase, lowercase, numbers, and special characters.');
      return;
    }
    if (password !== confirmPassword) {
      shake();
      Alert.alert('Password Mismatch', 'Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      shake();
      Alert.alert('Terms Required', 'You must accept the Terms & Conditions to register.');
      return;
    }
    if (!acceptedPrivacy) {
      shake();
      Alert.alert('Privacy Policy Required', 'You must accept the Privacy Policy to register.');
      return;
    }

    setLoading(true);
    try {
      const user = await register(name.trim(), email.trim(), phone.trim(), password, userRole, !isCustomer ? specialty : undefined);
      // Registration successful
      if (user.role === 'customer') {
        router.replace('/(customer)/home' as any);
      } else {
        router.replace('/(worker)/dashboard' as any);
      }
    } catch (e: any) {
      logger.error('Register error', { error: e instanceof Error ? e.message : String(e) });
      const message = e?.message || e?.data?.message || 'Please try again.';
      Alert.alert('Registration failed', message);
    } finally {
      setLoading(false);
    }
  };

  const openTerms = () => {
    Alert.alert(
      'Terms & Conditions',
      'KNC Solutions Terms & Conditions\n\n1. Service Agreement\nBy using KNC Solutions, you agree to these terms governing the use of our tradesperson and customer platform.\n\n2. User Responsibilities\nUsers must provide accurate information and maintain account security.\n\n3. Payment Terms\nAll payments are processed securely. Cancellation fees may apply.\n\n4. Liability\nKNC Solutions acts as a platform connecting customers with tradespeople. We are not liable for work quality.\n\n5. Data Protection\nWe comply with GDPR and protect your personal data.\n\n6. Termination\nWe reserve the right to suspend accounts that violate these terms.',
      [{ text: 'Close' }]
    );
  };

  const openPrivacy = () => {
    Alert.alert(
      'Privacy Policy',
      'KNC Solutions Privacy Policy\n\n1. Data Collection\nWe collect name, email, phone, and job-related data to provide our services.\n\n2. Data Usage\nYour data is used to match customers with tradespeople, process payments, and improve services.\n\n3. Data Sharing\nWe do not sell your data. Information is shared only with relevant parties for job completion.\n\n4. GDPR Compliance\nYou have the right to access, modify, and delete your personal data.\n\n5. Data Retention\nData is retained for the duration of your account plus legal requirements.\n\n6. Security\nWe use encryption and secure storage to protect your information.\n\n7. Contact\nFor data requests, email info@kncsolutions.co.uk.',
      [{ text: 'Close' }]
    );
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.topBar, isCustomer ? styles.topBarCustomer : styles.topBarWorker]}>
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
            <View style={[styles.roleBadge, isCustomer ? styles.customerBadge : styles.workerBadge]}>
              <Text style={[styles.roleBadgeText, !isCustomer && styles.workerBadgeText]}>
                {isCustomer ? 'Customer' : 'Worker'}
              </Text>
            </View>
            <Text style={styles.title}>Create account</Text>
            <Text style={styles.subtitle}>
              Register as a {isCustomer ? 'customer' : 'tradesperson'}
            </Text>
          </View>

          <Animated.View style={[styles.form, { transform: [{ translateX: shakeAnim }] }]}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Full Name *</Text>
              <View style={styles.inputRow}>
                <User size={18} color={Colors.gray400} />
                <TextInput
                  style={styles.input}
                  placeholder="John Smith"
                  placeholderTextColor={Colors.gray300}
                  value={name}
                  onChangeText={setName}
                  testID="name-input"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email *</Text>
              <View style={styles.inputRow}>
                <Mail size={18} color={Colors.gray400} />
                <TextInput
                  style={styles.input}
                  placeholder="john@example.com"
                  placeholderTextColor={Colors.gray300}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                  testID="register-email-input"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Phone Number</Text>
              <View style={styles.inputRow}>
                <Phone size={18} color={Colors.gray400} />
                <TextInput
                  style={styles.input}
                  placeholder="+44 7XXX XXXXXX"
                  placeholderTextColor={Colors.gray300}
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                  testID="phone-input"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password *</Text>
              <View style={styles.inputRow}>
                <Lock size={18} color={Colors.gray400} />
                <TextInput
                  style={styles.input}
                  placeholder="Min 8 chars, mixed case + numbers"
                  placeholderTextColor={Colors.gray300}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  testID="register-password-input"
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  {showPassword ? (
                    <EyeOff size={18} color={Colors.gray400} />
                  ) : (
                    <Eye size={18} color={Colors.gray400} />
                  )}
                </TouchableOpacity>
              </View>
              {password.length > 0 && (
                <View style={styles.strengthContainer}>
                  <View style={styles.strengthBarBg}>
                    <View
                      style={[
                        styles.strengthBarFill,
                        {
                          width: `${strengthBarWidth}%` as any,
                          backgroundColor: passwordStrength.color,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.strengthLabel, { color: passwordStrength.color }]}>
                    {passwordStrength.label}
                  </Text>
                </View>
              )}
              {password.length > 0 && (
                <View style={styles.requirementsList}>
                  <PasswordRequirement met={password.length >= 8} text="At least 8 characters" />
                  <PasswordRequirement met={/[A-Z]/.test(password)} text="Uppercase letter" />
                  <PasswordRequirement met={/[a-z]/.test(password)} text="Lowercase letter" />
                  <PasswordRequirement met={/[0-9]/.test(password)} text="Number" />
                  <PasswordRequirement met={/[^A-Za-z0-9]/.test(password)} text="Special character" />
                </View>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Confirm Password *</Text>
              <View style={[
                styles.inputRow,
                passwordsMismatch && styles.inputRowError,
                passwordsMatch && styles.inputRowSuccess,
              ]}>
                <Lock size={18} color={Colors.gray400} />
                <TextInput
                  style={styles.input}
                  placeholder="Re-enter password"
                  placeholderTextColor={Colors.gray300}
                  secureTextEntry={!showConfirmPassword}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  testID="confirm-password-input"
                />
                <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                  {showConfirmPassword ? (
                    <EyeOff size={18} color={Colors.gray400} />
                  ) : (
                    <Eye size={18} color={Colors.gray400} />
                  )}
                </TouchableOpacity>
              </View>
              {passwordsMismatch && (
                <Text style={styles.errorHint}>Passwords do not match</Text>
              )}
              {passwordsMatch && (
                <Text style={styles.successHint}>Passwords match</Text>
              )}
            </View>

            {!isCustomer && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Specialty *</Text>
                <TouchableOpacity
                  style={[styles.inputRow, { justifyContent: 'space-between' }]}
                  onPress={() => setShowSpecialtyPicker(!showSpecialtyPicker)}
                  testID="specialty-picker"
                >
                  <Text style={[{ fontSize: 16, color: specialty ? Colors.gray800 : Colors.gray300 }]}>
                    {specialty || 'Select your specialty...'}
                  </Text>
                </TouchableOpacity>
                {showSpecialtyPicker && (
                  <View style={{ backgroundColor: Colors.white, borderRadius: 14, borderWidth: 1, borderColor: Colors.gray100, marginTop: 6, overflow: 'hidden' }}>
                    {SPECIALTIES.map((s) => (
                      <TouchableOpacity
                        key={s}
                        style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.gray50, backgroundColor: specialty === s ? (isCustomer ? Colors.accentLight : Colors.primaryLight) : 'transparent' }}
                        onPress={() => { setSpecialty(s); setShowSpecialtyPicker(false); }}
                      >
                        <Text style={{ fontSize: 14, color: specialty === s ? Colors.white : Colors.gray700, fontWeight: specialty === s ? '600' as const : '400' as const }}>{s}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}

            <View style={styles.consentSection}>
              <TouchableOpacity
                style={styles.checkboxRow}
                onPress={() => setAcceptedTerms(!acceptedTerms)}
                activeOpacity={0.7}
                testID="terms-checkbox"
              >
                {acceptedTerms ? (
                  <CheckSquare size={22} color={isCustomer ? Colors.accent : Colors.primary} />
                ) : (
                  <Square size={22} color={Colors.gray400} />
                )}
                <View style={styles.checkboxTextWrap}>
                  <Text style={styles.checkboxText}>
                    I agree to the{' '}
                  </Text>
                  <TouchableOpacity onPress={openTerms}>
                    <Text style={styles.linkText}>Terms & Conditions</Text>
                  </TouchableOpacity>
                  <Text style={styles.requiredStar}> *</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.checkboxRow}
                onPress={() => setAcceptedPrivacy(!acceptedPrivacy)}
                activeOpacity={0.7}
                testID="privacy-checkbox"
              >
                {acceptedPrivacy ? (
                  <CheckSquare size={22} color={isCustomer ? Colors.accent : Colors.primary} />
                ) : (
                  <Square size={22} color={Colors.gray400} />
                )}
                <View style={styles.checkboxTextWrap}>
                  <Text style={styles.checkboxText}>
                    I agree to the{' '}
                  </Text>
                  <TouchableOpacity onPress={openPrivacy}>
                    <Text style={styles.linkText}>Privacy Policy</Text>
                  </TouchableOpacity>
                  <Text style={styles.requiredStar}> *</Text>
                </View>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.registerBtn,
                isCustomer ? styles.customerRegisterBtn : styles.workerRegisterBtn,
                (!acceptedTerms || !acceptedPrivacy) && styles.registerBtnDisabled,
              ]}
              onPress={handleRegister}
              activeOpacity={0.85}
              disabled={loading || !acceptedTerms || !acceptedPrivacy}
              testID="register-submit-btn"
            >
              {loading ? (
                <ActivityIndicator color={isCustomer ? Colors.primary : Colors.white} />
              ) : (
                <Text style={[styles.registerBtnText, isCustomer ? styles.customerText : styles.workerText]}>
                  Create Account
                </Text>
              )}
            </TouchableOpacity>
          </Animated.View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => router.back()}>
              <Text style={styles.footerLink}>Sign in</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function PasswordRequirement({ met, text }: { met: boolean; text: string }) {
  return (
    <View style={reqStyles.row}>
      <Check size={13} color={met ? Colors.success : Colors.gray300} />
      <Text style={[reqStyles.text, met && reqStyles.textMet]}>{text}</Text>
    </View>
  );
}

const reqStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  text: {
    fontSize: 12,
    color: Colors.gray400,
  },
  textMet: {
    color: Colors.success,
  },
});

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
    paddingTop: 28,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 24,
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
  roleBadgeText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  workerBadgeText: {
    color: Colors.white,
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
    gap: 18,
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
  strengthContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  strengthBarBg: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.gray100,
    overflow: 'hidden',
  },
  strengthBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: '700' as const,
    minWidth: 44,
  },
  requirementsList: {
    gap: 4,
    paddingLeft: 4,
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
  consentSection: {
    gap: 14,
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  checkboxTextWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flex: 1,
    alignItems: 'center',
  },
  checkboxText: {
    fontSize: 14,
    color: Colors.gray700,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.accent,
    textDecorationLine: 'underline',
  },
  requiredStar: {
    fontSize: 14,
    color: Colors.danger,
    fontWeight: '700' as const,
  },
  registerBtn: {
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  registerBtnDisabled: {
    opacity: 0.5,
  },
  customerRegisterBtn: {
    backgroundColor: Colors.accent,
  },
  workerRegisterBtn: {
    backgroundColor: Colors.primary,
  },
  registerBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
  },
  customerText: {
    color: Colors.primary,
  },
  workerText: {
    color: Colors.white,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 28,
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
