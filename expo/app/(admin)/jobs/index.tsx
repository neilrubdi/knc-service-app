import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Briefcase,
  Filter,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Wrench,
  MapPin,
  Plus,
  Trash2,
  Pause,
  Play,
  RotateCcw,
  MoreVertical,
  UserPlus,
  Users,
  ChevronDown,
  Search,
} from 'lucide-react-native';
import { JobStatus } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { trpc, trpcClient } from '@/lib/trpc';
import { Alert, Modal as RNModal } from 'react-native';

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
const SUCCESS = '#2ECC71';
const SUCCESS_DIM = 'rgba(46, 204, 113, 0.15)';

type StatusFilter = 'all' | JobStatus;

const statusConfig: Record<string, { color: string; bg: string; icon: any }> = {
  pending: { color: AMBER, bg: AMBER_DIM, icon: Clock },
  confirmed: { color: BLUE, bg: BLUE_DIM, icon: CheckCircle },
  in_progress: { color: TEAL, bg: TEAL_DIM, icon: Wrench },
  waiting_parts: { color: AMBER, bg: AMBER_DIM, icon: AlertCircle },
  completed: { color: SUCCESS, bg: SUCCESS_DIM, icon: CheckCircle },
  cancelled: { color: RED, bg: RED_DIM, icon: XCircle },
  rejected: { color: RED, bg: RED_DIM, icon: XCircle },
};

interface AdminJob {
  id: string;
  displayId?: string;
  customerId: string;
  customerName: string;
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
  createdAt: string;
}

