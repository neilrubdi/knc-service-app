import React, { useState } from 'react';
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
import {
  ScrollText,
  Filter,
  User,
  Briefcase,
  FileText,
  AlertTriangle,
  CreditCard,
  Clock,
} from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { trpc } from '@/lib/trpc';

const DARK = '#0F0F1A';
const SURFACE = '#1A1A2E';
const SURFACE_2 = '#242440';
const RED = '#E74C3C';
const RED_DIM = 'rgba(231, 76, 60, 0.15)';
const TEAL = '#1ABC9C';
const TEAL_DIM = 'rgba(26, 188, 156, 0.15)';
const AMBER = '#F39C12';
const AMBER_DIM = 'rgba(243, 156, 18, 0.15)';
const BLUE = '#3498DB';
const BLUE_DIM = 'rgba(52, 152, 219, 0.15)';
const TEXT = '#F1F1F1';
const TEXT_DIM = '#8B8BA3';

type TargetFilter = 'all' | 'user' | 'job' | 'dispute' | 'quote' | 'invoice' | 'payment';

const targetIcons: Record<string, { icon: any; color: string; bg: string }> = {
  user: { icon: User, color: BLUE, bg: BLUE_DIM },
  job: { icon: Briefcase, color: TEAL, bg: TEAL_DIM },
  dispute: { icon: AlertTriangle, color: AMBER, bg: AMBER_DIM },
  quote: { icon: FileText, color: TEAL, bg: TEAL_DIM },
  invoice: { icon: FileText, color: BLUE, bg: BLUE_DIM },
  payment: { icon: CreditCard, color: RED, bg: RED_DIM },
};

export default function AdminAuditPage() {
  const { user } = useAuth();
  const [targetFilter, setTargetFilter] = useState<TargetFilter>('all');

  const logsQuery = trpc.admin.getAuditLogs.useQuery(
    {
      adminUserId: user?.id ?? '',
      targetType: targetFilter === 'all' ? undefined : targetFilter,
      limit: 50,
    },
    { enabled: !!user?.id }
  );

  const filters: { key: TargetFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'user', label: 'Users' },
    { key: 'dispute', label: 'Disputes' },
    { key: 'job', label: 'Jobs' },
  ];

  const formatAction = (action: string | null | undefined): string => {
    if (!action) return 'Unknown';
    return action
      .split('_')
      .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
      .join(' ');
  };

  const renderLog = ({ item }: { item: any }) => {
    const targetType = item?.targetType ?? 'user';
    const config = targetIcons[targetType] ?? targetIcons.user;
    const LogIcon = config.icon;

    return (
      <View style={styles.logCard}>
        <View style={styles.logLeft}>
          <View style={[styles.logIconBox, { backgroundColor: config.bg }]}>
            <LogIcon size={16} color={config.color} />
          </View>
        </View>
        <View style={styles.logBody}>
          <Text style={styles.logAction}>{formatAction(item?.actionType)}</Text>
          <Text style={styles.logActor}>
            by {item?.actorName ?? 'Unknown'}
          </Text>
          <View style={styles.logMeta}>
            <View style={styles.logTargetBadge}>
              <Text style={styles.logTargetText}>{targetType}</Text>
            </View>
            <View style={styles.logTimeRow}>
              <Clock size={10} color={TEXT_DIM} />
              <Text style={styles.logTime}>
                {item?.createdAt ? new Date(item.createdAt).toLocaleString() : '-'}
              </Text>
            </View>
          </View>

          {!!item.oldValue && (
            <View style={styles.changeBox}>
              <Text style={styles.changeLabel}>Before:</Text>
              <Text style={styles.changeValue}>
                {JSON.stringify(item.oldValue)}
              </Text>
            </View>
          )}
          {!!item.newValue && (
            <View style={[styles.changeBox, { backgroundColor: TEAL_DIM }]}>
              <Text style={[styles.changeLabel, { color: TEAL }]}>After:</Text>
              <Text style={[styles.changeValue, { color: TEAL }]}>
                {JSON.stringify(item.newValue)}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <ScrollText size={22} color={RED} />
            <Text style={styles.headerTitle}>Audit Logs</Text>
          </View>
          <Text style={styles.headerCount}>
            {logsQuery.data?.length ?? 0} entries
          </Text>
        </View>
      </SafeAreaView>

      <View style={styles.filterBar}>
        <Filter size={14} color={TEXT_DIM} />
        {filters.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, targetFilter === f.key && styles.filterChipActive]}
            onPress={() => setTargetFilter(f.key)}
          >
            <Text style={[styles.filterChipText, targetFilter === f.key && styles.filterChipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {logsQuery.isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={RED} />
        </View>
      ) : (
        <FlatList
          data={logsQuery.data ?? []}
          keyExtractor={(item, idx) => item?.id ?? String(idx)}
          renderItem={renderLog}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={logsQuery.isRefetching}
              onRefresh={() => logsQuery.refetch()}
              tintColor={RED}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <ScrollText size={40} color={TEXT_DIM} />
              <Text style={styles.emptyText}>No audit logs yet</Text>
              <Text style={styles.emptySubtext}>
                Admin actions will appear here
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
    backgroundColor: DARK,
  },
  safeTop: {
    backgroundColor: SURFACE,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: TEXT,
  },
  headerCount: {
    fontSize: 13,
    color: TEXT_DIM,
    backgroundColor: SURFACE_2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: SURFACE,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_2,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: SURFACE_2,
  },
  filterChipActive: {
    backgroundColor: RED_DIM,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEXT_DIM,
  },
  filterChipTextActive: {
    color: RED,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  logCard: {
    flexDirection: 'row',
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
    gap: 12,
  },
  logLeft: {
    paddingTop: 2,
  },
  logIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logBody: {
    flex: 1,
  },
  logAction: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 2,
  },
  logActor: {
    fontSize: 13,
    color: TEXT_DIM,
    marginBottom: 6,
  },
  logMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  logTargetBadge: {
    backgroundColor: SURFACE_2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  logTargetText: {
    fontSize: 11,
    color: TEXT_DIM,
    fontWeight: '600' as const,
    textTransform: 'capitalize' as const,
  },
  logTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  logTime: {
    fontSize: 11,
    color: TEXT_DIM,
  },
  changeBox: {
    backgroundColor: SURFACE_2,
    borderRadius: 8,
    padding: 8,
    marginTop: 4,
  },
  changeLabel: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: TEXT_DIM,
    marginBottom: 2,
  },
  changeValue: {
    fontSize: 11,
    color: TEXT_DIM,
    fontFamily: 'monospace' as const,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
    gap: 8,
  },
  emptyText: {
    fontSize: 16,
    color: TEXT_DIM,
    fontWeight: '600' as const,
  },
  emptySubtext: {
    fontSize: 13,
    color: TEXT_DIM,
  },
});
