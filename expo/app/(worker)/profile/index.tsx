import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  User,
  Mail,
  Phone,
  LogOut,
  ChevronRight,
  Bell,
  FileText,
  HelpCircle,
  Shield,
  Star,
  X,
  Check,
  Award,
  Download,
  Lock,
  Camera,
  Image as ImageIcon,
} from 'lucide-react-native';
import { Image } from 'react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpc } from '@/lib/trpc';
import SupportChatbot from '@/components/SupportChatbot';

export default function WorkerProfileScreen() {
  const { user, logout, updateProfile } = useAuth();
  const router = useRouter();
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [editName, setEditName] = useState<string>(user?.name ?? '');
  const [editEmail, setEditEmail] = useState<string>(user?.email ?? '');
  const [editPhone, setEditPhone] = useState<string>(user?.phone ?? '');
  const [editAvatar, setEditAvatar] = useState<string>(user?.avatar ?? '');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showChatbot, setShowChatbot] = useState<boolean>(false);

  const jobsQuery = trpc.jobs.getWorkerJobs.useQuery(
    { workerId: user?.id ?? '' },
    { enabled: !!user?.id }
  );

  const unreadQuery = trpc.notifications.getUnreadCount.useQuery(
    { userId: user?.id ?? '' },
    { enabled: !!user?.id, refetchInterval: 30000, staleTime: 20000 }
  );

  const docsQuery = trpc.documents.getByUser.useQuery(
    { userId: user?.id ?? '' },
    { enabled: !!user?.id }
  );

  const avgRatingQuery = trpc.reviews.getWorkerAvgRating.useQuery(
    { workerId: user?.id ?? '' },
    { enabled: !!user?.id, refetchInterval: 60000, staleTime: 30000 }
  );

  const _workerReviewsQuery = trpc.reviews.getByWorker.useQuery(
    { workerId: user?.id ?? '' },
    { enabled: !!user?.id, refetchInterval: 60000, staleTime: 30000 }
  );

  const avgRating = avgRatingQuery.data?.avgRating ?? 0;
  const totalReviews = avgRatingQuery.data?.totalReviews ?? 0;

  const completedCount = (jobsQuery.data ?? []).filter((j: any) => j.status === 'completed').length;
  const totalCount = (jobsQuery.data ?? []).length;
  const unreadCount = unreadQuery.data?.count ?? 0;
  const docsCount = (docsQuery.data ?? []).length;
  const verifiedDocsCount = (docsQuery.data ?? []).filter((d: any) => d.status === 'verified').length;

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/');
        },
      },
    ]);
  };

  const openEditModal = useCallback(() => {
    setEditName(user?.name ?? '');
    setEditEmail(user?.email ?? '');
    setEditPhone(user?.phone ?? '');
    setEditAvatar(user?.avatar ?? '');
    setShowEditModal(true);
  }, [user]);

  const pickImageFromGallery = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.base64) {
          const dataUri = `data:image/jpeg;base64,${asset.base64}`;
          setEditAvatar(dataUri);
        } else {
          setEditAvatar(asset.uri);
        }
        console.log('[WorkerProfile] Image picked from gallery');
      }
    } catch (err: any) {
      console.error('[WorkerProfile] Gallery picker error:', err?.message);
      Alert.alert('Error', 'Failed to pick image from gallery.');
    }
  }, []);

  const takePhoto = useCallback(async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Camera permission is needed to take a photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.base64) {
          const dataUri = `data:image/jpeg;base64,${asset.base64}`;
          setEditAvatar(dataUri);
        } else {
          setEditAvatar(asset.uri);
        }
        console.log('[WorkerProfile] Photo taken with camera');
      }
    } catch (err: any) {
      console.error('[WorkerProfile] Camera error:', err?.message);
      Alert.alert('Error', 'Failed to take photo.');
    }
  }, []);



  const handleSaveProfile = useCallback(async () => {
    if (!editName.trim()) {
      Alert.alert('Required', 'Name cannot be empty.');
      return;
    }
    if (!editEmail.trim()) {
      Alert.alert('Required', 'Email cannot be empty.');
      return;
    }
    setIsSaving(true);
    try {
      await updateProfile({
        name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        avatar: editAvatar.trim() || undefined,
      });
      setShowEditModal(false);
      Alert.alert('Success', 'Profile updated successfully.');
      console.log('[WorkerProfile] Profile updated');
    } catch (err: any) {
      console.error('[WorkerProfile] Update error:', err?.message);
      Alert.alert('Error', 'Failed to update profile. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }, [editName, editEmail, editPhone, editAvatar, updateProfile]);

  const initials = user?.name
    ?.split(' ')
    .map((n) => n.charAt(0))
    .join('')
    .toUpperCase() ?? 'W';

  const menuItems = [
    {
      icon: Bell,
      label: 'Notifications',
      subtitle: unreadCount > 0 ? `${unreadCount} unread` : 'No new alerts',
      badge: unreadCount,
      onPress: () => router.push('/(worker)/profile/notifications' as any),
    },
    {
      icon: FileText,
      label: 'Completed Jobs',
      subtitle: `${completedCount} jobs completed`,
      onPress: () => router.push('/(worker)/profile/completed-jobs' as any),
    },
    {
      icon: Award,
      label: 'Qualifications & Certs',
      subtitle: docsCount > 0 ? `${docsCount} docs (${verifiedDocsCount} verified)` : 'Add your documents',
      onPress: () => router.push('/(worker)/profile/documents' as any),
    },
    {
      icon: Download,
      label: 'Worksheet',
      subtitle: 'Download work summary',
      onPress: () => router.push('/(worker)/profile/worksheet' as any),
    },
    {
      icon: HelpCircle,
      label: 'Help & Support',
      subtitle: 'Chat with our assistant',
      onPress: () => setShowChatbot(true),
    },
    {
      icon: Shield,
      label: 'Privacy & Terms',
      subtitle: 'GDPR & legal info',
      onPress: () => {
        Alert.alert(
          'Privacy & GDPR',
          'KNC Solutions is committed to protecting your personal data under GDPR.\n\n• Your job data is only visible to you and the assigned admin\n• Customer details are shared only for assigned jobs\n• You can request data deletion at any time\n• All data is stored securely with encryption\n\nFor data requests, email info@kncsolutions.co.uk.',
          [{ text: 'Close' }]
        );
      },
    },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle}>Profile</Text>
            {unreadCount > 0 && (
              <TouchableOpacity
                style={styles.notifBtn}
                onPress={() => router.push('/(worker)/profile/notifications' as any)}
              >
                <Bell size={20} color={Colors.accent} />
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{unreadCount}</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileCard}>
          <TouchableOpacity style={styles.avatarWrap} onPress={openEditModal} activeOpacity={0.8}>
            {user?.avatar ? (
              <Image source={{ uri: user.avatar }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
            <View style={styles.cameraOverlay}>
              <Camera size={14} color={Colors.white} />
            </View>
          </TouchableOpacity>
          <Text style={styles.userName}>{user?.name ?? 'Worker'}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>Tradesperson</Text>
          </View>

          <View style={styles.ratingRow}>
            <Star size={16} color={Colors.accent} fill={Colors.accent} />
            <Text style={styles.ratingText}>{avgRating > 0 ? avgRating.toFixed(1) : 'N/A'}</Text>
            <Text style={styles.ratingCount}>({totalReviews} reviews · {completedCount} completed)</Text>
          </View>

          <View style={styles.contactInfo}>
            <View style={styles.contactRow}>
              <Mail size={16} color={Colors.gray400} />
              <Text style={styles.contactText}>{user?.email ?? ''}</Text>
            </View>
            <View style={styles.contactRow}>
              <Phone size={16} color={Colors.gray400} />
              <Text style={styles.contactText}>{user?.phone || 'No phone set'}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.editBtn} onPress={openEditModal} testID="edit-profile-btn">
            <Text style={styles.editBtnText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{totalCount}</Text>
            <Text style={styles.statLabel}>Total Jobs</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{completedCount}</Text>
            <Text style={styles.statLabel}>Completed</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{docsCount}</Text>
            <Text style={styles.statLabel}>Documents</Text>
          </View>
        </View>

        <View style={styles.gdprBanner}>
          <Lock size={14} color={Colors.info} />
          <Text style={styles.gdprText}>Your data is GDPR protected. Jobs are only visible to you.</Text>
        </View>

        <View style={styles.menuSection}>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={styles.menuItem}
              activeOpacity={0.7}
              onPress={item.onPress}
            >
              <View style={styles.menuIconWrap}>
                <item.icon size={20} color={Colors.accent} />
              </View>
              <View style={styles.menuContent}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.subtitle}</Text>
              </View>
              {'badge' in item && typeof item.badge === 'number' && item.badge > 0 && (
                <View style={styles.menuBadge}>
                  <Text style={styles.menuBadgeText}>{item.badge}</Text>
                </View>
              )}
              <ChevronRight size={18} color={Colors.gray300} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <LogOut size={20} color={Colors.danger} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>

      <SupportChatbot
        visible={showChatbot}
        onClose={() => setShowChatbot(false)}
        userName={user?.name?.split(' ')[0]}
      />

      <Modal visible={showEditModal} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <X size={22} color={Colors.gray500} />
              </TouchableOpacity>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Full Name</Text>
              <View style={styles.inputWrap}>
                <User size={16} color={Colors.gray400} />
                <TextInput
                  style={styles.fieldInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Your name"
                  placeholderTextColor={Colors.gray300}
                  testID="edit-name"
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Email</Text>
              <View style={styles.inputWrap}>
                <Mail size={16} color={Colors.gray400} />
                <TextInput
                  style={styles.fieldInput}
                  value={editEmail}
                  onChangeText={setEditEmail}
                  placeholder="your@email.com"
                  placeholderTextColor={Colors.gray300}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  testID="edit-email"
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Phone</Text>
              <View style={styles.inputWrap}>
                <Phone size={16} color={Colors.gray400} />
                <TextInput
                  style={styles.fieldInput}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="+44 7700 900000"
                  placeholderTextColor={Colors.gray300}
                  keyboardType="phone-pad"
                  testID="edit-phone"
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Profile Picture</Text>
              <View style={styles.avatarPickerRow}>
                {editAvatar ? (
                  <Image source={{ uri: editAvatar }} style={styles.avatarPreview} />
                ) : (
                  <View style={styles.avatarPreviewPlaceholder}>
                    <User size={28} color={Colors.gray300} />
                  </View>
                )}
                <View style={styles.avatarPickerBtns}>
                  <TouchableOpacity
                    style={styles.avatarPickerBtn}
                    onPress={pickImageFromGallery}
                    testID="pick-gallery-btn"
                  >
                    <ImageIcon size={16} color={Colors.accent} />
                    <Text style={styles.avatarPickerBtnText}>Gallery</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.avatarPickerBtn}
                    onPress={takePhoto}
                    testID="take-photo-btn"
                  >
                    <Camera size={16} color={Colors.accent} />
                    <Text style={styles.avatarPickerBtnText}>Camera</Text>
                  </TouchableOpacity>
                  {editAvatar ? (
                    <TouchableOpacity
                      style={[styles.avatarPickerBtn, styles.avatarRemoveBtn]}
                      onPress={() => setEditAvatar('')}
                    >
                      <X size={16} color={Colors.danger} />
                      <Text style={[styles.avatarPickerBtnText, { color: Colors.danger }]}>Remove</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, isSaving && styles.saveBtnDisabled]}
              onPress={handleSaveProfile}
              disabled={isSaving}
              testID="save-profile-btn"
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <Check size={18} color={Colors.white} />
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                </>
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
    backgroundColor: Colors.gray50,
  },
  headerBg: {
    backgroundColor: Colors.primaryDark,
    paddingBottom: 20,
    paddingHorizontal: 22,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  notifBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(232, 168, 56, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: Colors.danger,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifBadgeText: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  profileCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray100,
    marginBottom: 16,
  },
  avatarWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: Colors.primaryDark,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatarText: {
    fontSize: 26,
    fontWeight: '800' as const,
    color: Colors.accent,
  },
  userName: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 8,
  },
  roleBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
    marginBottom: 12,
  },
  roleText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 18,
  },
  ratingText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  ratingCount: {
    fontSize: 13,
    color: Colors.gray400,
  },
  contactInfo: {
    gap: 8,
    width: '100%',
    marginBottom: 18,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
  },
  contactText: {
    fontSize: 14,
    color: Colors.gray600,
  },
  editBtn: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 28,
    paddingVertical: 10,
  },
  editBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  statNum: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: Colors.accent,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.gray500,
    marginTop: 4,
    fontWeight: '600' as const,
  },
  gdprBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.infoLight,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  gdprText: {
    fontSize: 12,
    color: Colors.info,
    fontWeight: '500' as const,
    flex: 1,
  },
  menuSection: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.gray100,
    overflow: 'hidden',
    marginBottom: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(232,168,56,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  menuContent: {
    flex: 1,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.gray800,
  },
  menuSub: {
    fontSize: 12,
    color: Colors.gray400,
    marginTop: 2,
  },
  menuBadge: {
    backgroundColor: Colors.danger,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginRight: 8,
  },
  menuBadgeText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.dangerLight,
    borderRadius: 14,
    paddingVertical: 16,
    gap: 10,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.danger,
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
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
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
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  fieldInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.gray800,
    padding: 0,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 8,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  avatarImage: {
    width: 72,
    height: 72,
    borderRadius: 22,
  },
  cameraOverlay: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2.5,
    borderColor: Colors.white,
  },
  avatarPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarPreview: {
    width: 64,
    height: 64,
    borderRadius: 18,
  },
  avatarPreviewPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: Colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarPickerBtns: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  avatarPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(232,168,56,0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  avatarPickerBtnText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  avatarRemoveBtn: {
    backgroundColor: Colors.dangerLight,
  },
});