export default function AdminJobsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [showActionsModal, setShowActionsModal] = useState<boolean>(false);
  const [showReassignModal, setShowReassignModal] = useState<boolean>(false);
  const [reassignJobId, setReassignJobId] = useState<string>('');
  const [reassignJobName, setReassignJobName] = useState<string>('');
  const [customers, setCustomers] = useState<{ id: string; name: string; email: string; phone: string; status: string }[]>([]);
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [customersLoading, setCustomersLoading] = useState<boolean>(false);
  const [reassigning, setReassigning] = useState<boolean>(false);

  useEffect(() => {
    if (!showReassignModal || !user?.id) return;
    const fetchCustomers = async () => {
      setCustomersLoading(true);
      try {
        const result = await trpcClient.admin.getCustomers.query({ adminUserId: user.id });
        const active = result.filter((c: any) => c.status === 'active');
        setCustomers(active);
      } catch (err: any) {
        console.log('[AdminJobs] Failed to fetch customers:', err?.message);
      } finally {
        setCustomersLoading(false);
      }
    };
    void fetchCustomers();
  }, [showReassignModal, user?.id]);

  const jobsQuery = trpc.jobs.getAllJobs.useQuery(
    { adminUserId: user?.id ?? '', status: statusFilter === 'all' ? undefined : statusFilter },
    { enabled: !!user?.id, refetchInterval: 60000, staleTime: 30000 }
  );

  const allJobs: AdminJob[] = (jobsQuery.data ?? []) as AdminJob[];
  const filteredJobs = allJobs;

  const filteredCustomers = customers.filter((c) => {
    if (!customerSearch.trim()) return true;
    const s = customerSearch.toLowerCase();
    return c.name.toLowerCase().includes(s) || c.email.toLowerCase().includes(s) || c.phone.toLowerCase().includes(s);
  });

  const filters: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'in_progress', label: 'Active' },
    { key: 'completed', label: 'Done' },
    { key: 'cancelled', label: 'Cancelled' },
  ];

  const onRefresh = () => {
    jobsQuery.refetch();
  };

  const renderJob = ({ item }: { item: AdminJob }) => {
    const config = statusConfig[item.status] ?? statusConfig.pending;
    const StatusIcon = config.icon;

    return (
      <View style={styles.jobCard}>
        <View style={styles.jobHeader}>
          <View style={[styles.statusBadge, { backgroundColor: config.bg }]}>
            <StatusIcon size={12} color={config.color} />
            <Text style={[styles.statusText, { color: config.color }]}>
              {item.status.replace('_', ' ')}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {item.priority === 'emergency' && (
              <View style={styles.emergencyBadge}>
                <Text style={styles.emergencyText}>EMERGENCY</Text>
              </View>
            )}
            <View style={styles.jobIdBadge}>
              <Text style={styles.jobIdText}>{item.displayId || item.id}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.jobService}>{item.service}</Text>
        <Text style={styles.jobDesc} numberOfLines={2}>{item.description}</Text>

        <View style={styles.jobMeta}>
          <View style={styles.jobMetaRow}>
            <Text style={styles.metaLabel}>Customer:</Text>
            <Text style={styles.metaValue}>{item.customerName}</Text>
          </View>
          {!!item.workerName && (
            <View style={styles.jobMetaRow}>
              <Text style={styles.metaLabel}>Worker:</Text>
              <Text style={styles.metaValue}>{item.workerName}</Text>
            </View>
          )}
          <View style={styles.jobMetaRow}>
            <MapPin size={12} color={TEXT_DIM} />
            <Text style={styles.metaValue} numberOfLines={1}>{item.address}</Text>
          </View>
          <View style={styles.jobMetaRow}>
            <Clock size={12} color={TEXT_DIM} />
            <Text style={styles.metaValue}>{item.date} · {item.time}</Text>
          </View>
        </View>

        <View style={styles.jobFooter}>
          {item.estimatedDuration ? (
            <View style={styles.propBadge}>
              <Text style={styles.propText}>
                Est. {item.estimatedDuration}
              </Text>
            </View>
          ) : null}
          <TouchableOpacity
            style={styles.actionsBtn}
            onPress={() => {
              setSelectedJobId(item.id);
              setShowActionsModal(true);
            }}
            testID={`job-actions-${item.id}`}
          >
            <MoreVertical size={16} color={TEXT_DIM} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Briefcase size={22} color={TEAL} />
            <Text style={styles.headerTitle}>Job Oversight</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.headerCount}>{filteredJobs.length} jobs</Text>
            <TouchableOpacity
              style={styles.createBtn}
              onPress={() => router.push('/(admin)/jobs/create')}
              activeOpacity={0.8}
              testID="create-job-btn"
            >
              <Plus size={18} color="#FFF" />
              <Text style={styles.createBtnText}>Create</Text>
            </TouchableOpacity>
          </View>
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
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={filteredJobs}
        keyExtractor={(item) => item.id}
        renderItem={renderJob}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={jobsQuery.isRefetching} onRefresh={onRefresh} tintColor={RED} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Briefcase size={40} color={TEXT_DIM} />
            <Text style={styles.emptyText}>No jobs found</Text>
          </View>
        }
      />

      <RNModal visible={showActionsModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowActionsModal(false)}
        >
          <View style={styles.actionsModalCard}>
            <Text style={styles.actionsModalTitle}>Job Actions</Text>
            <Text style={styles.actionsModalSub}>ID: {allJobs.find(j => j.id === selectedJobId)?.displayId || selectedJobId}</Text>

            {(() => {
              const selectedJob = allJobs.find(j => j.id === selectedJobId);
              const jobStatus = selectedJob?.status ?? '';
              return (
                <>
                  {jobStatus !== 'completed' && (
                    <TouchableOpacity
                      style={styles.actionItem}
                      onPress={async () => {
                        setShowActionsModal(false);
                        Alert.alert('Complete Job', 'Mark this job as admin-completed?', [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Complete', onPress: async () => {
                            try {
                              await trpcClient.jobs.adminUpdateStatus.mutate({
                                adminUserId: user?.id ?? '',
                                jobId: selectedJobId ?? '',
                                status: 'completed',
                                adminCompleted: true,
                              });
                              jobsQuery.refetch();
                              Alert.alert('Done', 'Job marked as completed.');
                            } catch (err: any) {
                              Alert.alert('Error', err?.message ?? 'Failed');
                            }
                          }},
                        ]);
                      }}
                    >
                      <CheckCircle size={18} color={SUCCESS} />
                      <Text style={[styles.actionItemText, { color: SUCCESS }]}>Complete Job</Text>
                    </TouchableOpacity>
                  )}

                  {jobStatus === 'completed' && (
                    <TouchableOpacity
                      style={styles.actionItem}
                      onPress={async () => {
                        setShowActionsModal(false);
                        Alert.alert('Reopen Job', 'Reopen this job to in_progress?', [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Reopen', onPress: async () => {
                            try {
                              await trpcClient.jobs.adminUpdateStatus.mutate({
                                adminUserId: user?.id ?? '',
                                jobId: selectedJobId ?? '',
                                status: 'in_progress',
                                adminCompleted: false,
                              });
                              jobsQuery.refetch();
                              Alert.alert('Done', 'Job reopened.');
                            } catch (err: any) {
                              Alert.alert('Error', err?.message ?? 'Failed');
                            }
                          }},
                        ]);
                      }}
                    >
                      <RotateCcw size={18} color={BLUE} />
                      <Text style={[styles.actionItemText, { color: BLUE }]}>Reopen Job</Text>
                    </TouchableOpacity>
                  )}

                  {jobStatus !== 'paused' && jobStatus !== 'completed' && jobStatus !== 'cancelled' && (
                    <TouchableOpacity
                      style={styles.actionItem}
                      onPress={async () => {
                        setShowActionsModal(false);
                        try {
                          await trpcClient.jobs.adminUpdateStatus.mutate({
                            adminUserId: user?.id ?? '',
                            jobId: selectedJobId ?? '',
                            status: 'paused',
                          });
                          jobsQuery.refetch();
                          Alert.alert('Done', 'Job paused.');
                        } catch (err: any) {
                          Alert.alert('Error', err?.message ?? 'Failed');
                        }
                      }}
                    >
                      <Pause size={18} color={AMBER} />
                      <Text style={[styles.actionItemText, { color: AMBER }]}>Pause Job</Text>
                    </TouchableOpacity>
                  )}

                  {jobStatus === 'paused' && (
                    <TouchableOpacity
                      style={styles.actionItem}
                      onPress={async () => {
                        setShowActionsModal(false);
                        try {
                          await trpcClient.jobs.adminUpdateStatus.mutate({
                            adminUserId: user?.id ?? '',
                            jobId: selectedJobId ?? '',
                            status: 'in_progress',
                          });
                          jobsQuery.refetch();
                          Alert.alert('Done', 'Job resumed.');
                        } catch (err: any) {
                          Alert.alert('Error', err?.message ?? 'Failed');
                        }
                      }}
                    >
                      <Play size={18} color={TEAL} />
                      <Text style={[styles.actionItemText, { color: TEAL }]}>Resume Job</Text>
                    </TouchableOpacity>
                  )}

                  {jobStatus !== 'cancelled' && (
                    <TouchableOpacity
                      style={styles.actionItem}
                      onPress={async () => {
                        setShowActionsModal(false);
                        Alert.alert('Cancel Job', 'Are you sure?', [
                          { text: 'No', style: 'cancel' },
                          { text: 'Cancel Job', style: 'destructive', onPress: async () => {
                            try {
                              await trpcClient.jobs.adminUpdateStatus.mutate({
                                adminUserId: user?.id ?? '',
                                jobId: selectedJobId ?? '',
                                status: 'cancelled',
                              });
                              jobsQuery.refetch();
                              Alert.alert('Done', 'Job cancelled.');
                            } catch (err: any) {
                              Alert.alert('Error', err?.message ?? 'Failed');
                            }
                          }},
                        ]);
                      }}
                    >
                      <XCircle size={18} color={RED} />
                      <Text style={[styles.actionItemText, { color: RED }]}>Cancel Job</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.actionItem}
                    onPress={() => {
                      setReassignJobId(selectedJobId ?? '');
                      setReassignJobName(selectedJob?.customerName ?? '');
                      setCustomerSearch('');
                      setShowReassignModal(true);
                    }}
                  >
                    <UserPlus size={18} color={BLUE} />
                    <Text style={[styles.actionItemText, { color: BLUE }]}>Reassign Customer</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionItem, { borderBottomWidth: 0 }]}
                    onPress={() => {
                      setShowActionsModal(false);
                      Alert.alert('Delete Job', 'This will permanently delete the job. Continue?', [
                        { text: 'No', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: async () => {
                          try {
                            await trpcClient.jobs.deleteJob.mutate({
                              adminUserId: user?.id ?? '',
                              jobId: selectedJobId ?? '',
                            });
                            jobsQuery.refetch();
                            Alert.alert('Done', 'Job deleted.');
                          } catch (err: any) {
                            Alert.alert('Error', err?.message ?? 'Failed');
                          }
                        }},
                      ]);
                    }}
                  >
                    <Trash2 size={18} color={RED} />
                    <Text style={[styles.actionItemText, { color: RED }]}>Delete Job</Text>
                  </TouchableOpacity>
                </>
              );
            })()}

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setShowActionsModal(false)}
            >
              <Text style={styles.closeModalBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </RNModal>

      <RNModal visible={showReassignModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => { if (!reassigning) setShowReassignModal(false); }}
        >
          <View style={styles.reassignModalCard}>
            <Text style={styles.actionsModalTitle}>Reassign Customer</Text>
            <Text style={styles.actionsModalSub}>
              Job: {reassignJobId}{'\n'}
              Current: {reassignJobName}
            </Text>

            <View style={styles.reassignSearchWrap}>
              <Search size={16} color={TEXT_DIM} />
              <TextInput
                style={styles.reassignSearchInput}
                value={customerSearch}
                onChangeText={setCustomerSearch}
                placeholder="Search customers..."
                placeholderTextColor={TEXT_DIM}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.reassignList}>
              {customersLoading ? (
                <View style={styles.reassignLoadingWrap}>
                  <ActivityIndicator size="small" color={BLUE} />
                  <Text style={styles.reassignLoadingText}>Loading customers...</Text>
                </View>
              ) : filteredCustomers.length === 0 ? (
                <View style={styles.reassignLoadingWrap}>
                  <Users size={24} color={TEXT_DIM} />
                  <Text style={styles.reassignLoadingText}>
                    {customerSearch ? 'No matching customers.' : 'No active customers found.'}
                  </Text>
                </View>
              ) : (
                filteredCustomers.slice(0, 15).map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.reassignCustomerItem}
                    onPress={async () => {
                      if (reassigning) return;
                      setReassigning(true);
                      try {
                        await trpcClient.admin.updateJobCustomer.mutate({
                          adminUserId: user?.id ?? '',
                          jobId: reassignJobId,
                          customerId: c.id,
                          customerName: c.name,
                        });
                        jobsQuery.refetch();
                        setShowReassignModal(false);
                        setShowActionsModal(false);
                        Alert.alert('Done', `Job reassigned to ${c.name}.`);
                      } catch (err: any) {
                        Alert.alert('Error', err?.message ?? 'Failed to reassign customer.');
                      } finally {
                        setReassigning(false);
                      }
                    }}
                  >
                    <View style={styles.reassignCustomerAvatar}>
                      <Text style={styles.reassignCustomerAvatarText}>{c.name.charAt(0)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reassignCustomerName}>{c.name}</Text>
                      <Text style={styles.reassignCustomerSub}>{c.email}{c.phone ? ` · ${c.phone}` : ''}</Text>
                    </View>
                    <ChevronDown size={16} color={TEXT_DIM} style={{ transform: [{ rotate: '-90deg' }] }} />
                  </TouchableOpacity>
                ))
              )}
            </View>

            <TouchableOpacity
              style={[styles.closeModalBtn, { marginTop: 8 }]}
              onPress={() => { if (!reassigning) setShowReassignModal(false); }}
            >
              <Text style={styles.closeModalBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </RNModal>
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
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerCount: {
    fontSize: 13,
    color: TEXT_DIM,
    backgroundColor: SURFACE_2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: RED,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createBtnText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: '#FFF',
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
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  jobCard: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
  },
  jobHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600' as const,
    textTransform: 'capitalize' as const,
  },
  emergencyBadge: {
    backgroundColor: RED_DIM,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  emergencyText: {
    fontSize: 10,
    fontWeight: '800' as const,
    color: RED,
    letterSpacing: 0.5,
  },
  jobService: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 4,
  },
  jobDesc: {
    fontSize: 13,
    color: TEXT_DIM,
    lineHeight: 18,
    marginBottom: 12,
  },
  jobMeta: {
    gap: 6,
    marginBottom: 10,
  },
  jobMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaLabel: {
    fontSize: 12,
    color: TEXT_DIM,
    fontWeight: '600' as const,
  },
  metaValue: {
    fontSize: 12,
    color: TEXT,
    flex: 1,
  },
  propBadge: {
    backgroundColor: SURFACE_2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  propText: {
    fontSize: 11,
    color: TEXT_DIM,
    textTransform: 'capitalize' as const,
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
  jobFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionsBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: SURFACE_2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  actionsModalCard: {
    backgroundColor: SURFACE,
    borderRadius: 20,
    padding: 20,
    width: '100%',
  },
  actionsModalTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 4,
  },
  actionsModalSub: {
    fontSize: 12,
    color: TEXT_DIM,
    marginBottom: 16,
  },
  jobIdBadge: {
    backgroundColor: SURFACE_2,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  jobIdText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: TEAL,
    letterSpacing: 0.5,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_2,
  },
  actionItemText: {
    fontSize: 15,
    fontWeight: '600' as const,
  },
  closeModalBtn: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
    backgroundColor: SURFACE_2,
    borderRadius: 12,
  },
  closeModalBtnText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: TEXT_DIM,
  },
  reassignModalCard: {
    backgroundColor: SURFACE,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxHeight: '80%',
  },
  reassignSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: SURFACE_2,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  reassignSearchInput: {
    flex: 1,
    fontSize: 14,
    color: TEXT,
  },
  reassignList: {
    maxHeight: 320,
  },
  reassignLoadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 30,
  },
  reassignLoadingText: {
    fontSize: 13,
    color: TEXT_DIM,
  },
  reassignCustomerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    marginBottom: 2,
  },
  reassignCustomerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: BLUE_DIM,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reassignCustomerAvatarText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: BLUE,
  },
  reassignCustomerName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: TEXT,
  },
  reassignCustomerSub: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 2,
  },
});
