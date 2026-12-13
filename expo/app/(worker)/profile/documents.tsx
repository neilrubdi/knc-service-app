import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  FileText,
  Plus,
  Shield,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  X,
  Award,
  Zap,
  HardHat,
  Heart,
  Trash2,
  Camera,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpc } from '@/lib/trpc';
import { showImagePickerOptions, PickedImage } from '@/utils/imagePicker';

const DOC_TYPES = [
  { key: 'gas_safe', label: 'Gas Safe Certificate', icon: Zap },
  { key: 'electrical_cert', label: 'Electrical Certificate', icon: Zap },
  { key: 'cscs_card', label: 'CSCS Card', icon: HardHat },
  { key: 'public_liability', label: 'Public Liability Insurance', icon: Shield },
  { key: 'professional_indemnity', label: 'Professional Indemnity', icon: Shield },
  { key: 'trade_qualification', label: 'Trade Qualification', icon: Award },
  { key: 'dbs_check', label: 'DBS Check', icon: CheckCircle2 },
  { key: 'first_aid', label: 'First Aid Certificate', icon: Heart },
  { key: 'asbestos_awareness', label: 'Asbestos Awareness', icon: AlertTriangle },
  { key: 'other', label: 'Other', icon: FileText },
] as const;

type DocType = typeof DOC_TYPES[number]['key'];

