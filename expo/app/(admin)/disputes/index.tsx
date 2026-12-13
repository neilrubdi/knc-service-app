import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Filter,
  Plus,
  CheckCircle,
  MessageSquare,
  X,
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
const SUCCESS = '#2ECC71';
const SUCCESS_DIM = 'rgba(46, 204, 113, 0.15)';

type StatusFilter = 'all' | 'open' | 'under_review' | 'resolved';

const statusColors: Record<string, { color: string; bg: string }> = {
  open: { color: RED, bg: RED_DIM },
  under_review: { color: AMBER, bg: AMBER_DIM },
  resolved: { color: SUCCESS, bg: SUCCESS_DIM },
};

export default function AdminDisputesPage() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [showResolveModal, setShowResolveModal] = useState<boolean>(false);
  const [selectedDisputeId, setSelectedDisputeId] = useState<string>('');
  const [newJobId, setNewJobId] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');
  const [resolveNote, setResolveNote] = useState<string>('');
  const utils = trpc.useUtils();

  const disputesQuery = trpc.admin.getDisputes.useQuery(
    { adminUserId: user?.id ?? '', status: statusFilter },
    { enabled: !!user?.id }
  );

  const createMutation = trpc.admin.createDispute.useMutation({
    onSuccess: () => {
      utils.admin.getDisputes.invalidate();
      utils.admin.getStats.invalidate();
      setShowCreateModal(false);
      setNewJobId('');
      setNewNotes('');
      Alert.alert('Success', 'Dispute created successfully');
    },
    onError: (err: any) => {
      Alert.alert('Error', err.message);
    },
  });

  const resolveMutation = trpc.admin.resolveDispute.useMutation({
    onSuccess: () => {
      utils.admin.getDisputes.invalidate();
      utils.admin.getStats.invalidate();
      setShowResolveModal(false);
      setResolveNote('');
      setSelectedDisputeId('');
      Alert.alert('Success', 'Dispute resolved');
    },
    onError: (err: any) => {
      Alert.alert('Error', err.message);
    },
  });

  const handleCreate = useCallback(() => {
    if (!newJobId.trim()) {
      Alert.alert('Required', 'Please enter a Job ID');
      return;
    }
    createMutation.mutate({
      adminUserId: user?.id ?? '',
      jobId: newJobId.trim(),
      adminNotes: newNotes.trim() || undefined,
    });
  }, [newJobId, newNotes, user?.id]);

  const handleResolve = useCallback(() => {
    if (!resolveNote.trim()) {
      Alert.alert('Required', 'Please enter a resolution note');
      return;
    }
    resolveMutation.mutate({
      adminUserId: user?.id ?? '',
      disputeId: selectedDisputeId,
      resolutionNote: resolveNote.trim(),
    });
  }, [resolveNote, selectedDisputeId, user?.id]);

  const filters: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'open', label: 'Open' },
    { key: 'under_review', label: 'Review' },
    { key: 'resolved', label: 'Resolved' },
  ];

  const renderDispute = ({ item }: { item: any }) => {
    const config = statusColors[item.status] ?? statusColors.open;

    return (
      <View style={styles.disputeCard}>
        <View style={styles.disputeHeader}>
          <View style={[styles.statusBadge, { backgroundColor: config.bg }]}>
            <Text style={[styles.statusBadgeText, { color: config.color }]}>
              {item.status.replace('_', ' ')}
            </Text>
          </View>
          <Text style={styles.disputeDate}>
            {new Date(item.createdAt).toLocaleDateString()}
          </Text>
        </View>

        <View style={styles.disputeBody}>
          <View style={styles.disputeRow}>
            <Text style={styles.disputeLabel}>Job ID:</Text>
            <Text style={styles.disputeValue}>{item.jobId}</Text>
          </View>
          <View style={styles.disputeRow}>
            <Text style={styles.disputeLabel}>Opened by:</Text>
            <Text style={styles.disputeValue}>{item.openedByName}</Text>
          </View>
          {!!item.adminNotes && (
            <View style={styles.notesBox}>
              <MessageSquare size={12} color={TEXT_DIM} />
              <Text style={styles.notesText}>{item.adminNotes}</Text>
            </View>
          )}
          {!!item.resolutionNote && (
            <View style={[styles.notesBox, { backgroundColor: SUCCESS_DIM }]}>
              <CheckCircle size={12} color={SUCCESS} />
              <Text style={[styles.notesText, { color: SUCCESS }]}>{item.resolutionNote}</Text>
            </View>
          )}
        </View>

        {item.status !== 'resolved' && (
          <TouchableOpacity
            style={styles.resolveBtn}
            onPress={() => {
              setSelectedDisputeId(item.id);
              setShowResolveModal(true);
            }}
          >
            <CheckCircle size={14} color={SUCCESS} />
            <Text style={styles.resolveBtnText}>Resolve</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <AlertTriangle size={22} color={AMBER} />
            <Text style={styles.headerTitle}>Disputes</Text>
          </View>
          <TouchableOpacity
            style={styles.createBtn}
            onPress={() => setShowCreateModal(true)}
          >
            <Plus size={16} color={TEXT} />
            <Text style={styles.createBtnText}>New</Text>
          </TouchableOpacity>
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

      {disputesQuery.isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={RED} />
        </View>
      ) : (
        <FlatList
          data={disputesQuery.data ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderDispute}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={disputesQuery.isRefetching}
              onRefresh={() => disputesQuery.refetch()}
              tintColor={RED}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <AlertTriangle size={40} color={TEXT_DIM} />
              <Text style={styles.emptyText}>No disputes found</Text>
            </View>
          }
        />
      )}

      <Modal visible={showCreateModal} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Open Dispute</Text>
              <TouchableOpacity onPress={() => setShowCreateModal(false)}>
                <X size={22} color={TEXT_DIM} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalLabel}>Job ID</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Enter job ID..."
              placeholderTextColor={TEXT_DIM}
              value={newJobId}
              onChangeText={setNewJobId}
            />

            <Text style={styles.modalLabel}>Admin Notes (optional)</Text>
            <TextInput
              style={[styles.modalInput, styles.modalTextArea]}
              placeholder="Internal notes..."
              placeholderTextColor={TEXT_DIM}
              value={newNotes}
              onChangeText={setNewNotes}
              multiline
              numberOfLines={4}
            />

            <TouchableOpacity
              style={styles.modalSubmitBtn}
              onPress={handleCreate}
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? (
                <ActivityIndicator color={TEXT} size="small" />
              ) : (
                <Text style={styles.modalSubmitText}>Create Dispute</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showResolveModal} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Resolve Dispute</Text>
              <TouchableOpacity onPress={() => setShowResolveModal(false)}>
                <X size={22} color={TEXT_DIM} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalLabel}>Resolution Note</Text>
            <TextInput
              style={[styles.modalInput, styles.modalTextArea]}
              placeholder="Describe the resolution..."
              placeholderTextColor={TEXT_DIM}
              value={resolveNote}
              onChangeText={setResolveNote}
              multiline
              numberOfLines={4}
            />

            <TouchableOpacity
              style={[styles.modalSubmitBtn, { backgroundColor: SUCCESS }]}
              onPress={handleResolve}
              disabled={resolveMutation.isPending}
            >
              {resolveMutation.isPending ? (
                <ActivityIndicator color={TEXT} size="small" />
              ) : (
                <Text style={styles.modalSubmitText}>Resolve</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: RED,
  },
  createBtnText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: TEXT,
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
  disputeCard: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
  },
  disputeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700' as const,
    textTransform: 'capitalize' as const,
  },
  disputeDate: {
    fontSize: 12,
    color: TEXT_DIM,
  },
  disputeBody: {
    gap: 6,
    marginBottom: 12,
  },
  disputeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  disputeLabel: {
    fontSize: 13,
    color: TEXT_DIM,
    fontWeight: '600' as const,
  },
  disputeValue: {
    fontSize: 13,
    color: TEXT,
    flex: 1,
  },
  notesBox: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: SURFACE_2,
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  notesText: {
    fontSize: 12,
    color: TEXT_DIM,
    flex: 1,
    lineHeight: 18,
  },
  resolveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: SUCCESS_DIM,
  },
  resolveBtnText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: SUCCESS,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: SURFACE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: TEXT,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEXT_DIM,
    marginBottom: 6,
    marginTop: 12,
  },
  modalInput: {
    backgroundColor: SURFACE_2,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: TEXT,
  },
  modalTextArea: {
    minHeight: 100,
    textAlignVertical: 'top' as const,
  },
  modalSubmitBtn: {
    backgroundColor: RED,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  modalSubmitText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: TEXT,
  },
});
