import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Shield,
  Clock,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Briefcase,
  Phone,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpc } from '@/lib/trpc';
import { trpcClient } from '@/lib/trpc';

export default function WorkerDashboardScreen() {
  const { user } = useAuth();
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const firstName = user?.name?.split(' ')[0] ?? 'Worker';

  const availabilityQuery = trpc.auth.getAvailability.useQuery(
    { userId: user?.id ?? '' },
    { enabled: !!user?.id }
  );

  const availabilityMutation = trpc.auth.setAvailability.useMutation({
    onSuccess: (data: { id: string; availableForJobs: boolean }) => {
      console.log('Availability updated:', data.availableForJobs);
      setIsAvailable(data.availableForJobs);
    },
    onError: (err: { message: string }) => {
      console.log('Failed to update availability:', err.message);
      setIsAvailable(!isAvailable);
    },
  });

  useEffect(() => {
    if (availabilityQuery.data) {
      setIsAvailable(availabilityQuery.data.availableForJobs);
    }
  }, [availabilityQuery.data]);

  const handleToggleAvailability = (value: boolean) => {
    setIsAvailable(value);
    if (user?.id) {
      availabilityMutation.mutate({ userId: user.id, available: value });
    }
  };

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  useEffect(() => {
    if (isAvailable) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 1000, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [isAvailable, pulseAnim]);

  const [dbJobs, setDbJobs] = useState<any[]>([]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const fetchJobs = async () => {
      try {
        const result = await trpcClient.jobs.getWorkerJobs.query({ workerId: user.id });
        if (!cancelled) {
          setDbJobs(result);
          console.log('[WorkerDash] Fetched', result.length, 'jobs');
        }
      } catch (err: any) {
        console.log('[WorkerDash] Background fetch failed (will retry):', err?.message);
      }
    };
    void fetchJobs();
    const interval = setInterval(() => { void fetchJobs(); }, 60000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [user?.id]);

  const emergencyJobs = dbJobs.filter((j: any) => j.priority === 'emergency');
  const activeJobs = dbJobs.filter((j: any) => j.status === 'in_progress');
  const upcomingJobs = dbJobs.filter((j: any) => j.status === 'confirmed' || j.status === 'pending');

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'emergency': return Colors.danger;
      case 'urgent': return Colors.accent;
      default: return Colors.info;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'in_progress': return <Clock size={14} color={Colors.info} />;
      case 'confirmed': return <CheckCircle2 size={14} color={Colors.success} />;
      case 'pending': return <AlertTriangle size={14} color={Colors.accent} />;
      default: return <Clock size={14} color={Colors.gray400} />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'in_progress': return 'In Progress';
      case 'confirmed': return 'Confirmed';
      case 'pending': return 'Pending';
      default: return status;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.greeting}>Hello, {firstName}</Text>
              <Text style={styles.subGreeting}>Your dashboard</Text>
            </View>
            <View style={styles.logoBadge}>
              <Shield size={22} color={Colors.accent} />
            </View>
          </View>

          <View style={styles.availabilityRow}>
            <Animated.View style={[
              styles.availDot,
              {
                backgroundColor: isAvailable ? Colors.success : Colors.gray500,
                transform: isAvailable ? [{ scale: pulseAnim }] : [],
              }
            ]} />
            <Text style={styles.availText}>
              {isAvailable ? 'Available for jobs' : 'Unavailable'}
            </Text>
            <Switch
              value={isAvailable}
              onValueChange={handleToggleAvailability}
              trackColor={{ false: Colors.gray600, true: Colors.success + '60' }}
              thumbColor={isAvailable ? Colors.success : Colors.gray400}
            />
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={{ opacity: fadeAnim }}>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statNum}>{activeJobs.length}</Text>
              <Text style={styles.statLabel}>Active</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNum}>{upcomingJobs.length}</Text>
              <Text style={styles.statLabel}>Upcoming</Text>
            </View>
            <View style={[styles.statCard, emergencyJobs.length > 0 && styles.emergencyStatCard]}>
              <Text style={[styles.statNum, emergencyJobs.length > 0 && styles.emergencyStatNum]}>
                {emergencyJobs.length}
              </Text>
              <Text style={[styles.statLabel, emergencyJobs.length > 0 && styles.emergencyStatLabel]}>
                Emergency
              </Text>
            </View>
          </View>

          {emergencyJobs.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <AlertTriangle size={18} color={Colors.danger} />
                <Text style={styles.emergencySectionTitle}>Emergency Jobs</Text>
              </View>
              {emergencyJobs.map((job) => (
                <TouchableOpacity key={job.id} style={styles.emergencyCard} activeOpacity={0.85}>
                  <View style={styles.cardTop}>
                    <View style={styles.emergencyBadge}>
                      <AlertTriangle size={12} color={Colors.white} />
                      <Text style={styles.emergencyBadgeText}>EMERGENCY</Text>
                    </View>
                    {getStatusIcon(job.status)}
                    <Text style={styles.statusSmall}>{getStatusLabel(job.status)}</Text>
                  </View>
                  <Text style={styles.cardService}>{job.service}</Text>
                  <Text style={styles.cardDesc} numberOfLines={2}>{job.description}</Text>
                  <View style={styles.cardMeta}>
                    <View style={styles.metaItem}>
                      <Clock size={14} color={Colors.gray400} />
                      <Text style={styles.metaText}>{job.time} · Est. {job.estimatedDuration}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <MapPin size={14} color={Colors.gray400} />
                      <Text style={styles.metaText} numberOfLines={1}>{job.address}</Text>
                    </View>
                  </View>
                  <View style={styles.customerRow}>
                    <View style={styles.customerAvatar}>
                      <Text style={styles.customerAvatarText}>{String(job.customerName ?? 'C').charAt(0).toUpperCase() || 'C'}</Text>
                    </View>
                    <View style={styles.customerInfo}>
                      <Text style={styles.customerName}>{job.customerName ?? 'Customer'}</Text>
                      <Text style={styles.customerPhone}>{job.customerPhone ?? ''}</Text>
                    </View>
                    <TouchableOpacity style={styles.callBtn}>
                      <Phone size={16} color={Colors.white} />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Briefcase size={18} color={Colors.primary} />
              <Text style={styles.sectionTitle}>Your Jobs</Text>
            </View>
            {dbJobs.filter((j: any) => j.priority !== 'emergency').map((job: any) => (
              <TouchableOpacity key={job.id} style={styles.jobCard} activeOpacity={0.8}>
                <View style={styles.cardTop}>
                  <View style={[styles.priorityLine, { backgroundColor: getPriorityColor(job.priority) }]} />
                  {getStatusIcon(job.status)}
                  <Text style={styles.statusSmall}>{getStatusLabel(job.status)}</Text>
                </View>
                <Text style={styles.cardService}>{job.service}</Text>
                <Text style={styles.cardDesc} numberOfLines={2}>{job.description}</Text>
                <View style={styles.cardMeta}>
                  <View style={styles.metaItem}>
                    <Clock size={14} color={Colors.gray400} />
                    <Text style={styles.metaText}>{job.date} · {job.time}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <MapPin size={14} color={Colors.gray400} />
                    <Text style={styles.metaText} numberOfLines={1}>{job.address}</Text>
                  </View>
                </View>
                {!!job.notes && (
                  <View style={styles.notesRow}>
                    <Text style={styles.notesLabel}>Note:</Text>
                    <Text style={styles.notesText}>{job.notes}</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray50,
  },
  headerBg: {
    backgroundColor: Colors.primaryDark,
    paddingBottom: 20,
    paddingHorizontal: 22,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    marginBottom: 16,
  },
  greeting: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  subGreeting: {
    fontSize: 14,
    color: Colors.gray400,
    marginTop: 4,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(232,168,56,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  availabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 10,
  },
  availDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  availText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 30,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  emergencyStatCard: {
    backgroundColor: Colors.dangerLight,
    borderColor: Colors.danger + '30',
  },
  statNum: {
    fontSize: 26,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  emergencyStatNum: {
    color: Colors.danger,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.gray500,
    marginTop: 4,
    fontWeight: '600' as const,
  },
  emergencyStatLabel: {
    color: Colors.danger,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  emergencySectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.danger,
  },
  emergencyCard: {
    backgroundColor: '#FFF8F8',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: Colors.danger + '30',
  },
  jobCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  priorityLine: {
    width: 3,
    height: 16,
    borderRadius: 2,
  },
  emergencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.danger,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  emergencyBadgeText: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  statusSmall: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.gray500,
  },
  cardService: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 14,
    color: Colors.gray500,
    marginBottom: 12,
  },
  cardMeta: {
    gap: 6,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
    color: Colors.gray500,
    flex: 1,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.danger + '15',
    gap: 10,
  },
  customerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customerAvatarText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.gray800,
  },
  customerPhone: {
    fontSize: 12,
    color: Colors.gray400,
    marginTop: 1,
  },
  callBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notesRow: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
    gap: 6,
  },
  notesLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray500,
  },
  notesText: {
    fontSize: 13,
    color: Colors.gray500,
    flex: 1,
  },
});
