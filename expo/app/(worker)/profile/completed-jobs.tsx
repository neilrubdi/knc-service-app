import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  Calendar,
  Briefcase,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpc } from '@/lib/trpc';

export default function CompletedJobsScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const jobsQuery = trpc.jobs.getWorkerJobs.useQuery(
    { workerId: user?.id ?? '', status: 'completed' },
    { enabled: !!user?.id }
  );

  const completedJobs = jobsQuery.data ?? [];

  const renderJob = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.jobCard}
      activeOpacity={0.8}
      onPress={() => router.push(`/(worker)/jobs/${item.id}`)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.completedBadge}>
          <CheckCircle2 size={14} color={Colors.success} />
          <Text style={styles.completedBadgeText}>Completed</Text>
        </View>
        <Text style={styles.jobDate}>{item.date}</Text>
      </View>

      <Text style={styles.jobService}>{item.service}</Text>
      <Text style={styles.jobDesc} numberOfLines={2}>{item.description}</Text>

      <View style={styles.jobMeta}>
        <View style={styles.metaRow}>
          <Calendar size={13} color={Colors.gray400} />
          <Text style={styles.metaText}>{item.date} · {item.time}</Text>
        </View>
        <View style={styles.metaRow}>
          <MapPin size={13} color={Colors.gray400} />
          <Text style={styles.metaText} numberOfLines={1}>{item.address}</Text>
        </View>
      </View>

      <View style={styles.jobFooter}>
        <View style={styles.customerChip}>
          <View style={styles.miniAvatar}>
            <Text style={styles.miniAvatarText}>{String(item.customerName ?? '?').charAt(0).toUpperCase() || '?'}</Text>
          </View>
          <Text style={styles.customerName}>{item.customerName}</Text>
        </View>
        {item.estimatedDuration ? (
          <View style={styles.durationChip}>
            <Clock size={12} color={Colors.gray400} />
            <Text style={styles.durationText}>{item.estimatedDuration}</Text>
          </View>
        ) : null}
      </View>

      {item.completionNotes ? (
        <View style={styles.notesBox}>
          <Text style={styles.notesLabel}>Completion Notes:</Text>
          <Text style={styles.notesText} numberOfLines={2}>{item.completionNotes}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <ArrowLeft size={22} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Completed Jobs</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{completedJobs.length}</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>

      {jobsQuery.isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={completedJobs}
          keyExtractor={(item) => item.id}
          renderItem={renderJob}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={jobsQuery.isRefetching}
              onRefresh={() => jobsQuery.refetch()}
              tintColor={Colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Briefcase size={48} color={Colors.gray300} />
              <Text style={styles.emptyTitle}>No completed jobs yet</Text>
              <Text style={styles.emptySubtitle}>
                Jobs you complete will appear here as your work history
              </Text>
            </View>
          }
        />
      )}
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
    paddingBottom: 16,
  },
  headerContent: {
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
  headerTitle: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  countBadge: {
    backgroundColor: Colors.accent + '30',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
  },
  countText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 30,
  },
  jobCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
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
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.successLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  completedBadgeText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.success,
  },
  jobDate: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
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
    lineHeight: 20,
  },
  jobMeta: {
    gap: 5,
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
    paddingTop: 12,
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
  customerName: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray700,
  },
  durationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  durationText: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  notesBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: Colors.gray50,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: Colors.success,
  },
  notesLabel: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: Colors.gray500,
    marginBottom: 3,
  },
  notesText: {
    fontSize: 13,
    color: Colors.gray600,
    lineHeight: 18,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 80,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.gray600,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.gray400,
    textAlign: 'center' as const,
    paddingHorizontal: 40,
  },
});