export default function WorkerDocumentsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const utils = trpc.useUtils();

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [docName, setDocName] = useState<string>('');
  const [docType, setDocType] = useState<DocType>('trade_qualification');
  const [docDescription, setDocDescription] = useState<string>('');
  const [docExpiry, setDocExpiry] = useState<string>('');
  const [docImageData, setDocImageData] = useState<string>('');
  const [showTypePicker, setShowTypePicker] = useState<boolean>(false);

  const docsQuery = trpc.documents.getByUser.useQuery(
    { userId: user?.id ?? '' },
    { enabled: !!user?.id }
  );

  const createMutation = trpc.documents.create.useMutation({
    onSuccess: () => {
      utils.documents.getByUser.invalidate();
      setShowAddModal(false);
      resetForm();
      Alert.alert('Success', 'Document submitted for verification.');
    },
    onError: (err: any) => {
      Alert.alert('Error', err.message || 'Failed to add document.');
    },
  });

  const deleteMutation = trpc.documents.delete.useMutation({
    onSuccess: () => {
      utils.documents.getByUser.invalidate();
    },
  });

  const resetForm = useCallback(() => {
    setDocName('');
    setDocType('trade_qualification');
    setDocDescription('');
    setDocExpiry('');
    setDocImageData('');
  }, []);

  const handleAdd = useCallback(() => {
    if (!docName.trim()) {
      Alert.alert('Required', 'Please enter a document name.');
      return;
    }
    if (!user?.id) return;

    if (!docImageData) {
      Alert.alert('Required', 'Please upload an image of your certificate.');
      return;
    }

    createMutation.mutate({
      userId: user.id,
      name: docName.trim(),
      type: docType,
      description: docDescription.trim() || undefined,
      expiryDate: docExpiry.trim() || undefined,
      imageData: docImageData || undefined,
    });
  }, [docName, docType, docDescription, docExpiry, docImageData, user?.id, createMutation]);

  const handleDelete = useCallback((docId: string, name: string) => {
    Alert.alert('Delete Document', `Remove "${name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (user?.id) {
            deleteMutation.mutate({ documentId: docId, userId: user.id });
          }
        },
      },
    ]);
  }, [user?.id, deleteMutation]);

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'verified': return { color: Colors.success, bg: Colors.successLight, label: 'Verified', Icon: CheckCircle2 };
      case 'rejected': return { color: Colors.danger, bg: Colors.dangerLight, label: 'Rejected', Icon: XCircle };
      case 'expired': return { color: '#F59E0B', bg: '#FEF3C7', label: 'Expired', Icon: AlertTriangle };
      default: return { color: Colors.accent, bg: Colors.accent + '18', label: 'Pending Review', Icon: Clock };
    }
  };

  const getDocTypeLabel = (type: string) => {
    return DOC_TYPES.find((d) => d.key === type)?.label ?? type;
  };

  const getDocTypeIcon = (type: string) => {
    return DOC_TYPES.find((d) => d.key === type)?.icon ?? FileText;
  };

  const renderDocument = ({ item }: { item: any }) => {
    const statusConfig = getStatusConfig(item.status);
    const Icon = getDocTypeIcon(item.type);

    return (
      <View style={styles.docCard}>
        <View style={styles.docTop}>
          <View style={styles.docIconWrap}>
            <Icon size={20} color={Colors.primary} />
          </View>
          <View style={styles.docInfo}>
            <Text style={styles.docName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.docType}>{getDocTypeLabel(item.type)}</Text>
          </View>
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => handleDelete(item.id, item.name)}
          >
            <Trash2 size={16} color={Colors.danger} />
          </TouchableOpacity>
        </View>

        {item.imageData ? (
          <Image source={{ uri: item.imageData }} style={styles.docImage} resizeMode="cover" />
        ) : null}

        {item.description ? (
          <Text style={styles.docDesc} numberOfLines={2}>{item.description}</Text>
        ) : null}

        <View style={styles.docBottom}>
          <View style={[styles.statusPill, { backgroundColor: statusConfig.bg }]}>
            <statusConfig.Icon size={12} color={statusConfig.color} />
            <Text style={[styles.statusText, { color: statusConfig.color }]}>{statusConfig.label}</Text>
          </View>
          {item.expiryDate ? (
            <Text style={styles.expiryText}>Expires: {item.expiryDate}</Text>
          ) : null}
        </View>

        <Text style={styles.docDate}>
          Added {new Date(item.createdAt).toLocaleDateString()}
        </Text>
      </View>
    );
  };

  const selectedTypeLabel = DOC_TYPES.find((d) => d.key === docType)?.label ?? '';

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <ArrowLeft size={22} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>My Documents</Text>
            <TouchableOpacity
              onPress={() => setShowAddModal(true)}
              style={styles.addBtn}
              testID="add-document-btn"
            >
              <Plus size={20} color={Colors.accent} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>

      <View style={styles.infoBanner}>
        <Shield size={16} color={Colors.info} />
        <Text style={styles.infoBannerText}>
          Upload your trade qualifications and certificates for verification
        </Text>
      </View>

      {docsQuery.isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={docsQuery.data ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderDocument}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={docsQuery.isRefetching}
              onRefresh={() => docsQuery.refetch()}
              tintColor={Colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <FileText size={48} color={Colors.gray300} />
              <Text style={styles.emptyTitle}>No documents uploaded</Text>
              <Text style={styles.emptySubtitle}>
                Add your trade qualifications, certificates, and insurance documents
              </Text>
              <TouchableOpacity
                style={styles.emptyAddBtn}
                onPress={() => setShowAddModal(true)}
              >
                <Plus size={18} color={Colors.white} />
                <Text style={styles.emptyAddBtnText}>Add Document</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      <Modal visible={showAddModal} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Document</Text>
              <TouchableOpacity onPress={() => { setShowAddModal(false); resetForm(); }}>
                <X size={22} color={Colors.gray500} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Document Name *</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={docName}
                  onChangeText={setDocName}
                  placeholder="e.g. Gas Safe Certificate #12345"
                  placeholderTextColor={Colors.gray300}
                  testID="doc-name-input"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Document Type *</Text>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  onPress={() => setShowTypePicker(!showTypePicker)}
                >
                  <Text style={styles.pickerBtnText}>{selectedTypeLabel}</Text>
                </TouchableOpacity>
                {showTypePicker && (
                  <View style={styles.typeList}>
                    {DOC_TYPES.map((dt) => (
                      <TouchableOpacity
                        key={dt.key}
                        style={[styles.typeItem, docType === dt.key && styles.typeItemActive]}
                        onPress={() => { setDocType(dt.key); setShowTypePicker(false); }}
                      >
                        <dt.icon size={16} color={docType === dt.key ? Colors.accent : Colors.gray500} />
                        <Text style={[styles.typeItemText, docType === dt.key && styles.typeItemTextActive]}>
                          {dt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Description</Text>
                <TextInput
                  style={[styles.fieldInput, styles.fieldInputMulti]}
                  value={docDescription}
                  onChangeText={setDocDescription}
                  placeholder="Certificate number, issuing body, etc."
                  placeholderTextColor={Colors.gray300}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Expiry Date</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={docExpiry}
                  onChangeText={setDocExpiry}
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={Colors.gray300}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Certificate Image *</Text>
                {docImageData ? (
                  <View style={styles.imagePreviewWrap}>
                    <Image source={{ uri: docImageData }} style={styles.imagePreview} resizeMode="cover" />
                    <TouchableOpacity
                      style={styles.imageRemoveBtn}
                      onPress={() => setDocImageData('')}
                    >
                      <X size={16} color={Colors.white} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.imageChangeBtn}
                      onPress={() => {
                        showImagePickerOptions((img: PickedImage) => {
                          setDocImageData(img.base64);
                          console.log('[Documents] Certificate image changed, size:', Math.round(img.base64.length / 1024), 'KB');
                        });
                      }}
                    >
                      <Camera size={14} color={Colors.white} />
                      <Text style={styles.imageChangeBtnText}>Change</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.imageUploadBtn}
                    onPress={() => {
                      showImagePickerOptions((img: PickedImage) => {
                        setDocImageData(img.base64);
                        console.log('[Documents] Certificate image picked, size:', Math.round(img.base64.length / 1024), 'KB');
                      });
                    }}
                    testID="upload-cert-image-btn"
                  >
                    <Camera size={24} color={Colors.primary} />
                    <Text style={styles.imageUploadText}>Take Photo or Choose from Gallery</Text>
                    <Text style={styles.imageUploadHint}>Upload an image of your certificate</Text>
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, createMutation.isPending && styles.submitBtnDisabled]}
                onPress={handleAdd}
                disabled={createMutation.isPending}
                testID="submit-document-btn"
              >
                {createMutation.isPending ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <>
                    <Plus size={18} color={Colors.white} />
                    <Text style={styles.submitBtnText}>Submit Document</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(232, 168, 56, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: Colors.infoLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.info + '20',
  },
  infoBannerText: {
    fontSize: 13,
    color: Colors.info,
    fontWeight: '500' as const,
    flex: 1,
  },
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  docCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  docTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  docIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.primary + '0D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  docInfo: {
    flex: 1,
  },
  docName: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.gray800,
  },
  docType: {
    fontSize: 12,
    color: Colors.gray500,
    marginTop: 2,
  },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.dangerLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  docDesc: {
    fontSize: 13,
    color: Colors.gray500,
    marginBottom: 10,
    lineHeight: 18,
  },
  docBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600' as const,
  },
  expiryText: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  docDate: {
    fontSize: 11,
    color: Colors.gray400,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 60,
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
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 16,
  },
  emptyAddBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    maxHeight: '85%',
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
    color: Colors.primary,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray500,
    marginBottom: 6,
  },
  fieldInput: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.gray800,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  fieldInputMulti: {
    minHeight: 80,
    textAlignVertical: 'top' as const,
  },
  pickerBtn: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  pickerBtnText: {
    fontSize: 15,
    color: Colors.gray700,
  },
  typeList: {
    marginTop: 8,
    backgroundColor: Colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
    maxHeight: 200,
  },
  typeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray50,
  },
  typeItemActive: {
    backgroundColor: Colors.accent + '10',
  },
  typeItemText: {
    fontSize: 14,
    color: Colors.gray600,
  },
  typeItemTextActive: {
    color: Colors.accent,
    fontWeight: '600' as const,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 8,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  docImage: {
    width: '100%',
    height: 140,
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: Colors.gray100,
  },
  imagePreviewWrap: {
    position: 'relative' as const,
    borderRadius: 12,
    overflow: 'hidden',
  },
  imagePreview: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    backgroundColor: Colors.gray100,
  },
  imageRemoveBtn: {
    position: 'absolute' as const,
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  imageChangeBtn: {
    position: 'absolute' as const,
    bottom: 8,
    right: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  imageChangeBtnText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  imageUploadBtn: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingVertical: 28,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed' as const,
    borderColor: Colors.primary + '40',
    backgroundColor: Colors.primary + '08',
    gap: 8,
  },
  imageUploadText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  imageUploadHint: {
    fontSize: 12,
    color: Colors.gray400,
  },
});
