import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  StatusBar,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield, Phone, ArrowRight } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';

const { width } = Dimensions.get('window');

export default function WelcomeScreen() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const btnFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isLoading && user) {
      if (user.role === 'customer') {
        router.replace('/(customer)/home' as any);
      } else if (user.role === 'admin') {
        router.replace('/(admin)/dashboard' as any);
      } else {
        router.replace('/(worker)/dashboard' as any);
      }
      return;
    }

    Animated.sequence([
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(btnFade, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isLoading, user]);

  if (isLoading) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <StatusBar barStyle="light-content" />
        <Text style={styles.loadingText}>KNC</Text>
      </View>
    );
  }

  if (user) return null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.topSection}>
        <View style={styles.patternOverlay}>
          {Array.from({ length: 6 }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.patternLine,
                {
                  top: 30 + i * 50,
                  left: -20 + i * 15,
                  width: width * 0.6,
                  opacity: 0.04 + i * 0.01,
                },
              ]}
            />
          ))}
        </View>

        <SafeAreaView edges={['top']}>
          <Animated.View
            style={[
              styles.heroContent,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <View style={styles.logoRow}>
              <View style={styles.logoBadge}>
                <Shield size={28} color={Colors.accent} />
              </View>
              <Text style={styles.logoText}>KNC</Text>
            </View>
            <Text style={styles.heroTitle}>One Call.{'\n'}Every Solution.</Text>
            <Text style={styles.heroSubtitle}>
              Maintenance, repairs & fit-out services — available around the clock.
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>24/7</Text>
                <Text style={styles.statLabel}>Response</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>100+</Text>
                <Text style={styles.statLabel}>Services</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>Free</Text>
                <Text style={styles.statLabel}>Quotes</Text>
              </View>
            </View>
          </Animated.View>
        </SafeAreaView>
      </View>

      <SafeAreaView edges={['bottom']} style={styles.bottomSection}>
        <Animated.View style={[styles.buttonsContainer, { opacity: btnFade }]}>
          <Text style={styles.selectRoleText}>How would you like to continue?</Text>

          <TouchableOpacity
            style={styles.customerBtn}
            activeOpacity={0.85}
            onPress={() => router.push({ pathname: '/login', params: { role: 'customer' } } as any)}
            testID="customer-login-btn"
          >
            <View style={styles.btnContent}>
              <View>
                <Text style={styles.customerBtnTitle}>I need services</Text>
                <Text style={styles.customerBtnSub}>Customer portal</Text>
              </View>
              <ArrowRight size={22} color={Colors.primary} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.workerBtn}
            activeOpacity={0.85}
            onPress={() => router.push({ pathname: '/login', params: { role: 'worker' } } as any)}
            testID="worker-login-btn"
          >
            <View style={styles.btnContent}>
              <View>
                <Text style={styles.workerBtnTitle}>I&apos;m a tradesperson</Text>
                <Text style={styles.workerBtnSub}>Worker portal</Text>
              </View>
              <ArrowRight size={22} color={Colors.accent} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.adminBtn}
            activeOpacity={0.85}
            onPress={() => router.push({ pathname: '/login', params: { role: 'admin' } } as any)}
            testID="admin-login-btn"
          >
            <View style={styles.btnContent}>
              <View>
                <Text style={styles.adminBtnTitle}>Administration</Text>
                <Text style={styles.adminBtnSub}>Admin portal</Text>
              </View>
              <ArrowRight size={22} color={Colors.gray400} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.emergencyBtn}
            activeOpacity={0.85}
            testID="emergency-call-btn"
          >
            <Phone size={18} color={Colors.white} />
            <Text style={styles.emergencyText}>24/7 Emergency: +44 7510 601301</Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primary,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 36,
    fontWeight: '800' as const,
    color: Colors.accent,
    letterSpacing: 4,
  },
  topSection: {
    flex: 1,
    backgroundColor: Colors.primary,
    position: 'relative',
    overflow: 'hidden',
  },
  patternOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  patternLine: {
    position: 'absolute',
    height: 1,
    backgroundColor: Colors.white,
    transform: [{ rotate: '-15deg' }],
  },
  heroContent: {
    paddingHorizontal: 28,
    paddingTop: 40,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 32,
  },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(232, 168, 56, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    fontSize: 28,
    fontWeight: '800' as const,
    color: Colors.white,
    letterSpacing: 3,
  },
  heroTitle: {
    fontSize: 38,
    fontWeight: '800' as const,
    color: Colors.white,
    lineHeight: 46,
    marginBottom: 14,
  },
  heroSubtitle: {
    fontSize: 16,
    color: Colors.gray300,
    lineHeight: 24,
    marginBottom: 36,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 8,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.gray400,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  bottomSection: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  buttonsContainer: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 12,
  },
  selectRoleText: {
    fontSize: 15,
    color: Colors.gray500,
    marginBottom: 18,
    textAlign: 'center',
  },
  customerBtn: {
    backgroundColor: Colors.accent,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
  },
  btnContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customerBtnTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  customerBtnSub: {
    fontSize: 13,
    color: Colors.primaryLight,
    marginTop: 2,
  },
  workerBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
  },
  workerBtnTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  workerBtnSub: {
    fontSize: 13,
    color: Colors.gray400,
    marginTop: 2,
  },
  adminBtn: {
    backgroundColor: Colors.gray800,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  adminBtnTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  adminBtnSub: {
    fontSize: 13,
    color: Colors.gray400,
    marginTop: 2,
  },
  emergencyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.danger,
    borderRadius: 12,
    paddingVertical: 14,
    gap: 8,
  },
  emergencyText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.white,
  },
});
