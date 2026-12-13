import React, { useState, useMemo, useEffect, useCallback, useRef, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Clock,
  MapPin,
  ChevronRight,
  AlertTriangle,

  Route,
  RefreshCw,
  Briefcase,
  Zap,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpcClient } from '@/lib/trpc';
import { useJobSync } from '@/contexts/JobSyncContext';

type FilterType = 'all' | 'emergency' | 'active' | 'upcoming' | 'completed';

interface DBJob {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  service: string;
  description: string;
  status: string;
  date: string;
  time: string;
  address: string;
  workerId: string;
  workerName: string;
  priority: string;
  estimatedDuration: string;
  quotedPrice: string;
  propertyType: string;
  propertyName: string;
  accessNotes: string;
  workInstructions: string[];
  notes: string;
  evidence: unknown[];
  completionNotes: string;
  assignedAt: string | null;
  acceptanceDeadline: string | null;
  createdAt: string;
  updatedAt: string;
}

export default function WorkerJobsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { createdJobs } = useJobSync();
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [dbJobs, setDbJobs] = useState<DBJob[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<string>('');
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchJobs = useCallback(async (silent = false) => {
    if (!user?.id) {
      console.log('[WorkerJobs] No user ID, skipping fetch');
      return;
    }

    if (!silent) setIsLoading(true);
    setError(null);

    try {
      console.log('[WorkerJobs] Fetching jobs for worker:', user.id);
      const result = await trpcClient.jobs.getWorkerJobs.query({ workerId: user.id });
      console.log('[WorkerJobs] Fetched', result.length, 'jobs from DB');
      setDbJobs(result as DBJob[]);
      const now = new Date();
      setLastFetched(
        `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`
      );

      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.6, duration: 150, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
      ]).start();
    } catch (err: any) {
      if (silent) {
        console.log('[WorkerJobs] Background fetch failed (will retry):', err?.message);
      } else {
        console.warn('[WorkerJobs] Failed to fetch jobs:', err?.message);
        setError('Could not load jobs. Pull to refresh.');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user?.id, pulseAnim]);

  useEffect(() => {
    const checkDeadlines = async () => {
      try {
        console.log('[WorkerJobs] Triggering deadline check...');
        const result = await trpcClient.jobs.checkDeadlinesAndReminders.mutate({ triggerUserId: user?.id });
        console.log('[WorkerJobs] Deadline check result:', result);
        if (result.reassigned > 0 || result.reminded > 0) {
          void fetchJobs(true);
        }
      } catch (err: any) {
        console.log('[WorkerJobs] Deadline check skipped (will retry):', err?.message);
      }
    };
    const deadlineInterval = setInterval(() => { void checkDeadlines(); }, 60000);
    void checkDeadlines();
    return () => clearInterval(deadlineInterval);
  }, [user?.id, fetchJobs]);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    pollIntervalRef.current = setInterval(() => {
      console.log('[WorkerJobs] Polling for new jobs...');
      void fetchJobs(true);
    }, 60000);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [fetchJobs]);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    void fetchJobs();
  }, [fetchJobs]);

  const localJobs = useMemo(() => {
    return createdJobs
      .filter((j) => j.workerId === user?.id)
      .map((j) => ({
        id: j.id,
        customerId: j.customerId,
        customerName: j.customerName,
        customerPhone: j.customerPhone,
        customerEmail: j.customerContact?.email ?? '',
        service: j.service,
        description: j.description,
        status: j.status,
        date: j.date,
        time: j.time,
        address: j.address,
        workerId: j.workerId ?? '',
        workerName: j.workerName ?? '',
        priority: j.priority,
        estimatedDuration: j.estimatedDuration,
        quotedPrice: '',
        propertyType: j.propertyDetails?.type ?? 'residential',
        propertyName: j.propertyDetails?.name ?? '',
        accessNotes: j.accessNotes ?? '',
        workInstructions: j.workInstructions ?? [],
        notes: j.notes ?? '',
        evidence: j.evidence ?? [],
        completionNotes: j.completionNotes ?? '',
        assignedAt: null,
        acceptanceDeadline: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as DBJob));
  }, [createdJobs, user?.id]);

  const allJobs = useMemo(() => {
    const dbIds = new Set(dbJobs.map((j) => j.id));
    const unique = localJobs.filter((j) => !dbIds.has(j.id));
    return [...dbJobs, ...unique];
  }, [dbJobs, localJobs]);

  const filters: { key: FilterType; label: string; icon?: React.ReactNode }[] = [
    { key: 'all', label: 'All' },
    { key: 'emergency', label: 'Emergency', icon: <Zap size={12} color={activeFilter === 'emergency' ? '#FFF' : Colors.gray500} /> },
    { key: 'active', label: 'Active' },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'completed', label: 'Done' },
  ];

  const filteredJobs = allJobs.filter((job) => {
    switch (activeFilter) {
      case 'emergency': return job.priority === 'emergency';
      case 'active': return job.status === 'in_progress';
      case 'upcoming': return job.status === 'confirmed' || job.status === 'pending';
      case 'completed': return job.status === 'completed';
      default: return true;
    }
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'in_progress': return Colors.info;
      case 'confirmed': return Colors.success;
      case 'pending': return '#F59E0B';
      case 'waiting_parts': return '#F59E0B';
      case 'completed': return Colors.success;
      default: return Colors.gray400;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'in_progress': return 'In Progress';
      case 'confirmed': return 'Confirmed';
      case 'pending': return 'Pending';
      case 'waiting_parts': return 'Waiting Parts';
      case 'completed': return 'Completed';
      default: return status;
    }
  };

  const activeJobCount = allJobs.filter(
    (j) => j.status !== 'completed' && j.status !== 'cancelled'
  ).length;

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerContent}>
            <View style={styles.headerTop}>
              <View>
                <Text style={styles.headerTitle}>My Jobs</Text>
                <View style={styles.headerSubRow}>
                  <Text style={styles.headerSub}>{allJobs.length} assigned</Text>
                  {activeJobCount > 0 && (
                    <View style={styles.activeBadge}>
                      <Text style={styles.activeBadgeText}>{activeJobCount} active</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.headerActions}>
                <TouchableOpacity
                  style={styles.refreshBtn}
                  onPress={() => fetchJobs()}
                  activeOpacity={0.7}
                  testID="refresh-btn"
                >
                  <Animated.View style={{ opacity: pulseAnim }}>
                    <RefreshCw size={16} color={Colors.accent} />
                  </Animated.View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.routeBtn}
                  onPress={() => router.push('/(worker)/jobs/route')}
                  activeOpacity={0.8}
                  testID="route-planner-btn"
                >
                  <Route size={18} color={Colors.accent} />
                  <Text style={styles.routeBtnText}>Route</Text>
                </TouchableOpacity>
              </View>
            </View>
            {lastFetched ? (
              <View style={styles.liveIndicator}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>Live · Updated {lastFetched}</Text>
              </View>
            ) : null}
          </View>
        </SafeAreaView>
      </View>

      <View style={styles.filterRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {filters.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[
                styles.filterChip,
                activeFilter === f.key && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter(f.key)}
            >
              {f.icon}
              <Text
                style={[
                  styles.filterLabel,
                  activeFilter === f.key && styles.filterLabelActive,
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {isLoading && dbJobs.length === 0 ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading your jobs...</Text>
        </View>
      ) : error && dbJobs.length === 0 ? (
        <View style={styles.errorState}>
          <AlertTriangle size={40} color="#F59E0B" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => fetchJobs()}>
            <Text style={styles.retryBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={Colors.primary}
            />
          }
        >
          {filteredJobs.length === 0 ? (
            <View style={styles.emptyState}>
              <Briefcase size={40} color={Colors.gray300} />
              <Text style={styles.emptyText}>
                {activeFilter === 'all' ? 'No jobs assigned yet' : 'No jobs match this filter'}
              </Text>
              <Text style={styles.emptySubText}>
                {activeFilter === 'all'
                  ? 'New jobs will appear here automatically when assigned by admin'
                  : 'Try a different filter'}
              </Text>
            </View>
          ) : (
            filteredJobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                onPress={() => router.push(`/(worker)/jobs/${job.id}`)}
                getStatusColor={getStatusColor}
                getStatusLabel={getStatusLabel}
              />
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

function DeadlineCountdown({ deadline }: { deadline: string }) {
  const [timeLeft, setTimeLeft] = useState<number>(0);

  useEffect(() => {
    const deadlineMs = new Date(deadline).getTime();
    const tick = () => {
      const remaining = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      setTimeLeft(remaining);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [deadline]);

  if (timeLeft <= 0) {
    return (
      <View style={styles.deadlineExpiredChip}>
        <AlertTriangle size={10} color={Colors.gray500} />
        <Text style={styles.deadlineExpiredText}>Expired</Text>
      </View>
    );
  }

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const isUrgent = timeLeft < 600;

  return (
    <View style={[styles.deadlineChip, isUrgent && styles.deadlineChipUrgent]}>
      <Clock size={10} color={isUrgent ? '#DC2626' : '#F59E0B'} />
      <Text style={[styles.deadlineChipText, isUrgent && styles.deadlineChipTextUrgent]}>
        {mins}:{secs.toString().padStart(2, '0')} to accept
      </Text>
    </View>
  );
}

const JobCard = memo(function JobCard({
  job,
  onPress,
  getStatusColor,
  getStatusLabel,
}: {
  job: DBJob;
  onPress: () => void;
  getStatusColor: (s: string) => string;
  getStatusLabel: (s: string) => string;
}) {
  const hasPendingDeadline = job.status === 'pending' && !!job.acceptanceDeadline;

  return (
    <TouchableOpacity
      style={[styles.jobCard, hasPendingDeadline && styles.jobCardPending]}
      activeOpacity={0.8}
      onPress={onPress}
      testID={`job-card-${job.id}`}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          {job.priority === 'emergency' ? (
            <View style={styles.emergencyTag}>
              <AlertTriangle size={12} color={Colors.white} />
              <Text style={styles.emergencyTagText}>EMERGENCY</Text>
            </View>
          ) : (
            <View style={[styles.statusTag, { backgroundColor: getStatusColor(job.status) + '18' }]}>
              <View style={[styles.statusDot, { backgroundColor: getStatusColor(job.status) }]} />
              <Text style={[styles.statusTagText, { color: getStatusColor(job.status) }]}>
                {getStatusLabel(job.status)}
              </Text>
            </View>
          )}
          {job.priority === 'urgent' && (
            <View style={styles.urgentTag}>
              <Text style={styles.urgentTagText}>URGENT</Text>
            </View>
          )}
        </View>
        <ChevronRight size={18} color={Colors.gray300} />
      </View>

      {hasPendingDeadline && (
        <DeadlineCountdown deadline={job.acceptanceDeadline!} />
      )}

      <Text style={styles.jobService}>{job.service}</Text>
      <Text style={styles.jobDesc} numberOfLines={2}>{job.description}</Text>

      <View style={styles.jobMeta}>
        <View style={styles.metaRow}>
          <Clock size={14} color={Colors.gray400} />
          <Text style={styles.metaText}>{job.date} · {job.time}</Text>
        </View>
        <View style={styles.metaRow}>
          <MapPin size={14} color={Colors.gray400} />
          <Text style={styles.metaText} numberOfLines={1}>{job.address}</Text>
        </View>
      </View>

      <View style={styles.jobFooter}>
        <View style={styles.customerChip}>
          <View style={styles.miniAvatar}>
            <Text style={styles.miniAvatarText}>{String(job.customerName ?? '?').charAt(0).toUpperCase() || '?'}</Text>
          </View>
          <Text style={styles.customerChipName}>{job.customerName ?? 'Customer'}</Text>
        </View>
        {job.estimatedDuration ? (
          <Text style={styles.durationText}>Est. {job.estimatedDuration}</Text>
        ) : null}
      </View>

      {job.workInstructions && job.workInstructions.length > 0 && (
        <View style={styles.instructionPreview}>
          <Text style={styles.instructionPreviewText}>
            {job.workInstructions.length} work instructions
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray50,
  },
  headerBg: {
    backgroundColor: Colors.primaryDark,
    paddingBottom: 16,
    paddingHorizontal: 22,
  },
  headerContent: {
    paddingTop: 12,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  headerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  headerSub: {
    fontSize: 14,
    color: Colors.gray400,
  },
  activeBadge: {
    backgroundColor: 'rgba(52, 199, 89, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: '#34C759',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(232, 168, 56, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(232, 168, 56, 0.2)',
  },
  routeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(232, 168, 56, 0.15)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(232, 168, 56, 0.25)',
  },
  routeBtnText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#34C759',
  },
  liveText: {
    fontSize: 11,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  filterRow: {
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  filterScroll: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.gray50,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  filterLabelActive: {
    color: Colors.white,
  },
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  loadingText: {
    fontSize: 15,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  errorState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 40,
  },
  errorText: {
    fontSize: 15,
    color: Colors.gray500,
    fontWeight: '500' as const,
    textAlign: 'center' as const,
  },
  retryBtn: {
    marginTop: 8,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  retryBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 30,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 60,
    gap: 8,
  },
  emptyText: {
    fontSize: 16,
    color: Colors.gray500,
    fontWeight: '600' as const,
    marginTop: 4,
  },
  emptySubText: {
    fontSize: 13,
    color: Colors.gray400,
    textAlign: 'center' as const,
    paddingHorizontal: 30,
  },
  jobCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    gap: 8,
  },
  emergencyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.danger,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  emergencyTagText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  urgentTag: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  urgentTagText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: '#F59E0B',
  },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusTagText: {
    fontSize: 12,
    fontWeight: '600' as const,
  },
  jobService: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  jobDesc: {
    fontSize: 14,
    color: Colors.gray500,
    marginBottom: 12,
  },
  jobMeta: {
    gap: 6,
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
    color: Colors.gray500,
    flex: 1,
  },
  jobFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  customerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniAvatar: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniAvatarText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  customerChipName: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray700,
  },
  durationText: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  instructionPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.gray50,
  },
  instructionPreviewText: {
    fontSize: 11,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  jobCardPending: {
    borderColor: '#FECACA',
    borderWidth: 1.5,
    backgroundColor: '#FFFBFB',
  },
  deadlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 8,
  },
  deadlineChipUrgent: {
    backgroundColor: '#FEE2E2',
  },
  deadlineChipText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: '#D97706',
    fontVariant: ['tabular-nums'],
  },
  deadlineChipTextUrgent: {
    color: '#DC2626',
  },
  deadlineExpiredChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: Colors.gray100,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 8,
  },
  deadlineExpiredText: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: Colors.gray500,
  },
});
