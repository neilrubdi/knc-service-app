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
  Modal,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Users,
  UserCheck,
  UserX,
  Shield,
  Wrench,
  ShoppingBag,
  Filter,
  CircleDot,
  Award,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  XCircle,
  Eye,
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
const SUCCESS = '#2ECC71';
const SUCCESS_DIM = 'rgba(46, 204, 113, 0.15)';

type RoleFilter = 'all' | 'customer' | 'worker' | 'admin';

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [expandedCerts, setExpandedCerts] = useState<string | null>(null);
  const [workerDocs, setWorkerDocs] = useState<Record<string, any[]>>({});
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const utils = trpc.useUtils();

  const usersQuery = trpc.admin.getUsers.useQuery(
    { adminUserId: user?.id ?? '', role: roleFilter },
    { enabled: !!user?.id }
  );

  const suspendMutation = trpc.admin.suspendUser.useMutation({
    onSuccess: () => {
      utils.admin.getUsers.invalidate();
      utils.admin.getStats.invalidate();
    },
  });

  const activateMutation = trpc.admin.activateUser.useMutation({
    onSuccess: () => {
      utils.admin.getUsers.invalidate();
      utils.admin.getStats.invalidate();
    },
  });

  const handleVerifyDoc = useCallback(async (docId: string, status: 'verified' | 'rejected', workerId: string) => {
    const label = status === 'verified' ? 'Verify' : 'Reject';
    Alert.alert(
      `${label} Certification`,
      `Are you sure you want to ${label.toLowerCase()} this certification?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: label,
          style: status === 'rejected' ? 'destructive' : 'default',
          onPress: async () => {
            try {
              await trpcClient.documents.updateStatus.mutate({
                adminUserId: user?.id ?? '',
                documentId: docId,
                status,
              });
              const docs = await trpcClient.admin.getWorkerDocuments.query({
                adminUserId: user?.id ?? '',
                workerId,
              });
              setWorkerDocs(prev => ({ ...prev, [workerId]: docs }));
              console.log('[AdminUsers] Doc', docId, '->', status);
            } catch (err: any) {
              Alert.alert('Error', err?.message ?? 'Failed to update certification status.');
              console.error('[AdminUsers] Doc update error:', err?.message);
            }
          },
        },
      ]
    );
  }, [user?.id]);

  const handleSuspend = useCallback((userId: string, userName: string) => {
    Alert.alert(
      'Suspend User',
      `Are you sure you want to suspend ${userName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Suspend',
          style: 'destructive',
          onPress: () => {
            suspendMutation.mutate({ adminUserId: user?.id ?? '', userId });
          },
        },
      ]
    );
  }, [user?.id, suspendMutation]);

  const handleActivate = useCallback((userId: string, userName: string) => {
    Alert.alert(
      'Activate User',
      `Reactivate ${userName}'s account?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Activate',
          onPress: () => {
            activateMutation.mutate({ adminUserId: user?.id ?? '', userId });
          },
        },
      ]
    );
  }, [user?.id, activateMutation]);

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'admin': return <Shield size={14} color={RED} />;
      case 'worker': return <Wrench size={14} color={AMBER} />;
      default: return <ShoppingBag size={14} color={BLUE} />;
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin': return RED_DIM;
      case 'worker': return AMBER_DIM;
      default: return BLUE_DIM;
    }
  };

  const getRoleTextColor = (role: string) => {
    switch (role) {
      case 'admin': return RED;
      case 'worker': return AMBER;
      default: return BLUE;
    }
  };

  const filters: { key: RoleFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'customer', label: 'Customers' },
    { key: 'worker', label: 'Workers' },
    { key: 'admin', label: 'Admins' },
  ];

  const renderUser = ({ item }: { item: any }) => {
    const isSuspended = item.status === 'suspended';
    const isCurrentUser = item.id === user?.id;

    return (
      <View style={styles.userCard}>
        <View style={styles.userTop}>
          <View style={styles.userAvatar}>
            <Text style={styles.userInitial}>
              {item.name.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>{item.name}</Text>
            <Text style={styles.userEmail}>{item.email}</Text>
            {item.phone ? <Text style={styles.userPhone}>{item.phone}</Text> : null}
          </View>
        </View>

        <View style={styles.userBottom}>
          <View style={styles.userTags}>
            <View style={[styles.rolePill, { backgroundColor: getRoleColor(item.role) }]}>
              {getRoleIcon(item.role)}
              <Text style={[styles.rolePillText, { color: getRoleTextColor(item.role) }]}>
                {item.role}
              </Text>
            </View>
            <View style={[styles.statusPill, isSuspended ? styles.suspendedPill : styles.activePill]}>
              <Text style={[styles.statusText, isSuspended ? styles.suspendedText : styles.activeText]}>
                {isSuspended ? 'Suspended' : 'Active'}
              </Text>
            </View>
            {item.role === 'worker' && (
              <View style={[styles.availPill, item.availableForJobs ? styles.availOnPill : styles.availOffPill]}>
                <CircleDot size={10} color={item.availableForJobs ? TEAL : TEXT_DIM} />
                <Text style={[styles.availText, { color: item.availableForJobs ? TEAL : TEXT_DIM }]}>
                  {item.availableForJobs ? 'Available' : 'Unavailable'}
                </Text>
              </View>
            )}
          </View>

          {!isCurrentUser && (
            <View style={styles.userActions}>
              {isSuspended ? (
                <TouchableOpacity
                  style={styles.activateBtn}
                  onPress={() => handleActivate(item.id, item.name)}
                  disabled={activateMutation.isPending}
                >
                  <UserCheck size={14} color={SUCCESS} />
                  <Text style={styles.activateBtnText}>Activate</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.suspendBtn}
                  onPress={() => handleSuspend(item.id, item.name)}
                  disabled={suspendMutation.isPending}
                >
                  <UserX size={14} color={RED} />
                  <Text style={styles.suspendBtnText}>Suspend</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {item.role === 'worker' && (
          <TouchableOpacity
            style={styles.certsToggle}
            onPress={async () => {
              if (expandedCerts === item.id) {
                setExpandedCerts(null);
                return;
              }
              setExpandedCerts(item.id);
              if (!workerDocs[item.id]) {
                try {
                  const docs = await trpcClient.admin.getWorkerDocuments.query({
                    adminUserId: user?.id ?? '',
                    workerId: item.id,
                  });
                  setWorkerDocs(prev => ({ ...prev, [item.id]: docs }));
                } catch (err: any) {
                  console.error('[AdminUsers] Failed to fetch docs:', err?.message);
                }
              }
            }}
          >
            <Award size={14} color={AMBER} />
            <Text style={styles.certsToggleText}>Certifications & Qualifications</Text>
            {expandedCerts === item.id ? (
              <ChevronUp size={14} color={TEXT_DIM} />
            ) : (
              <ChevronDown size={14} color={TEXT_DIM} />
            )}
          </TouchableOpacity>
        )}

        {expandedCerts === item.id && (
          <View style={styles.certsSection}>
            {(workerDocs[item.id] ?? []).length === 0 ? (
              <Text style={styles.noCertsText}>No certifications uploaded yet.</Text>
            ) : (
              (workerDocs[item.id] ?? []).map((doc: any) => (
                <View key={doc.id} style={styles.certItem}>
                  <View style={[styles.certStatusDot, {
                    backgroundColor: doc.status === 'verified' ? SUCCESS : doc.status === 'rejected' ? RED : AMBER,
                  }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.certName}>{doc.name}</Text>
                    <Text style={styles.certType}>{doc.type.replace(/_/g, ' ')}</Text>
                  </View>
                  <View style={styles.certActions}>
                    <View style={[styles.certStatusBadge, {
                      backgroundColor: doc.status === 'verified' ? SUCCESS_DIM : doc.status === 'rejected' ? RED_DIM : AMBER_DIM,
                    }]}>
                      <Text style={[styles.certStatusText, {
                        color: doc.status === 'verified' ? SUCCESS : doc.status === 'rejected' ? RED : AMBER,
                      }]}>{doc.status}</Text>
                    </View>
                    {doc.imageData ? (
                      <TouchableOpacity
                        style={[styles.certVerifyBtn, { backgroundColor: BLUE_DIM }]}
                        onPress={() => setViewingImage(doc.imageData)}
                      >
                        <Eye size={12} color={BLUE} />
                      </TouchableOpacity>
                    ) : null}
                    {doc.status === 'pending' && (
                      <View style={styles.certActionBtns}>
                        <TouchableOpacity
                          style={styles.certVerifyBtn}
                          onPress={() => void handleVerifyDoc(doc.id, 'verified', item.id)}
                        >
                          <CheckCircle size={12} color={SUCCESS} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.certRejectBtn}
                          onPress={() => void handleVerifyDoc(doc.id, 'rejected', item.id)}
                        >
                          <XCircle size={12} color={RED} />
                        </TouchableOpacity>
                      </View>
                    )}
                    {doc.status === 'verified' && (
                      <TouchableOpacity
                        style={styles.certRejectBtn}
                        onPress={() => void handleVerifyDoc(doc.id, 'rejected', item.id)}
                      >
                        <XCircle size={12} color={RED} />
                      </TouchableOpacity>
                    )}
                    {doc.status === 'rejected' && (
                      <TouchableOpacity
                        style={styles.certVerifyBtn}
                        onPress={() => void handleVerifyDoc(doc.id, 'verified', item.id)}
                      >
                        <CheckCircle size={12} color={SUCCESS} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        <Text style={styles.userDate}>
          Joined {new Date(item.createdAt).toLocaleDateString('en-GB')}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Users size={22} color={BLUE} />
            <Text style={styles.headerTitle}>User Management</Text>
          </View>
          <Text style={styles.headerCount}>
            {usersQuery.data?.length ?? 0} users
          </Text>
        </View>
      </SafeAreaView>

      <View style={styles.filterBar}>
        <Filter size={14} color={TEXT_DIM} />
        {filters.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, roleFilter === f.key && styles.filterChipActive]}
            onPress={() => setRoleFilter(f.key)}
          >
            <Text style={[styles.filterChipText, roleFilter === f.key && styles.filterChipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Modal visible={!!viewingImage} transparent animationType="fade">
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 20 }}
          activeOpacity={1}
          onPress={() => setViewingImage(null)}
        >
          {viewingImage ? (
            <Image
              source={{ uri: viewingImage }}
              style={{ width: '100%', height: '70%', borderRadius: 16 }}
              resizeMode="contain"
            />
          ) : null}
          <Text style={{ color: '#FFF', marginTop: 16, fontSize: 15 }}>Tap to close</Text>
        </TouchableOpacity>
      </Modal>

      {usersQuery.isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={RED} />
        </View>
      ) : (
        <FlatList
          data={usersQuery.data ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderUser}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={usersQuery.isRefetching}
              onRefresh={() => usersQuery.refetch()}
              tintColor={RED}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Users size={40} color={TEXT_DIM} />
              <Text style={styles.emptyText}>No users found</Text>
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
  userCard: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
  },
  userTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SURFACE_2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userInitial: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: TEXT,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: TEXT,
  },
  userEmail: {
    fontSize: 13,
    color: TEXT_DIM,
    marginTop: 2,
  },
  userPhone: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 1,
  },
  userBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  userTags: {
    flexDirection: 'row',
    gap: 8,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '600' as const,
    textTransform: 'capitalize' as const,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activePill: {
    backgroundColor: SUCCESS_DIM,
  },
  suspendedPill: {
    backgroundColor: RED_DIM,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600' as const,
  },
  activeText: {
    color: SUCCESS,
  },
  suspendedText: {
    color: RED,
  },
  userActions: {
    flexDirection: 'row',
    gap: 8,
  },
  suspendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: RED_DIM,
  },
  suspendBtnText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: RED,
  },
  activateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: SUCCESS_DIM,
  },
  activateBtnText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: SUCCESS,
  },
  userDate: {
    fontSize: 11,
    color: TEXT_DIM,
  },
  availPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  availOnPill: {
    backgroundColor: TEAL_DIM,
  },
  availOffPill: {
    backgroundColor: SURFACE_2,
  },
  availText: {
    fontSize: 12,
    fontWeight: '600' as const,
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
  certsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: SURFACE_2,
    marginTop: 8,
  },
  certsToggleText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: AMBER,
    flex: 1,
  },
  certsSection: {
    backgroundColor: SURFACE_2,
    borderRadius: 10,
    padding: 12,
    marginTop: 6,
    marginBottom: 8,
    gap: 8,
  },
  noCertsText: {
    fontSize: 12,
    color: TEXT_DIM,
    fontStyle: 'italic' as const,
    textAlign: 'center' as const,
    paddingVertical: 8,
  },
  certItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  certStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  certName: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEXT,
  },
  certType: {
    fontSize: 11,
    color: TEXT_DIM,
    textTransform: 'capitalize' as const,
    marginTop: 1,
  },
  certStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  certStatusText: {
    fontSize: 10,
    fontWeight: '700' as const,
    textTransform: 'capitalize' as const,
  },
  certActions: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  certActionBtns: {
    flexDirection: 'row' as const,
    gap: 4,
  },
  certVerifyBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: SUCCESS_DIM,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  certRejectBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: RED_DIM,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
});
