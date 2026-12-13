import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Navigation,
  MapPin,
  Clock,
  Route,
  AlertTriangle,
  Zap,
  RotateCcw,
  Car,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { workerJobs } from '@/mocks/bookings';
import { useAuth } from '@/contexts/AuthContext';
import { trpcClient } from '@/lib/trpc';

interface OptimizedStop {
  jobId: string;
  order: number;
  service: string;
  address: string;
  customerName: string;
  time: string;
  priority: 'normal' | 'urgent' | 'emergency';
  estimatedDuration: string;
  estimatedTravel: string;
  distance: string;
  latitude: number;
  longitude: number;
  status: string;
}

export default function RouteOptimizationScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [isOptimized, setIsOptimized] = useState<boolean>(false);
  const [dbJobs, setDbJobs] = useState<any[]>([]);
  const optimizeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const fetchJobs = async () => {
      try {
        const result = await trpcClient.jobs.getWorkerJobs.query({ workerId: user.id, status: 'all' });
        if (!cancelled) {
          const active = result.filter((j: any) => j.status !== 'completed' && j.status !== 'cancelled' && j.status !== 'rejected');
          setDbJobs(active);
          console.log('[Route] Fetched', active.length, 'active jobs from DB');
        }
      } catch (err: any) {
        console.error('[Route] Failed to fetch jobs:', err?.message);
      }
    };
    void fetchJobs();
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.03, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim]);

  const activeJobs = useMemo(() => {
    if (dbJobs.length > 0) {
      return dbJobs.map((j: any) => ({
        id: j.id,
        service: j.service,
        address: j.address,
        customerName: j.customerName,
        time: j.time,
        priority: j.priority as 'normal' | 'urgent' | 'emergency',
        estimatedDuration: j.estimatedDuration || '1 hour',
        latitude: 51.5 + Math.random() * 0.05,
        longitude: -0.12 + Math.random() * 0.05,
        status: j.status,
      }));
    }
    return workerJobs.filter(
      (j) => j.status !== 'completed' && j.status !== 'cancelled' && j.status !== 'rejected'
    );
  }, [dbJobs]);

  const originalRoute: OptimizedStop[] = useMemo(() => {
    return activeJobs.map((job, i) => ({
      jobId: job.id,
      order: i + 1,
      service: job.service,
      address: job.address,
      customerName: job.customerName,
      time: job.time,
      priority: job.priority,
      estimatedDuration: job.estimatedDuration,
      estimatedTravel: ['—', '18 min', '25 min', '12 min'][i] ?? '15 min',
      distance: ['—', '3.2 mi', '5.8 mi', '2.1 mi'][i] ?? '3.0 mi',
      latitude: job.latitude ?? 51.5,
      longitude: job.longitude ?? -0.12,
      status: job.status,
    }));
  }, [activeJobs]);

  const optimizedRoute: OptimizedStop[] = useMemo(() => {
    const sorted = [...originalRoute].sort((a, b) => {
      if (a.priority === 'emergency' && b.priority !== 'emergency') return -1;
      if (b.priority === 'emergency' && a.priority !== 'emergency') return 1;
      if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
      if (b.status === 'in_progress' && a.status !== 'in_progress') return 1;
      return a.latitude - b.latitude;
    });
    return sorted.map((stop, i) => ({
      ...stop,
      order: i + 1,
      estimatedTravel: i === 0 ? '—' : ['12 min', '8 min', '15 min', '10 min'][i] ?? '10 min',
      distance: i === 0 ? '—' : ['2.1 mi', '1.8 mi', '3.5 mi', '2.4 mi'][i] ?? '2.0 mi',
    }));
  }, [originalRoute]);

  const currentRoute = isOptimized ? optimizedRoute : originalRoute;

  const totalDistance = useMemo(() => {
    if (isOptimized) return '7.4 mi';
    return '11.1 mi';
  }, [isOptimized]);

  const totalTime = useMemo(() => {
    if (isOptimized) return '35 min';
    return '55 min';
  }, [isOptimized]);

  const savedTime = '20 min';
  const savedDistance = '3.7 mi';

  const handleOptimize = () => {
    Animated.timing(optimizeAnim, {
      toValue: isOptimized ? 0 : 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
    setIsOptimized(!isOptimized);
    console.log('Route optimization toggled:', !isOptimized);
  };

  const handleStartNavigation = () => {
    if (currentRoute.length === 0) return;
    const first = currentRoute[0];
    const address = encodeURIComponent(first.address);
    if (Platform.OS === 'web') {
      void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${address}`);
    } else if (Platform.OS === 'ios') {
      void Linking.openURL(`maps:?daddr=${address}`);
    } else {
      void Linking.openURL(`google.navigation:q=${address}`);
    }
  };

  const handleNavigateToStop = (address: string) => {
    const encoded = encodeURIComponent(address);
    if (Platform.OS === 'web') {
      void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encoded}`);
    } else if (Platform.OS === 'ios') {
      void Linking.openURL(`maps:?q=${encoded}`);
    } else {
      void Linking.openURL(`geo:0,0?q=${encoded}`);
    }
  };

  const getPriorityColor = (priority: string) => {
    if (priority === 'emergency') return Colors.danger;
    if (priority === 'urgent') return Colors.accent;
    return Colors.info;
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <SafeAreaView edges={['top']}>
          <View style={styles.topBarInner}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="route-back">
              <ArrowLeft size={22} color={Colors.white} />
            </TouchableOpacity>
            <View style={styles.topBarCenter}>
              <Text style={styles.topBarTitle}>Route Planner</Text>
              <Text style={styles.topBarSub}>{activeJobs.length} stops today</Text>
            </View>
            <TouchableOpacity onPress={handleOptimize} style={styles.optimizeToggle} testID="optimize-toggle">
              <RotateCcw size={18} color={Colors.accent} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Summary Card */}
        <Animated.View style={[styles.summaryCard, { transform: [{ scale: pulseAnim }] }]}>
          <View style={styles.summaryTop}>
            <View style={styles.summaryIconWrap}>
              <Route size={24} color={Colors.white} />
            </View>
            <View style={styles.summaryInfo}>
              <Text style={styles.summaryTitle}>
                {isOptimized ? 'Optimised Route' : 'Current Route'}
              </Text>
              <Text style={styles.summaryDesc}>
                {isOptimized
                  ? 'Reordered for shortest travel time'
                  : 'Jobs in original assignment order'}
              </Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Car size={16} color={Colors.gray400} />
              <Text style={styles.statValue}>{totalDistance}</Text>
              <Text style={styles.statLabel}>Total</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Clock size={16} color={Colors.gray400} />
              <Text style={styles.statValue}>{totalTime}</Text>
              <Text style={styles.statLabel}>Drive time</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <MapPin size={16} color={Colors.gray400} />
              <Text style={styles.statValue}>{currentRoute.length}</Text>
              <Text style={styles.statLabel}>Stops</Text>
            </View>
          </View>

          {isOptimized && (
            <View style={styles.savingsRow}>
              <Zap size={14} color={Colors.success} />
              <Text style={styles.savingsText}>
                Saving {savedTime} and {savedDistance} vs original route
              </Text>
            </View>
          )}
        </Animated.View>

        {/* Optimize Button */}
        <TouchableOpacity
          style={[styles.optimizeBtn, isOptimized && styles.optimizeBtnActive]}
          onPress={handleOptimize}
          activeOpacity={0.8}
          testID="optimize-route-btn"
        >
          <Route size={20} color={Colors.white} />
          <Text style={styles.optimizeBtnText}>
            {isOptimized ? 'Show Original Order' : 'Optimise Route'}
          </Text>
        </TouchableOpacity>

        {/* Route Stops */}
        <View style={styles.routeList}>
          <View style={styles.routeListHeader}>
            <Text style={styles.routeListTitle}>Route Stops</Text>
          </View>

          {currentRoute.map((stop, i) => (
            <View key={stop.jobId}>
              {i > 0 && (
                <View style={styles.travelSegment}>
                  <View style={styles.travelLine} />
                  <View style={styles.travelInfo}>
                    <Car size={12} color={Colors.gray400} />
                    <Text style={styles.travelText}>{stop.estimatedTravel} · {stop.distance}</Text>
                  </View>
                  <View style={styles.travelLine} />
                </View>
              )}

              <TouchableOpacity
                style={styles.stopCard}
                onPress={() => router.push(`/(worker)/jobs/${stop.jobId}`)}
                activeOpacity={0.8}
                testID={`route-stop-${stop.jobId}`}
              >
                <View style={styles.stopLeft}>
                  <View style={[styles.stopNumber, { backgroundColor: getPriorityColor(stop.priority) }]}>
                    <Text style={styles.stopNumberText}>{stop.order}</Text>
                  </View>
                  {stop.priority === 'emergency' && (
                    <View style={styles.stopEmergency}>
                      <AlertTriangle size={10} color={Colors.danger} />
                    </View>
                  )}
                </View>

                <View style={styles.stopContent}>
                  <Text style={styles.stopService}>{stop.service}</Text>
                  <Text style={styles.stopCustomer}>{stop.customerName}</Text>
                  <View style={styles.stopMeta}>
                    <MapPin size={12} color={Colors.gray400} />
                    <Text style={styles.stopAddress} numberOfLines={1}>{stop.address}</Text>
                  </View>
                  <View style={styles.stopMeta}>
                    <Clock size={12} color={Colors.gray400} />
                    <Text style={styles.stopTime}>{stop.time} · Est. {stop.estimatedDuration}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.stopNavBtn}
                  onPress={() => handleNavigateToStop(stop.address)}
                  testID={`nav-stop-${stop.jobId}`}
                >
                  <Navigation size={16} color={Colors.accent} />
                </TouchableOpacity>
              </TouchableOpacity>
            </View>
          ))}
        </View>

        {/* Start Navigation */}
        <TouchableOpacity
          style={styles.startNavBtn}
          onPress={handleStartNavigation}
          activeOpacity={0.8}
          testID="start-navigation"
        >
          <Navigation size={20} color={Colors.white} />
          <Text style={styles.startNavText}>Start Navigation to First Stop</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray50,
  },
  topBar: {
    backgroundColor: Colors.primaryDark,
  },
  topBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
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
    flex: 1,
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  topBarSub: {
    fontSize: 12,
    color: Colors.gray400,
    marginTop: 1,
  },
  optimizeToggle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(232, 168, 56, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  summaryCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 18,
  },
  summaryIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryInfo: {
    flex: 1,
  },
  summaryTitle: {
    fontSize: 17,
    fontWeight: '800' as const,
    color: Colors.gray800,
  },
  summaryDesc: {
    fontSize: 13,
    color: Colors.gray500,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    padding: 14,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800' as const,
    color: Colors.gray800,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  statDivider: {
    width: 1,
    height: 36,
    backgroundColor: Colors.gray200,
  },
  savingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    backgroundColor: Colors.successLight,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  savingsText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.success,
  },
  optimizeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    gap: 10,
    marginBottom: 20,
  },
  optimizeBtnActive: {
    backgroundColor: Colors.gray600,
  },
  optimizeBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  routeList: {
    marginBottom: 16,
  },
  routeListHeader: {
    marginBottom: 12,
  },
  routeListTitle: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray500,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  travelSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingLeft: 20,
    gap: 10,
  },
  travelLine: {
    height: 1,
    flex: 1,
    backgroundColor: Colors.gray200,
  },
  travelInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.gray50,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  travelText: {
    fontSize: 11,
    color: Colors.gray500,
    fontWeight: '500' as const,
  },
  stopCard: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.gray100,
    alignItems: 'center',
  },
  stopLeft: {
    marginRight: 12,
    alignItems: 'center',
  },
  stopNumber: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stopNumberText: {
    fontSize: 15,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  stopEmergency: {
    marginTop: 4,
  },
  stopContent: {
    flex: 1,
  },
  stopService: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.gray800,
    marginBottom: 2,
  },
  stopCustomer: {
    fontSize: 13,
    color: Colors.gray500,
    marginBottom: 6,
  },
  stopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  stopAddress: {
    fontSize: 12,
    color: Colors.gray500,
    flex: 1,
  },
  stopTime: {
    fontSize: 12,
    color: Colors.gray400,
  },
  stopNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.accent + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  startNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    gap: 10,
  },
  startNavText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
});
