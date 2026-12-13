import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  MessageSquare,
  CheckCircle,
  XCircle,
  Clock,
  MapPin,
  Mail,
  Phone,
  Filter,
} from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { trpc, trpcClient } from '@/lib/trpc';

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
const TEXT = '#F1F1F1';
const TEXT_DIM = '#8B8BA3';

type StatusFilter = 'all' | 'pending' | 'quoted' | 'declined';

export default function AdminQuotesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const quotesQuery = trpc.quoteRequests.getAll.useQuery(
    { adminUserId: user?.id ?? '' },
    { enabled: !!user?.id, refetchInterval: 30000, staleTime: 20000 }
  );

  const allQuotes = quotesQuery.data ?? [];
  const filteredQuotes = statusFilter === 'all'
    ? allQuotes
    : allQuotes.filter((q: any) => q.status === statusFilter);

  const pendingCount = allQuotes.filter((q: any) => q.status === 'pending').length;
  const quotedCount = allQuotes.filter((q: any) => q.status === 'quoted').length;
  const declinedCount = allQuotes.filter((q: any) => q.status === 'declined').length;

  const handleCreateJobFromQuote = useCallback(async (quote: any) => {
    try {
      router.push({
        pathname: '/(admin)/jobs/create',
        params: {
          prefillCustomerName: quote.customerName,
          prefillCustomerEmail: quote.customerEmail || '',
          prefillCustomerPhone: quote.customerPhone || '',
          prefillService: quote.service,
          prefillDescription: quote.description,
          prefillAddress: quote.address || '',
          prefillDate: quote.preferredDate || '',
        },
      } as any);
    } catch (err: any) {
      console.error('[AdminQuotes] Create job error:', err?.message);
    }
  }, [router]);

  const handleUpdateStatus = useCallback(async (requestId: string, status: 'quoted' | 'declined') => {
    const actionLabel = status === 'quoted' ? 'Accept' : 'Decline';
    Alert.alert(
      `${actionLabel} Quote Request`,
      `Are you sure you want to ${actionLabel.toLowerCase()} this quote request?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionLabel,
          style: status === 'declined' ? 'destructive' : 'default',
          onPress: async () => {
            try {
              await trpcClient.quoteRequests.updateStatus.mutate({
                adminUserId: user?.id ?? '',
                requestId,
                status,
              });
              quotesQuery.refetch();
              console.log('[AdminQuotes] Quote', requestId, '->', status);
            } catch (err: any) {
              Alert.alert('Error', err?.message ?? 'Failed to update quote request.');
              console.error('[AdminQuotes] Update error:', err?.message);
            }
          },
        },
      ]
    );
  }, [user?.id, quotesQuery]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return AMBER;
      case 'quoted': return TEAL;
      case 'declined': return RED;
      default: return TEXT_DIM;
    }
  };

  const getStatusBgColor = (status: string) => {
    switch (status) {
      case 'pending': return AMBER_DIM;
      case 'quoted': return TEAL_DIM;
      case 'declined': return RED_DIM;
      default: return SURFACE_2;
    }
  };

  const filters: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: allQuotes.length },
    { key: 'pending', label: 'Pending', count: pendingCount },
    { key: 'quoted', label: 'Accepted', count: quotedCount },
    { key: 'declined', label: 'Declined', count: declinedCount },
  ];

  const renderQuote = ({ item }: { item: any }) => (
    <View style={styles.quoteCard}>
      <View style={styles.quoteHeader}>
        <View style={[styles.statusBadge, { backgroundColor: getStatusBgColor(item.status) }]}>
          {item.status === 'pending' && <Clock size={12} color={AMBER} />}
          {item.status === 'quoted' && <CheckCircle size={12} color={TEAL} />}
          {item.status === 'declined' && <XCircle size={12} color={RED} />}
          <Text style={[styles.statusBadgeText, { color: getStatusColor(item.status) }]}>
            {item.status === 'quoted' ? 'Accepted' : item.status.charAt(0).toUpperCase() + item.status.slice(1)}
          </Text>
        </View>
        <Text style={styles.quoteId}>
          {item.referenceNumber || (item.id.length > 18 ? item.id.substring(0, 18) + '...' : item.id)}
        </Text>
      </View>

      <Text style={styles.customerName}>{item.customerName}</Text>
      <View style={styles.servicePill}>
        <Text style={styles.serviceText}>{item.service}</Text>
      </View>
      <Text style={styles.description} numberOfLines={3}>{item.description}</Text>

      <View style={styles.metaSection}>
        {item.address ? (
          <View style={styles.metaRow}>
            <MapPin size={13} color={TEXT_DIM} />
            <Text style={styles.metaText} numberOfLines={1}>{item.address}</Text>
          </View>
        ) : null}
        {item.preferredDate ? (
          <View style={styles.metaRow}>
            <Clock size={13} color={TEXT_DIM} />
            <Text style={styles.metaText}>{item.preferredDate}</Text>
          </View>
        ) : null}
        {item.customerEmail ? (
          <View style={styles.metaRow}>
            <Mail size={13} color={BLUE} />
            <Text style={[styles.metaText, { color: BLUE }]}>{item.customerEmail}</Text>
          </View>
        ) : null}
        {item.customerPhone ? (
          <View style={styles.metaRow}>
            <Phone size={13} color={BLUE} />
            <Text style={[styles.metaText, { color: BLUE }]}>{item.customerPhone}</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.dateText}>
        Submitted: {new Date(item.createdAt).toLocaleDateString('en-GB', {
          day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
        })}
      </Text>

      {item.status === 'pending' && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.acceptBtn}
            onPress={() => void handleUpdateStatus(item.id, 'quoted')}
            testID={`accept-quote-${item.id}`}
          >
            <CheckCircle size={15} color={TEAL} />
            <Text style={styles.acceptBtnText}>Accept</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.declineBtn}
            onPress={() => void handleUpdateStatus(item.id, 'declined')}
            testID={`decline-quote-${item.id}`}
          >
            <XCircle size={15} color={RED} />
            <Text style={styles.declineBtnText}>Decline</Text>
          </TouchableOpacity>
        </View>
      )}
      {item.status === 'quoted' && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.acceptBtn, { flex: 1 }]}
            onPress={() => void handleCreateJobFromQuote(item)}
          >
            <Text style={[styles.acceptBtnText]}>Create Job from Quote</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <MessageSquare size={22} color={AMBER} />
            <Text style={styles.headerTitle}>Quote Requests</Text>
          </View>
          {pendingCount > 0 && (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>{pendingCount} pending</Text>
            </View>
          )}
        </View>
      </SafeAreaView>

      <View style={styles.filterBar}>
        <Filter size={14} color={TEXT_DIM} />
        {filters.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, statusFilter === f.key && styles.filterChipActive]}
            onPress={() => setStatusFilter(f.key)}
          >
            <Text style={[styles.filterChipText, statusFilter === f.key && styles.filterChipTextActive]}>
              {f.label} ({f.count})
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {quotesQuery.isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={RED} />
        </View>
      ) : (
        <FlatList
          data={filteredQuotes}
          keyExtractor={(item: any) => item.id}
          renderItem={renderQuote}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={quotesQuery.isRefetching}
              onRefresh={() => quotesQuery.refetch()}
              tintColor={RED}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MessageSquare size={40} color={TEXT_DIM} />
              <Text style={styles.emptyText}>
                {statusFilter === 'all' ? 'No quote requests yet' : `No ${statusFilter} quote requests`}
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
  pendingBadge: {
    backgroundColor: AMBER_DIM,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
  },
  pendingBadgeText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: AMBER,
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
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: SURFACE_2,
  },
  filterChipActive: {
    backgroundColor: RED_DIM,
  },
  filterChipText: {
    fontSize: 12,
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
  quoteCard: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderLeftWidth: 3,
    borderLeftColor: AMBER,
  },
  quoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700' as const,
  },
  quoteId: {
    fontSize: 11,
    color: TEXT_DIM,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  customerName: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 6,
  },
  servicePill: {
    alignSelf: 'flex-start' as const,
    backgroundColor: AMBER_DIM,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  serviceText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: AMBER,
  },
  description: {
    fontSize: 14,
    color: TEXT_DIM,
    lineHeight: 20,
    marginBottom: 12,
  },
  metaSection: {
    gap: 6,
    marginBottom: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
    color: TEXT_DIM,
    flex: 1,
  },
  dateText: {
    fontSize: 11,
    color: TEXT_DIM,
    marginBottom: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: SURFACE_2,
  },
  acceptBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TEAL_DIM,
    paddingVertical: 10,
    borderRadius: 12,
  },
  acceptBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: TEAL,
  },
  declineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: RED_DIM,
    paddingVertical: 10,
    borderRadius: 12,
  },
  declineBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: RED,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    color: TEXT_DIM,
  },
});
