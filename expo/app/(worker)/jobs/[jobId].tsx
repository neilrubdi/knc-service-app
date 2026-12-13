import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Animated,
  Alert,
  Linking,
  Platform,
  TextInput,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Phone,
  Mail,
  MessageSquare,
  MapPin,
  Clock,
  Building2,
  Key,
  Car,
  FileText,
  Camera,
  Upload,
  CheckCircle2,
  XCircle,
  Play,
  Pause,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  User,
  Image as ImageIcon,
  Video,
  Receipt,
  Navigation,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { workerJobs } from '@/mocks/bookings';
import { JobStatus, EvidenceItem, Job } from '@/types';
import { useJobSync } from '@/contexts/JobSyncContext';
import { useAuth } from '@/contexts/AuthContext';
import { trpcClient } from '@/lib/trpc';
import { showImagePickerOptions, PickedImage } from '@/utils/imagePicker';

export default function JobDetailScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const { publishUpdate, createdJobs } = useJobSync();
  const { user } = useAuth();
  const [showDisputeModal, setShowDisputeModal] = useState<boolean>(false);
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [isSubmittingDispute, setIsSubmittingDispute] = useState<boolean>(false);
  const [isAccepting, setIsAccepting] = useState<boolean>(false);
  const [deadlineTimeLeft, setDeadlineTimeLeft] = useState<number | null>(null);

  const mockJob = workerJobs.find((j) => j.id === jobId);
  const syncJob = createdJobs.find((j) => j.id === jobId);

  const [dbJob, setDbJob] = useState<Job | null>(null);
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(!mockJob && !syncJob);
  const [displayJobId, setDisplayJobId] = useState<string>('');

  const [dbAcceptanceDeadline, setDbAcceptanceDeadline] = useState<string | null>(null);

  useEffect(() => {
    if (mockJob || syncJob) {
      console.log('[JobDetail] Found job locally:', jobId);
      return;
    }
    let cancelled = false;
    const fetchJob = async () => {
      try {
        console.log('[JobDetail] Fetching job from DB:', jobId);
        const result = await trpcClient.jobs.getById.query({ jobId: jobId ?? '' });
        if (!cancelled && result) {
          console.log('[JobDetail] Got job from DB:', result.id, result.service);
          setDisplayJobId(result.displayId || result.id || '');
          setDbAcceptanceDeadline((result as any).acceptanceDeadline ?? null);
          const mapped: Job = {
            id: result.id,
            customerId: result.customerId,
            customerName: result.customerName,
            customerPhone: result.customerPhone,
            service: result.service,
            description: result.description,
            status: result.status as JobStatus,
            date: result.date,
            time: result.time,
            address: result.address,
            workerId: result.workerId,
            workerName: result.workerName,
            priority: result.priority as Job['priority'],
            estimatedDuration: result.estimatedDuration,
            notes: result.notes,
            propertyDetails: result.propertyType ? {
              type: result.propertyType as 'residential' | 'commercial' | 'retail' | 'office' | 'warehouse',
              name: result.propertyName || undefined,
            } : undefined,
            customerContact: {
              name: result.customerName,
              phone: result.customerPhone,
              email: result.customerEmail || undefined,
            },
            accessNotes: result.accessNotes || undefined,
            workInstructions: Array.isArray(result.workInstructions) && result.workInstructions.length > 0 ? result.workInstructions : undefined,
            timeline: [{
              id: 'db-t1',
              timestamp: typeof result.createdAt === 'string' && result.createdAt.length >= 16
                ? result.createdAt.slice(0, 16).replace('T', ' ')
                : new Date().toISOString().slice(0, 16).replace('T', ' '),
              event: 'Job created',
              actor: 'Admin',
            }],
            evidence: Array.isArray(result.evidence) ? (result.evidence as EvidenceItem[]) : [],
          };
          setDbJob(mapped);
        } else if (!cancelled && !result) {
          console.log('[JobDetail] Job not found in DB:', jobId);
        }
      } catch (err: any) {
        console.error('[JobDetail] Failed to fetch job:', err?.message);
      } finally {
        if (!cancelled) setIsLoadingDb(false);
      }
    };
    void fetchJob();
    return () => { cancelled = true; };
  }, [jobId, mockJob, syncJob]);

  const job = mockJob ?? syncJob ?? dbJob;

  const [currentStatus, setCurrentStatus] = useState<JobStatus>(job?.status ?? 'pending');
  const [completionNotes, setCompletionNotes] = useState<string>('');
  const [showNotesModal, setShowNotesModal] = useState<boolean>(false);
  const [evidence, setEvidence] = useState<EvidenceItem[]>(job?.evidence ?? []);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    property: true,
    contact: true,
    access: false,
    instructions: true,
    timeline: false,
    evidence: true,
  });

  useEffect(() => {
    if (job) {
      setCurrentStatus(job.status);
      setEvidence(job.evidence ?? []);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);

  useEffect(() => {
    if (!dbAcceptanceDeadline || currentStatus !== 'pending') {
      setDeadlineTimeLeft(null);
      return;
    }
    const deadline = new Date(dbAcceptanceDeadline).getTime();
    const tick = () => {
      const now = Date.now();
      const remaining = Math.max(0, Math.floor((deadline - now) / 1000));
      setDeadlineTimeLeft(remaining);
      if (remaining <= 0) {
        setDeadlineTimeLeft(0);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [dbAcceptanceDeadline, currentStatus]);

  const statusPulse = useRef(new Animated.Value(1)).current;

  const toggleSection = useCallback((section: string) => {
    setExpandedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  }, []);

  const animateStatusChange = useCallback(() => {
    Animated.sequence([
      Animated.timing(statusPulse, { toValue: 1.05, duration: 150, useNativeDriver: true }),
      Animated.timing(statusPulse, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  }, [statusPulse]);

  const syncJobToCustomer = useCallback((status: JobStatus, evidenceList: EvidenceItem[], notes?: string) => {
    if (!job) return;
    const statusToProgress: Record<JobStatus, number> = {
      pending: 5,
      confirmed: 15,
      in_progress: 50,
      waiting_parts: 40,
      completed: 100,
      cancelled: 0,
      rejected: 0,
      paused: 35,
    };
    const statusToEta: Record<JobStatus, string> = {
      pending: 'Awaiting acceptance',
      confirmed: 'Scheduled',
      in_progress: 'Worker on site',
      waiting_parts: 'Paused — waiting for parts',
      completed: 'Job completed',
      cancelled: 'Cancelled',
      rejected: 'Rejected',
      paused: 'Job paused by admin',
    };
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toISOString().split('T')[0];
    const buildTimeline = () => {
      type SyncTimelineItem = { id: string; timestamp: string; event: string; actor: string; note?: string; status: 'completed' | 'current' | 'upcoming' };
      const base: SyncTimelineItem[] = (job.timeline ?? []).map((t) => ({
        id: t.id,
        timestamp: t.timestamp,
        event: t.event,
        actor: t.actor,
        note: t.note,
        status: 'completed' as const,
      }));
      if (status === 'in_progress') {
        base.push({ id: `sync-${Date.now()}`, timestamp: `${dateStr} ${timeStr}`, event: 'Work in progress', actor: job.workerName ?? 'Worker', status: 'current' as const, note: undefined });
        base.push({ id: `sync-upcoming-1`, timestamp: '', event: 'Work completed', actor: '', status: 'upcoming' as const, note: undefined });
        base.push({ id: `sync-upcoming-2`, timestamp: '', event: 'Final inspection & sign-off', actor: '', status: 'upcoming' as const, note: undefined });
      } else if (status === 'completed') {
        base.push({ id: `sync-done-${Date.now()}`, timestamp: `${dateStr} ${timeStr}`, event: 'Work completed', actor: job.workerName ?? 'Worker', note: notes ?? undefined, status: 'completed' as const });
        base.push({ id: `sync-signoff`, timestamp: '', event: 'Final inspection & sign-off', actor: '', status: 'current' as const, note: undefined });
      } else if (status === 'confirmed') {
        base.push({ id: `sync-conf-${Date.now()}`, timestamp: `${dateStr} ${timeStr}`, event: 'Job accepted by worker', actor: job.workerName ?? 'Worker', status: 'completed' as const, note: undefined });
        base.push({ id: `sync-upcoming-route`, timestamp: '', event: 'Worker en route', actor: '', status: 'upcoming' as const, note: undefined });
      } else if (status === 'waiting_parts') {
        base.push({ id: `sync-parts-${Date.now()}`, timestamp: `${dateStr} ${timeStr}`, event: 'Waiting for parts', actor: job.workerName ?? 'Worker', status: 'current' as const, note: 'Parts required to continue work' });
      }
      return base;
    };
    publishUpdate(job.id, {
      status,
      evidence: evidenceList,
      completionNotes: notes,
      progressPercent: statusToProgress[status],
      eta: statusToEta[status],
      lastUpdateLabel: 'Just now',
      timeline: buildTimeline(),
    });
    console.log('[JobSync] Published update for job:', job.id, 'status:', status);
  }, [job, publishUpdate]);

  const syncStatusToDb = useCallback(async (jobIdVal: string, newStatus: JobStatus, notes?: string, evidenceList?: EvidenceItem[]) => {
    try {
      console.log('[JobDetail] Syncing status to DB:', jobIdVal, newStatus);
      await trpcClient.jobs.updateStatus.mutate({
        jobId: jobIdVal,
        status: newStatus,
        completionNotes: notes,
        evidence: evidenceList as any,
      });
      console.log('[JobDetail] DB status synced successfully');
    } catch (err: any) {
      console.error('[JobDetail] Failed to sync status to DB:', err?.message);
    }
  }, []);

  const handleStatusChange = useCallback((newStatus: JobStatus) => {
    if (newStatus === 'completed') {
      setShowNotesModal(true);
      return;
    }
    if (newStatus === 'rejected') {
      Alert.alert(
        'Reject Job',
        'Are you sure you want to reject this job? This cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Reject',
            style: 'destructive',
            onPress: () => {
              setCurrentStatus(newStatus);
              animateStatusChange();
              syncJobToCustomer(newStatus, evidence);
              if (job) void syncStatusToDb(job.id, newStatus);
              console.log('Job status updated to:', newStatus);
            },
          },
        ]
      );
      return;
    }
    setCurrentStatus(newStatus);
    animateStatusChange();
    syncJobToCustomer(newStatus, evidence);
    if (job) void syncStatusToDb(job.id, newStatus);
    console.log('Job status updated to:', newStatus);
  }, [animateStatusChange, evidence, syncJobToCustomer, job, syncStatusToDb]);

  const handleCompleteJob = useCallback(() => {
    setCurrentStatus('completed');
    setShowNotesModal(false);
    animateStatusChange();
    syncJobToCustomer('completed', evidence, completionNotes);
    if (job) void syncStatusToDb(job.id, 'completed', completionNotes, evidence);
    console.log('Job completed with notes:', completionNotes);
  }, [completionNotes, animateStatusChange, evidence, syncJobToCustomer, job, syncStatusToDb]);

  const handleCall = useCallback((phone: string) => {
    const url = Platform.OS === 'web' ? `tel:${phone}` : `tel:${phone}`;
    void Linking.openURL(url).catch(() => Alert.alert('Error', 'Unable to make a call'));
  }, []);

  const handleEmail = useCallback((email: string) => {
    void Linking.openURL(`mailto:${email}`).catch(() => Alert.alert('Error', 'Unable to open email'));
  }, []);

  const handleText = useCallback((phone: string) => {
    const url = Platform.OS === 'ios' ? `sms:${phone}` : `sms:${phone}`;
    Linking.openURL(url).catch(() => Alert.alert('Error', 'Unable to send text'));
  }, []);

  const handleAddEvidence = useCallback((type: EvidenceItem['type']) => {
    showImagePickerOptions((image: PickedImage) => {
      const newEvidence: EvidenceItem = {
        id: `e-${Date.now()}`,
        type,
        uri: image.base64,
        caption: `${type.replace('_', ' ')} - ${new Date().toLocaleTimeString()}`,
        timestamp: new Date().toISOString(),
      };
      setEvidence((prev) => {
        const updated = [...prev, newEvidence];
        syncJobToCustomer(currentStatus, updated);
        if (job) {
          void syncStatusToDb(job.id, currentStatus, undefined, updated);
        }
        return updated;
      });
      console.log('Evidence added:', type, 'image size:', Math.round(image.base64.length / 1024), 'KB');
      Alert.alert('Success', `${type.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())} uploaded successfully`);
    });
  }, [syncJobToCustomer, currentStatus, job, syncStatusToDb]);

  const handleAcceptJob = useCallback(async () => {
    if (!job || !user?.id) return;
    setIsAccepting(true);
    try {
      console.log('[JobDetail] Accepting job:', job.id);
      const result = await trpcClient.jobs.acceptJob.mutate({
        jobId: job.id,
        workerId: user.id,
      });
      if (result.success) {
        setCurrentStatus('confirmed');
        setDbAcceptanceDeadline(null);
        animateStatusChange();
        syncJobToCustomer('confirmed', evidence);
        Alert.alert('Job Accepted', 'You have successfully accepted this job.');
        console.log('[JobDetail] Job accepted successfully');
      } else {
        Alert.alert('Cannot Accept', result.message ?? 'Failed to accept the job.');
      }
    } catch (err: any) {
      console.error('[JobDetail] Failed to accept job:', err?.message);
      Alert.alert('Error', 'Failed to accept the job. Please try again.');
    } finally {
      setIsAccepting(false);
    }
  }, [job, user?.id, animateStatusChange, evidence, syncJobToCustomer]);

  const formatTimeLeft = useMemo(() => {
    if (deadlineTimeLeft === null) return '';
    const mins = Math.floor(deadlineTimeLeft / 60);
    const secs = deadlineTimeLeft % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }, [deadlineTimeLeft]);

  const handleOpenMaps = useCallback(() => {
    if (!job) return;
    const address = encodeURIComponent(job.address);
    if (Platform.OS === 'web') {
      void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${address}`);
    } else if (Platform.OS === 'ios') {
      void Linking.openURL(`maps:?q=${address}`);
    } else {
      void Linking.openURL(`geo:0,0?q=${address}`);
    }
  }, [job]);

  if (isLoadingDb) {
    return (
      <View style={styles.container}>
        <SafeAreaView edges={['top']}>
          <View style={styles.errorState}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading job details...</Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (!job) {
    return (
      <View style={styles.container}>
        <SafeAreaView edges={['top']}>
          <View style={styles.errorState}>
            <Text style={styles.errorText}>Job not found</Text>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Text style={styles.backBtnText}>Go Back</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const getStatusConfig = (status: JobStatus) => {
    const configs: Record<JobStatus, { color: string; bg: string; label: string }> = {
      pending: { color: Colors.accent, bg: Colors.accent + '18', label: 'Pending' },
      confirmed: { color: Colors.success, bg: Colors.successLight, label: 'Confirmed' },
      in_progress: { color: Colors.info, bg: Colors.infoLight, label: 'In Progress' },
      waiting_parts: { color: '#F59E0B', bg: '#FEF3C7', label: 'Waiting for Parts' },
      completed: { color: Colors.success, bg: Colors.successLight, label: 'Completed' },
      cancelled: { color: Colors.gray400, bg: Colors.gray100, label: 'Cancelled' },
      rejected: { color: Colors.danger, bg: Colors.dangerLight, label: 'Rejected' },
      paused: { color: '#F59E0B', bg: '#FEF3C7', label: 'Paused' },
    };
    return configs[status];
  };

  const getAvailableActions = () => {
    switch (currentStatus) {
      case 'pending':
        return [
          { label: 'Accept Job', status: 'confirmed' as JobStatus, color: Colors.success, icon: CheckCircle2 },
          { label: 'Reject Job', status: 'rejected' as JobStatus, color: Colors.danger, icon: XCircle },
        ];
      case 'confirmed':
        return [
          { label: 'Start Job', status: 'in_progress' as JobStatus, color: Colors.info, icon: Play },
        ];
      case 'in_progress':
        return [
          { label: 'Waiting for Parts', status: 'waiting_parts' as JobStatus, color: '#F59E0B', icon: Pause },
          { label: 'Complete Job', status: 'completed' as JobStatus, color: Colors.success, icon: CheckCircle2 },
        ];
      case 'waiting_parts':
        return [
          { label: 'Resume Job', status: 'in_progress' as JobStatus, color: Colors.info, icon: Play },
          { label: 'Complete Job', status: 'completed' as JobStatus, color: Colors.success, icon: CheckCircle2 },
        ];
      default:
        return [];
    }
  };

  const statusConfig = getStatusConfig(currentStatus);
  const actions = getAvailableActions();
  const propertyTypeLabels: Record<string, string> = {
    residential: 'Residential',
    commercial: 'Commercial',
    retail: 'Retail',
    office: 'Office',
    warehouse: 'Warehouse',
  };

  const SectionHeader = ({ title, section, icon: Icon }: { title: string; section: string; icon: React.ComponentType<{ size: number; color: string }> }) => (
    <TouchableOpacity
      style={styles.sectionHeader}
      onPress={() => toggleSection(section)}
      activeOpacity={0.7}
    >
      <View style={styles.sectionHeaderLeft}>
        <View style={styles.sectionIconWrap}>
          <Icon size={16} color={Colors.primary} />
        </View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {expandedSections[section] ? (
        <ChevronUp size={18} color={Colors.gray400} />
      ) : (
        <ChevronDown size={18} color={Colors.gray400} />
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <SafeAreaView edges={['top']}>
          <View style={styles.topBarInner}>
            <TouchableOpacity onPress={() => router.back()} style={styles.topBackBtn} testID="back-button">
              <ArrowLeft size={22} color={Colors.white} />
            </TouchableOpacity>
            <View style={styles.topBarCenter}>
              <Text style={styles.topBarTitle} numberOfLines={1}>{job.service}</Text>
              <Text style={styles.topBarSub}>#{displayJobId || job.id.toUpperCase()}</Text>
            </View>
            <TouchableOpacity onPress={handleOpenMaps} style={styles.topNavBtn} testID="navigate-button">
              <Navigation size={20} color={Colors.accent} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Status Banner */}
        <Animated.View style={[styles.statusBanner, { backgroundColor: statusConfig.bg, transform: [{ scale: statusPulse }] }]}>
          <View style={styles.statusBannerLeft}>
            {job.priority === 'emergency' && (
              <View style={styles.emergencyBadge}>
                <AlertTriangle size={14} color={Colors.white} />
              </View>
            )}
            <View>
              <Text style={[styles.statusLabel, { color: statusConfig.color }]}>{statusConfig.label}</Text>
              <Text style={styles.statusDate}>{job.date} · {job.time}</Text>
            </View>
          </View>
          <Text style={[styles.statusDuration, { color: statusConfig.color }]}>Est. {job.estimatedDuration}</Text>
        </Animated.View>

        {/* Job Description */}
        <View style={styles.descCard}>
          <Text style={styles.descText}>{job.description}</Text>
          <View style={styles.addressRow}>
            <MapPin size={14} color={Colors.accent} />
            <Text style={styles.addressText}>{job.address}</Text>
          </View>
        </View>

        {/* Acceptance Deadline Banner */}
        {currentStatus === 'pending' && deadlineTimeLeft !== null && deadlineTimeLeft > 0 && (
          <View style={styles.deadlineBanner}>
            <View style={styles.deadlineHeader}>
              <Clock size={18} color="#EF4444" />
              <Text style={styles.deadlineTitle}>Acceptance Required</Text>
            </View>
            <Text style={styles.deadlineDesc}>
              You must accept or reject this job before the timer expires. If not accepted, it will be automatically reassigned.
            </Text>
            <View style={styles.deadlineTimerRow}>
              <View style={styles.deadlineTimerBox}>
                <Text style={styles.deadlineTimerText}>{formatTimeLeft}</Text>
                <Text style={styles.deadlineTimerLabel}>remaining</Text>
              </View>
              <View style={styles.deadlineProgressBar}>
                <View
                  style={[
                    styles.deadlineProgressFill,
                    { width: `${Math.min(100, (deadlineTimeLeft / (40 * 60)) * 100)}%` },
                  ]}
                />
              </View>
            </View>
            <View style={styles.deadlineActions}>
              <TouchableOpacity
                style={styles.deadlineAcceptBtn}
                onPress={handleAcceptJob}
                disabled={isAccepting}
                activeOpacity={0.8}
                testID="accept-job-btn"
              >
                <CheckCircle2 size={20} color="#FFF" />
                <Text style={styles.deadlineAcceptText}>{isAccepting ? 'Accepting...' : 'Accept Job'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deadlineRejectBtn}
                onPress={() => handleStatusChange('rejected')}
                activeOpacity={0.8}
                testID="reject-job-deadline-btn"
              >
                <XCircle size={20} color={Colors.danger} />
                <Text style={styles.deadlineRejectText}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {currentStatus === 'pending' && deadlineTimeLeft !== null && deadlineTimeLeft <= 0 && (
          <View style={[styles.deadlineBanner, { borderColor: Colors.gray300 }]}>
            <View style={styles.deadlineHeader}>
              <AlertTriangle size={18} color={Colors.gray500} />
              <Text style={[styles.deadlineTitle, { color: Colors.gray500 }]}>Deadline Expired</Text>
            </View>
            <Text style={styles.deadlineDesc}>
              The acceptance window has expired. This job is being reassigned to another tradesperson.
            </Text>
          </View>
        )}

        {/* Status Actions */}
        {actions.length > 0 && !(currentStatus === 'pending' && deadlineTimeLeft !== null) && (
          <View style={styles.actionsCard}>
            <Text style={styles.actionsTitle}>Update Status</Text>
            <View style={styles.actionsRow}>
              {actions.map((action) => (
                <TouchableOpacity
                  key={action.status}
                  style={[styles.actionBtn, { backgroundColor: action.color }]}
                  onPress={() => handleStatusChange(action.status)}
                  activeOpacity={0.8}
                  testID={`action-${action.status}`}
                >
                  <action.icon size={18} color={Colors.white} />
                  <Text style={styles.actionBtnText}>{action.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Fallback actions when no deadline data (mock/local jobs) */}
        {actions.length > 0 && currentStatus === 'pending' && deadlineTimeLeft === null && (
          <View style={styles.actionsCard}>
            <Text style={styles.actionsTitle}>Update Status</Text>
            <View style={styles.actionsRow}>
              {actions.map((action) => (
                <TouchableOpacity
                  key={action.status}
                  style={[styles.actionBtn, { backgroundColor: action.color }]}
                  onPress={() => handleStatusChange(action.status)}
                  activeOpacity={0.8}
                  testID={`action-${action.status}`}
                >
                  <action.icon size={18} color={Colors.white} />
                  <Text style={styles.actionBtnText}>{action.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Property Details */}
        {job.propertyDetails && (
          <View style={styles.sectionCard}>
            <SectionHeader title="Property Details" section="property" icon={Building2} />
            {expandedSections.property && (
              <View style={styles.sectionBody}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Type</Text>
                  <View style={styles.propertyTypeBadge}>
                    <Text style={styles.propertyTypeText}>
                      {propertyTypeLabels[job.propertyDetails.type] ?? job.propertyDetails.type}
                    </Text>
                  </View>
                </View>
                {!!job.propertyDetails.name && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Name</Text>
                    <Text style={styles.detailValue}>{job.propertyDetails.name}</Text>
                  </View>
                )}
                {job.propertyDetails.floors !== undefined && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Floors</Text>
                    <Text style={styles.detailValue}>{job.propertyDetails.floors}</Text>
                  </View>
                )}
                {!!job.propertyDetails.accessCode && (
                  <View style={styles.detailRow}>
                    <Key size={14} color={Colors.accent} />
                    <Text style={styles.detailValueHighlight}>{job.propertyDetails.accessCode}</Text>
                  </View>
                )}
                {!!job.propertyDetails.parkingInfo && (
                  <View style={styles.detailRow}>
                    <Car size={14} color={Colors.gray500} />
                    <Text style={styles.detailValueSmall}>{job.propertyDetails.parkingInfo}</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* Customer Contact - hidden after job completion for GDPR */}
        {job.customerContact && currentStatus !== 'completed' && currentStatus !== 'cancelled' && (
          <View style={styles.sectionCard}>
            <SectionHeader title="Customer Contact" section="contact" icon={User} />
            {expandedSections.contact && (
              <View style={styles.sectionBody}>
                <View style={styles.contactHeader}>
                  <View style={styles.contactAvatar}>
                    <Text style={styles.contactAvatarText}>{String(job.customerContact?.name ?? '?').charAt(0).toUpperCase() || '?'}</Text>
                  </View>
                  <View style={styles.contactInfo}>
                    <Text style={styles.contactName}>{job.customerContact.name}</Text>
                    <Text style={styles.contactPref}>
                      Prefers: {job.customerContact.preferredContact ?? 'phone'}
                    </Text>
                  </View>
                </View>
                <View style={styles.contactActions}>
                  <TouchableOpacity
                    style={styles.contactAction}
                    onPress={() => handleCall(job.customerContact!.phone)}
                    testID="call-customer"
                  >
                    <View style={[styles.contactActionIcon, { backgroundColor: Colors.success + '18' }]}>
                      <Phone size={18} color={Colors.success} />
                    </View>
                    <Text style={styles.contactActionLabel}>Call</Text>
                  </TouchableOpacity>
                  {!!job.customerContact.email && (
                    <TouchableOpacity
                      style={styles.contactAction}
                      onPress={() => handleEmail(job.customerContact!.email!)}
                      testID="email-customer"
                    >
                      <View style={[styles.contactActionIcon, { backgroundColor: Colors.info + '18' }]}>
                        <Mail size={18} color={Colors.info} />
                      </View>
                      <Text style={styles.contactActionLabel}>Email</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.contactAction}
                    onPress={() => handleText(job.customerContact!.phone)}
                    testID="text-customer"
                  >
                    <View style={[styles.contactActionIcon, { backgroundColor: Colors.accent + '18' }]}>
                      <MessageSquare size={18} color={Colors.accent} />
                    </View>
                    <Text style={styles.contactActionLabel}>Text</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.contactAction}
                    onPress={handleOpenMaps}
                    testID="navigate-customer"
                  >
                    <View style={[styles.contactActionIcon, { backgroundColor: Colors.primary + '18' }]}>
                      <Navigation size={18} color={Colors.primary} />
                    </View>
                    <Text style={styles.contactActionLabel}>Navigate</Text>
                  </TouchableOpacity>
                </View>
                {!!job.customerContact.altPhone && (
                  <TouchableOpacity
                    style={styles.altPhoneRow}
                    onPress={() => handleCall(job.customerContact!.altPhone!)}
                  >
                    <Phone size={12} color={Colors.gray400} />
                    <Text style={styles.altPhoneText}>Alt: {job.customerContact.altPhone}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}

        {currentStatus === 'completed' && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionBody}>
              <View style={styles.redactedBanner}>
                <AlertTriangle size={16} color={Colors.accent} />
                <Text style={styles.redactedText}>Customer contact details are hidden after job completion for GDPR compliance.</Text>
              </View>
            </View>
          </View>
        )}

        {/* Access Notes */}
        {job.accessNotes && (
          <View style={styles.sectionCard}>
            <SectionHeader title="Access Notes" section="access" icon={Key} />
            {expandedSections.access && (
              <View style={styles.sectionBody}>
                <View style={styles.accessNoteBox}>
                  <Text style={styles.accessNoteText}>{job.accessNotes}</Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Property Images from Admin */}
        {job.jobImages && job.jobImages.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeaderLeft}>
                <View style={styles.sectionIconWrap}>
                  <ImageIcon size={16} color={Colors.primary} />
                </View>
                <Text style={styles.sectionTitle}>Property Photos</Text>
              </View>
              <Text style={styles.imageCount}>{job.jobImages.length} photos</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.imageScroll}
            >
              {job.jobImages.map((uri, i) => (
                <Image key={`prop-${i}`} source={{ uri }} style={styles.siteImage} />
              ))}
            </ScrollView>
          </View>
        )}

        {/* Uploaded Images */}
        {job.images && job.images.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeaderLeft}>
                <View style={styles.sectionIconWrap}>
                  <ImageIcon size={16} color={Colors.primary} />
                </View>
                <Text style={styles.sectionTitle}>Site Images</Text>
              </View>
              <Text style={styles.imageCount}>{job.images.length} photos</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.imageScroll}
            >
              {job.images.map((uri, i) => (
                <Image key={i} source={{ uri }} style={styles.siteImage} />
              ))}
            </ScrollView>
          </View>
        )}

        {/* Work Instructions */}
        {job.workInstructions && job.workInstructions.length > 0 && (
          <View style={styles.sectionCard}>
            <SectionHeader title="Work Instructions" section="instructions" icon={FileText} />
            {expandedSections.instructions && (
              <View style={styles.sectionBody}>
                {job.workInstructions.map((instruction, i) => (
                  <View key={i} style={styles.instructionRow}>
                    <View style={styles.instructionNum}>
                      <Text style={styles.instructionNumText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.instructionText}>{instruction}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Evidence Upload */}
        <View style={styles.sectionCard}>
          <SectionHeader title="Evidence & Photos" section="evidence" icon={Camera} />
          {expandedSections.evidence && (
            <View style={styles.sectionBody}>
              <View style={styles.evidenceActions}>
                <TouchableOpacity
                  style={styles.evidenceBtn}
                  onPress={() => handleAddEvidence('before_photo')}
                  testID="add-before-photo"
                >
                  <View style={[styles.evidenceBtnIcon, { backgroundColor: '#EDE9FE' }]}>
                    <Camera size={20} color="#7C3AED" />
                  </View>
                  <Text style={styles.evidenceBtnLabel}>Before</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.evidenceBtn}
                  onPress={() => handleAddEvidence('after_photo')}
                  testID="add-after-photo"
                >
                  <View style={[styles.evidenceBtnIcon, { backgroundColor: Colors.successLight }]}>
                    <Camera size={20} color={Colors.success} />
                  </View>
                  <Text style={styles.evidenceBtnLabel}>After</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.evidenceBtn}
                  onPress={() => handleAddEvidence('video')}
                  testID="add-video"
                >
                  <View style={[styles.evidenceBtnIcon, { backgroundColor: Colors.infoLight }]}>
                    <Video size={20} color={Colors.info} />
                  </View>
                  <Text style={styles.evidenceBtnLabel}>Video</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.evidenceBtn}
                  onPress={() => handleAddEvidence('receipt')}
                  testID="add-receipt"
                >
                  <View style={[styles.evidenceBtnIcon, { backgroundColor: '#FEF3C7' }]}>
                    <Receipt size={20} color="#D97706" />
                  </View>
                  <Text style={styles.evidenceBtnLabel}>Receipt</Text>
                </TouchableOpacity>
              </View>

              {evidence.length > 0 && (
                <View style={styles.evidenceGrid}>
                  {evidence.map((item) => (
                    <View key={item.id} style={styles.evidenceItem}>
                      <Image source={{ uri: item.uri }} style={styles.evidenceImage} />
                      <View style={styles.evidenceOverlay}>
                        <Text style={styles.evidenceType}>
                          {item.type.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                        </Text>
                      </View>
                      {!!item.caption && (
                        <Text style={styles.evidenceCaption} numberOfLines={1}>{item.caption}</Text>
                      )}
                    </View>
                  ))}
                </View>
              )}

              {evidence.length === 0 && (
                <View style={styles.noEvidence}>
                  <Upload size={24} color={Colors.gray300} />
                  <Text style={styles.noEvidenceText}>No evidence uploaded yet</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Job Timeline */}
        {job.timeline && job.timeline.length > 0 && (
          <View style={styles.sectionCard}>
            <SectionHeader title="Job Timeline" section="timeline" icon={Clock} />
            {expandedSections.timeline && (
              <View style={styles.sectionBody}>
                {job.timeline.map((event, i) => (
                  <View key={event.id} style={styles.timelineRow}>
                    <View style={styles.timelineLine}>
                      <View style={[
                        styles.timelineDot,
                        i === job.timeline!.length - 1 && styles.timelineDotActive,
                      ]} />
                      {i < job.timeline!.length - 1 && <View style={styles.timelineConnector} />}
                    </View>
                    <View style={styles.timelineContent}>
                      <Text style={styles.timelineEvent}>{event.event}</Text>
                      <Text style={styles.timelineActor}>{event.actor}</Text>
                      {event.note && <Text style={styles.timelineNote}>{event.note}</Text>}
                      <Text style={styles.timelineTime}>{event.timestamp}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Dispute / Support */}
        {currentStatus !== 'cancelled' && currentStatus !== 'rejected' && (
          <TouchableOpacity
            style={styles.disputeBtn}
            onPress={() => setShowDisputeModal(true)}
            activeOpacity={0.8}
            testID="open-dispute-btn"
          >
            <AlertTriangle size={16} color={Colors.accent} />
            <Text style={styles.disputeBtnText}>Raise a Dispute / Support</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Dispute Modal */}
      <Modal visible={showDisputeModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Raise a Dispute</Text>
            <Text style={styles.modalSubtitle}>Describe the issue with this job</Text>
            <TextInput
              style={styles.modalInput}
              multiline
              numberOfLines={5}
              placeholder="Describe the issue in detail..."
              placeholderTextColor={Colors.gray400}
              value={disputeReason}
              onChangeText={setDisputeReason}
              textAlignVertical="top"
              testID="dispute-reason-input"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => { setShowDisputeModal(false); setDisputeReason(''); }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalComplete, { backgroundColor: Colors.accent }]}
                onPress={async () => {
                  if (!disputeReason.trim()) {
                    Alert.alert('Required', 'Please describe the issue.');
                    return;
                  }
                  setIsSubmittingDispute(true);
                  try {
                    await trpcClient.jobs.createDispute.mutate({
                      jobId: job.id,
                      userId: user?.id ?? '',
                      reason: disputeReason.trim(),
                    });
                    setShowDisputeModal(false);
                    setDisputeReason('');
                    Alert.alert('Submitted', 'Your dispute has been submitted. Admin will review it shortly.');
                  } catch (err: any) {
                    Alert.alert('Error', err?.message ?? 'Failed to submit dispute.');
                  } finally {
                    setIsSubmittingDispute(false);
                  }
                }}
                disabled={isSubmittingDispute}
                testID="submit-dispute-btn"
              >
                <AlertTriangle size={18} color={Colors.white} />
                <Text style={styles.modalCompleteText}>{isSubmittingDispute ? 'Submitting...' : 'Submit Dispute'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Completion Notes Modal */}
      <Modal visible={showNotesModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Completion Notes</Text>
            <Text style={styles.modalSubtitle}>Add any notes about the completed work</Text>
            <TextInput
              style={styles.modalInput}
              multiline
              numberOfLines={5}
              placeholder="Describe what was done, any issues found, recommendations..."
              placeholderTextColor={Colors.gray400}
              value={completionNotes}
              onChangeText={setCompletionNotes}
              textAlignVertical="top"
              testID="completion-notes-input"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setShowNotesModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalComplete}
                onPress={handleCompleteJob}
                testID="complete-job-confirm"
              >
                <CheckCircle2 size={18} color={Colors.white} />
                <Text style={styles.modalCompleteText}>Mark Complete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray50,
  },
  topBar: {
    backgroundColor: Colors.primaryDark,
  },
  topBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  topBackBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBarCenter: {
    flex: 1,
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  topBarSub: {
    fontSize: 12,
    color: Colors.gray400,
    marginTop: 1,
  },
  topNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(232, 168, 56, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  statusBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    marginBottom: 12,
  },
  statusBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emergencyBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.danger,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusLabel: {
    fontSize: 16,
    fontWeight: '700' as const,
  },
  statusDate: {
    fontSize: 12,
    color: Colors.gray500,
    marginTop: 2,
  },
  statusDuration: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  descCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  descText: {
    fontSize: 15,
    color: Colors.gray700,
    lineHeight: 22,
    marginBottom: 12,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  addressText: {
    fontSize: 14,
    color: Colors.gray600,
    flex: 1,
  },
  actionsCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  actionsTitle: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray500,
    marginBottom: 12,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.primary + '0D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.gray800,
  },
  sectionBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray50,
  },
  detailLabel: {
    fontSize: 13,
    color: Colors.gray500,
    width: 60,
  },
  detailValue: {
    fontSize: 14,
    color: Colors.gray700,
    fontWeight: '500' as const,
    flex: 1,
  },
  detailValueHighlight: {
    fontSize: 14,
    color: Colors.accent,
    fontWeight: '600' as const,
    flex: 1,
  },
  detailValueSmall: {
    fontSize: 13,
    color: Colors.gray500,
    flex: 1,
    lineHeight: 18,
  },
  propertyTypeBadge: {
    backgroundColor: Colors.primary + '12',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  propertyTypeText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  contactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  contactAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  contactAvatarText: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.gray800,
  },
  contactPref: {
    fontSize: 12,
    color: Colors.gray400,
    marginTop: 2,
  },
  contactActions: {
    flexDirection: 'row',
    gap: 8,
  },
  contactAction: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  contactActionIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  contactActionLabel: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  altPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  altPhoneText: {
    fontSize: 13,
    color: Colors.gray500,
  },
  accessNoteBox: {
    backgroundColor: '#FFF7ED',
    borderRadius: 10,
    padding: 14,
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent,
  },
  accessNoteText: {
    fontSize: 14,
    color: Colors.gray700,
    lineHeight: 21,
  },
  imageCount: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  imageScroll: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  siteImage: {
    width: 160,
    height: 120,
    borderRadius: 10,
    backgroundColor: Colors.gray100,
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 10,
  },
  instructionNum: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  instructionNumText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  instructionText: {
    fontSize: 14,
    color: Colors.gray700,
    flex: 1,
    lineHeight: 20,
    paddingTop: 3,
  },
  evidenceActions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  evidenceBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  evidenceBtnIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  evidenceBtnLabel: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  evidenceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  evidenceItem: {
    width: '47%' as unknown as number,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Colors.gray100,
  },
  evidenceImage: {
    width: '100%',
    height: 100,
  },
  evidenceOverlay: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  evidenceType: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  evidenceCaption: {
    fontSize: 11,
    color: Colors.gray500,
    padding: 8,
  },
  noEvidence: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  noEvidenceText: {
    fontSize: 13,
    color: Colors.gray400,
  },
  timelineRow: {
    flexDirection: 'row',
    minHeight: 60,
  },
  timelineLine: {
    width: 24,
    alignItems: 'center',
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.gray300,
    marginTop: 4,
  },
  timelineDotActive: {
    backgroundColor: Colors.accent,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  timelineConnector: {
    width: 2,
    flex: 1,
    backgroundColor: Colors.gray200,
    marginVertical: 4,
  },
  timelineContent: {
    flex: 1,
    paddingLeft: 10,
    paddingBottom: 16,
  },
  timelineEvent: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.gray800,
  },
  timelineActor: {
    fontSize: 12,
    color: Colors.gray500,
    marginTop: 2,
  },
  timelineNote: {
    fontSize: 12,
    color: Colors.gray400,
    fontStyle: 'italic' as const,
    marginTop: 2,
  },
  timelineTime: {
    fontSize: 11,
    color: Colors.gray400,
    marginTop: 4,
  },
  errorState: {
    alignItems: 'center',
    paddingTop: 100,
    gap: 16,
  },
  errorText: {
    fontSize: 18,
    fontWeight: '600' as const,
    color: Colors.gray500,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '500' as const,
    color: Colors.gray400,
    marginTop: 8,
  },
  backBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: Colors.gray800,
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    color: Colors.gray500,
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: Colors.gray700,
    minHeight: 120,
    borderWidth: 1,
    borderColor: Colors.gray200,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  modalComplete: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalCompleteText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  redactedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 14,
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent,
  },
  redactedText: {
    fontSize: 13,
    color: Colors.gray600,
    flex: 1,
    lineHeight: 19,
  },
  disputeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.accent + '40',
  },
  disputeBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  deadlineBanner: {
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  deadlineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  deadlineTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: '#DC2626',
  },
  deadlineDesc: {
    fontSize: 13,
    color: Colors.gray600,
    lineHeight: 19,
    marginBottom: 14,
  },
  deadlineTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  deadlineTimerBox: {
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
    minWidth: 80,
  },
  deadlineTimerText: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: '#FFF',
    fontVariant: ['tabular-nums'],
  },
  deadlineTimerLabel: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: 'rgba(255,255,255,0.8)',
    textTransform: 'uppercase' as const,
    marginTop: 1,
  },
  deadlineProgressBar: {
    flex: 1,
    height: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 4,
    overflow: 'hidden',
  },
  deadlineProgressFill: {
    height: '100%',
    backgroundColor: '#DC2626',
    borderRadius: 4,
  },
  deadlineActions: {
    flexDirection: 'row',
    gap: 10,
  },
  deadlineAcceptBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.success,
    paddingVertical: 14,
    borderRadius: 12,
  },
  deadlineAcceptText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: '#FFF',
  },
  deadlineRejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    paddingVertical: 14,
    borderRadius: 12,
  },
  deadlineRejectText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.danger,
  },
});
