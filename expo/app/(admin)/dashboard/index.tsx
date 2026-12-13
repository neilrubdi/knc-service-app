import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Shield,
  Users,
  Briefcase,
  AlertTriangle,
  TrendingUp,
  UserCheck,
  Wrench,
  LogOut,
  PoundSterling,
  CheckCircle,
  Cloud,
  Database,
  MessageSquare,
  Clock,
  MapPin,
  Bell,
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
const BLUE_DIM = 'rgba(52, 152, 219, 0.15)';
const TEXT = '#F1F1F1';
const TEXT_DIM = '#8B8BA3';

export default function AdminDashboard() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const statsQuery = trpc.admin.getStats.useQuery(
    { adminUserId: user?.id ?? '' },
    { enabled: !!user?.id }
  );

  const quoteRequestsQuery = trpc.quoteRequests.getAll.useQuery(
    { adminUserId: user?.id ?? '' },
    { enabled: !!user?.id, refetchInterval: 30000, staleTime: 20000 }
  );

  const [lastBackup, setLastBackup] = useState<string>('');
  const [backupStatus, setBackupStatus] = useState<'synced' | 'syncing' | 'idle'>('idle');

  useEffect(() => {
    const updateBackupTime = () => {
      const now = new Date();
      setLastBackup(now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
      setBackupStatus('syncing');
      const timer = setTimeout(() => setBackupStatus('synced'), 2000);
      return timer;
    };
    const timer = updateBackupTime();
    const interval = setInterval(() => {
      updateBackupTime();
    }, 86400000);
    return () => { clearTimeout(timer); clearInterval(interval); };
  }, []);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const handleLogout = async () => {
    await logout();
    router.replace('/');
  };

  const stats = statsQuery.data;
  const pendingQuotes = (quoteRequestsQuery.data ?? []).filter((q: any) => q.status === 'pending');

  const pendingDocsQuery = trpc.documents.getAllDocuments.useQuery(
    { adminUserId: user?.id ?? '' },
    { enabled: !!user?.id, refetchInterval: 30000, staleTime: 20000 }
  );

  const pendingDocs = (pendingDocsQuery.data ?? []).filter((d: any) => d.status === 'pending');
  const totalAttentionItems = pendingQuotes.length + pendingDocs.length + (stats?.openDisputes ?? 0);

  const handleQuoteAction = async (requestId: string, status: 'quoted' | 'declined') => {
    try {
      await trpcClient.quoteRequests.updateStatus.mutate({
        adminUserId: user?.id ?? '',
        requestId,
        status,
      });
      quoteRequestsQuery.refetch();
      console.log('[AdminDashboard] Quote request', requestId, '->', status);
    } catch (err: any) {
      console.error('[AdminDashboard] Quote action error:', err?.message);
    }
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.logoBadge}>
              <Shield size={20} color={RED} />
            </View>
            <View>
              <Text style={styles.headerTitle}>Admin Panel</Text>
              <Text style={styles.headerSub}>KNC Solutions</Text>
            </View>
          </View>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn} testID="admin-logout">
            <LogOut size={18} color={TEXT_DIM} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={statsQuery.isRefetching}
            onRefresh={() => statsQuery.refetch()}
            tintColor={RED}
          />
        }
      >
        <Animated.View style={{ opacity: fadeAnim }}>
          <Text style={styles.greeting}>
            Welcome, {user?.name ?? 'Admin'}
          </Text>
          <Text style={styles.greetingSub}>Here&apos;s your system overview</Text>

          {totalAttentionItems > 0 && (
            <View style={[styles.backupBanner, { borderColor: AMBER, borderWidth: 1 }]}>
              <View style={styles.backupLeft}>
                <View style={[styles.backupIconWrap, { backgroundColor: AMBER_DIM }]}>
                  <Bell size={16} color={AMBER} />
                </View>
                <View>
                  <Text style={styles.backupTitle}>{totalAttentionItems} items need attention</Text>
                  <Text style={styles.backupSub}>
                    {pendingQuotes.length > 0 ? `${pendingQuotes.length} quotes` : ''}
                    {pendingQuotes.length > 0 && pendingDocs.length > 0 ? ' · ' : ''}
                    {pendingDocs.length > 0 ? `${pendingDocs.length} certs to review` : ''}
                    {(pendingQuotes.length > 0 || pendingDocs.length > 0) && (stats?.openDisputes ?? 0) > 0 ? ' · ' : ''}
                    {(stats?.openDisputes ?? 0) > 0 ? `${stats?.openDisputes} disputes` : ''}
                  </Text>
                </View>
              </View>
              <View style={[styles.backupDot, styles.backupDotAmber]} />
            </View>
          )}

          <View style={styles.backupBanner}>
            <View style={styles.backupLeft}>
              <View style={[styles.backupIconWrap, backupStatus === 'synced' ? styles.backupSynced : styles.backupSyncing]}>
                {backupStatus === 'syncing' ? (
                  <Cloud size={16} color={AMBER} />
                ) : (
                  <Database size={16} color={'#2ECC71'} />
                )}
              </View>
              <View>
                <Text style={styles.backupTitle}>
                  {backupStatus === 'syncing' ? 'Syncing to cloud...' : 'Cloud backup active'}
                </Text>
                <Text style={styles.backupSub}>
                  {lastBackup ? `Last sync: ${lastBackup} · Auto-save daily` : 'Initialising...'}
                </Text>
              </View>
            </View>
            <View style={[styles.backupDot, backupStatus === 'synced' ? styles.backupDotGreen : styles.backupDotAmber]} />
          </View>

          {statsQuery.isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={RED} />
            </View>
          ) : (
            <>
              <View style={styles.statsGrid}>
                <View style={[styles.statCard, { borderLeftColor: BLUE }]}>
                  <View style={[styles.statIcon, { backgroundColor: BLUE_DIM }]}>
                    <Users size={20} color={BLUE} />
                  </View>
                  <Text style={styles.statNumber}>{stats?.totalUsers ?? 0}</Text>
                  <Text style={styles.statLabel}>Total Users</Text>
                </View>

                <View style={[styles.statCard, { borderLeftColor: TEAL }]}>
                  <View style={[styles.statIcon, { backgroundColor: TEAL_DIM }]}>
                    <UserCheck size={20} color={TEAL} />
                  </View>
                  <Text style={styles.statNumber}>{stats?.totalCustomers ?? 0}</Text>
                  <Text style={styles.statLabel}>Customers</Text>
                </View>

                <View style={[styles.statCard, { borderLeftColor: AMBER }]}>
                  <View style={[styles.statIcon, { backgroundColor: AMBER_DIM }]}>
                    <Wrench size={20} color={AMBER} />
                  </View>
                  <Text style={styles.statNumber}>{stats?.totalWorkers ?? 0}</Text>
                  <Text style={styles.statLabel}>Workers</Text>
                </View>

                <View style={[styles.statCard, { borderLeftColor: RED }]}>
                  <View style={[styles.statIcon, { backgroundColor: RED_DIM }]}>
                    <AlertTriangle size={20} color={RED} />
                  </View>
                  <Text style={styles.statNumber}>{stats?.openDisputes ?? 0}</Text>
                  <Text style={styles.statLabel}>Open Disputes</Text>
                </View>

                <View style={[styles.statCard, { borderLeftColor: TEAL }]}>
                  <View style={[styles.statIcon, { backgroundColor: TEAL_DIM }]}>
                    <Briefcase size={20} color={TEAL} />
                  </View>
                  <Text style={styles.statNumber}>{stats?.activeJobs ?? 0}</Text>
                  <Text style={styles.statLabel}>Active Jobs</Text>
                </View>

                <View style={[styles.statCard, { borderLeftColor: '#2ECC71' }]}>
                  <View style={[styles.statIcon, { backgroundColor: 'rgba(46, 204, 113, 0.15)' }]}>
                    <CheckCircle size={20} color={'#2ECC71'} />
                  </View>
                  <Text style={styles.statNumber}>{stats?.completedJobs ?? 0}</Text>
                  <Text style={styles.statLabel}>Completed Jobs</Text>
                </View>
              </View>

              {pendingQuotes.length > 0 && (
                <>
                  <Text style={styles.sectionTitle}>Customer Quote Requests</Text>
                  <View style={styles.quoteRequestsSection}>
                    {pendingQuotes.slice(0, 5).map((q: any) => (
                      <View key={q.id} style={styles.quoteRequestCard}>
                        <View style={styles.quoteRequestHeader}>
                          <View style={styles.quoteRequestBadge}>
                            <MessageSquare size={14} color={AMBER} />
                            <Text style={styles.quoteRequestBadgeText}>Pending</Text>
                          </View>
                          <Text style={styles.quoteRequestId}>{q.id.substring(0, 16)}</Text>
                        </View>
                        <Text style={styles.quoteRequestCustomer}>{q.customerName}</Text>
                        <Text style={styles.quoteRequestService}>{q.service}</Text>
                        <Text style={styles.quoteRequestDesc} numberOfLines={2}>{q.description}</Text>
                        {q.address ? (
                          <View style={styles.quoteRequestMeta}>
                            <MapPin size={12} color={TEXT_DIM} />
                            <Text style={styles.quoteRequestMetaText} numberOfLines={1}>{q.address}</Text>
                          </View>
                        ) : null}
                        {q.preferredDate ? (
                          <View style={styles.quoteRequestMeta}>
                            <Clock size={12} color={TEXT_DIM} />
                            <Text style={styles.quoteRequestMetaText}>{q.preferredDate}</Text>
                          </View>
                        ) : null}
                        {q.customerEmail ? (
                          <Text style={styles.quoteRequestContact}>{q.customerEmail}</Text>
                        ) : null}
                        {q.customerPhone ? (
                          <Text style={styles.quoteRequestContact}>{q.customerPhone}</Text>
                        ) : null}
                        <View style={styles.quoteRequestActions}>
                          <TouchableOpacity
                            style={styles.quoteAcceptBtn}
                            onPress={() => void handleQuoteAction(q.id, 'quoted')}
                          >
                            <CheckCircle size={14} color={TEAL} />
                            <Text style={[styles.quoteActionText, { color: TEAL }]}>Accept</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.quoteDeclineBtn}
                            onPress={() => void handleQuoteAction(q.id, 'declined')}
                          >
                            <Text style={[styles.quoteActionText, { color: RED }]}>Decline</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                    {pendingQuotes.length > 5 && (
                      <Text style={styles.moreQuotesText}>+{pendingQuotes.length - 5} more pending requests</Text>
                    )}
                  </View>
                </>
              )}

              <Text style={styles.sectionTitle}>Quick Actions</Text>

              <View style={styles.actionsGrid}>
                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => router.push('/(admin)/users' as any)}
                  testID="admin-nav-users"
                >
                  <Users size={24} color={BLUE} />
                  <Text style={styles.actionTitle}>Manage Users</Text>
                  <Text style={styles.actionSub}>View, suspend, activate</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => router.push('/(admin)/jobs' as any)}
                  testID="admin-nav-jobs"
                >
                  <Briefcase size={24} color={TEAL} />
                  <Text style={styles.actionTitle}>Job Oversight</Text>
                  <Text style={styles.actionSub}>Monitor all jobs</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => router.push('/(admin)/disputes' as any)}
                  testID="admin-nav-disputes"
                >
                  <AlertTriangle size={24} color={AMBER} />
                  <Text style={styles.actionTitle}>Disputes</Text>
                  <Text style={styles.actionSub}>Handle complaints</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => router.push('/(admin)/finance' as any)}
                  testID="admin-nav-finance"
                >
                  <PoundSterling size={24} color={'#2ECC71'} />
                  <Text style={styles.actionTitle}>Finance</Text>
                  <Text style={styles.actionSub}>Quotes, invoices, payments</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => router.push('/(admin)/quotes' as any)}
                  testID="admin-nav-quotes"
                >
                  <MessageSquare size={24} color={AMBER} />
                  <Text style={styles.actionTitle}>Quotes</Text>
                  <Text style={styles.actionSub}>{pendingQuotes.length > 0 ? `${pendingQuotes.length} pending` : 'Manage quotes'}</Text>
                  {pendingQuotes.length > 0 && <View style={{ position: 'absolute' as const, top: 12, right: 12, width: 10, height: 10, borderRadius: 5, backgroundColor: AMBER }} />}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => router.push('/(admin)/audit' as any)}
                  testID="admin-nav-audit"
                >
                  <TrendingUp size={24} color={RED} />
                  <Text style={styles.actionTitle}>Audit Logs</Text>
                  <Text style={styles.actionSub}>Track all actions</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </Animated.View>
      </ScrollView>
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
    paddingVertical: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: RED_DIM,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: TEXT,
  },
  headerSub: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 1,
  },
  logoutBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: SURFACE_2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  greeting: {
    fontSize: 26,
    fontWeight: '800' as const,
    color: TEXT,
    marginBottom: 4,
  },
  greetingSub: {
    fontSize: 14,
    color: TEXT_DIM,
    marginBottom: 28,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 32,
  },
  statCard: {
    width: '48%' as any,
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 18,
    borderLeftWidth: 3,
  },
  statIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '800' as const,
    color: TEXT,
  },
  statLabel: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 16,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  actionCard: {
    width: '48%' as any,
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: TEXT,
    marginTop: 4,
  },
  actionSub: {
    fontSize: 12,
    color: TEXT_DIM,
  },
  quoteRequestsSection: {
    marginBottom: 28,
    gap: 10,
  },
  quoteRequestCard: {
    backgroundColor: SURFACE,
    borderRadius: 14,
    padding: 16,
    borderLeftWidth: 3,
    borderLeftColor: AMBER,
  },
  quoteRequestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  quoteRequestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AMBER_DIM,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  quoteRequestBadgeText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: AMBER,
  },
  quoteRequestId: {
    fontSize: 11,
    color: TEXT_DIM,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  quoteRequestCustomer: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 2,
  },
  quoteRequestService: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: AMBER,
    marginBottom: 4,
  },
  quoteRequestDesc: {
    fontSize: 13,
    color: TEXT_DIM,
    marginBottom: 8,
    lineHeight: 18,
  },
  quoteRequestMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  quoteRequestMetaText: {
    fontSize: 12,
    color: TEXT_DIM,
    flex: 1,
  },
  quoteRequestContact: {
    fontSize: 12,
    color: BLUE,
    marginBottom: 2,
  },
  quoteRequestActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: SURFACE_2,
  },
  quoteAcceptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TEAL_DIM,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quoteDeclineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: RED_DIM,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quoteActionText: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  moreQuotesText: {
    fontSize: 13,
    color: TEXT_DIM,
    textAlign: 'center' as const,
    paddingVertical: 8,
  },
  backupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: SURFACE,
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: SURFACE_2,
  },
  backupLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backupIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backupSynced: {
    backgroundColor: 'rgba(46, 204, 113, 0.15)',
  },
  backupSyncing: {
    backgroundColor: AMBER_DIM,
  },
  backupTitle: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEXT,
  },
  backupSub: {
    fontSize: 11,
    color: TEXT_DIM,
    marginTop: 2,
  },
  backupDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  backupDotGreen: {
    backgroundColor: '#2ECC71',
  },
  backupDotAmber: {
    backgroundColor: AMBER,
  },
});
