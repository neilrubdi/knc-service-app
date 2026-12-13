import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Linking,
  Image,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Phone,
  MessageSquare,
  Star,
  Clock,
  MapPin,
  CheckCircle2,
  Circle,
  CircleDot,
  Shield,
  Briefcase,
  CreditCard,
  Navigation,
  AlertTriangle,
  Calendar,
  Timer,
  ChevronRight,
  Camera,
  FileText,
  Image as ImageIcon,
  Receipt,
  Video,
  Lock,
  Banknote,
  ThumbsUp,
  ThumbsDown,
  XCircle,
  LoaderCircle as LucideLoader,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useJobLiveData } from '@/contexts/JobSyncContext';
import { useAuth } from '@/contexts/AuthContext';
import { trpc, trpcClient } from '@/lib/trpc';

export default function BookingTrackingScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();

  const progressAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const { user } = useAuth();
  const [showReviewModal, setShowReviewModal] = useState<boolean>(false);
  const [reviewRating, setReviewRating] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [hasReviewed, setHasReviewed] = useState<boolean>(false);
  const [showDisputeModal, setShowDisputeModal] = useState<boolean>(false);
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [isSubmittingDispute, setIsSubmittingDispute] = useState<boolean>(false);
  const [showDeclineModal, setShowDeclineModal] = useState<boolean>(false);
  const [declineReason, setDeclineReason] = useState<string>('');
  const [isCreatingQuote, setIsCreatingQuote] = useState<boolean>(false);

  const utils = trpc.useUtils();

  const acceptQuoteMut = trpc.customerFinance.acceptQuote.useMutation({
    onSuccess: () => {
      console.log('[BookingDetail] Quote accepted');
      utils.customerFinance.getQuoteForJob.invalidate({ jobId: bookingId ?? '' });
      Alert.alert('Quote Accepted', 'You have accepted the quote. You can now proceed with payment.');
    },
    onError: (err: any) => {
      console.log('[BookingDetail] Accept quote error:', err.message);
      Alert.alert('Error', err.message ?? 'Failed to accept quote.');
    },
  });

  const declineQuoteMut = trpc.customerFinance.declineQuote.useMutation({
    onSuccess: () => {
      console.log('[BookingDetail] Quote declined');
      utils.customerFinance.getQuoteForJob.invalidate({ jobId: bookingId ?? '' });
      setShowDeclineModal(false);
      setDeclineReason('');
      Alert.alert('Quote Declined', 'You have declined the quote. The admin will be notified.');
    },
    onError: (err: any) => {
      console.log('[BookingDetail] Decline quote error:', err.message);
      Alert.alert('Error', err.message ?? 'Failed to decline quote.');
    },
  });

  const quoteQuery = trpc.customerFinance.getQuoteForJob.useQuery(
    { jobId: bookingId ?? '' },
    { enabled: !!bookingId, refetchInterval: 30000, staleTime: 20000 }
  );
  const quoteData = quoteQuery.data;

  const jobQuery = trpc.jobs.getById.useQuery(
    { jobId: bookingId ?? '' },
    { enabled: !!bookingId, refetchInterval: 30000, staleTime: 20000 }
  );

  const ensureQuoteMut = trpc.customerFinance.ensureQuoteForJob.useMutation({
    onSuccess: (data: any) => {
      if (data.created) {
        console.log('[BookingDetail] Auto-created missing quote:', data.quoteId);
      } else {
        console.log('[BookingDetail] ensureQuote returned:', JSON.stringify(data));
      }
      setIsCreatingQuote(false);
      utils.customerFinance.getQuoteForJob.invalidate({ jobId: bookingId ?? '' });
      setTimeout(() => {
        quoteQuery.refetch();
      }, 500);
    },
    onError: (err: any) => {
      console.log('[BookingDetail] ensureQuote error:', err.message);
      setIsCreatingQuote(false);
    },
  });

  const [ensureQuoteCalled, setEnsureQuoteCalled] = useState<boolean>(false);

  const handleCreateAndShowQuote = useCallback(() => {
    if (!user?.id || !user?.name || !bookingId) return;
    setIsCreatingQuote(true);
    console.log('[BookingDetail] Manually triggering ensureQuoteForJob...');
    ensureQuoteMut.mutate({
      jobId: bookingId,
      customerId: user.id,
      customerName: user.name,
    });
  }, [user?.id, user?.name, bookingId, ensureQuoteMut]);

  useEffect(() => {
    if (
      !ensureQuoteCalled &&
      !quoteQuery.isLoading &&
      !quoteData &&
      !jobQuery.isLoading &&
      jobQuery.data &&
      user?.id &&
      user?.name &&
      bookingId
    ) {
      setEnsureQuoteCalled(true);
      setIsCreatingQuote(true);
      console.log('[BookingDetail] No quote found, attempting ensureQuoteForJob. quotedPrice:', jobQuery.data?.quotedPrice);
      ensureQuoteMut.mutate({
        jobId: bookingId,
        customerId: user.id,
        customerName: user.name,
      });
    }
  }, [ensureQuoteCalled, quoteQuery.isLoading, quoteData, jobQuery.isLoading, jobQuery.data, user?.id, user?.name, bookingId, ensureQuoteMut]);

  const liveData = useJobLiveData(bookingId ?? '');

  const reviewQuery = trpc.reviews.getByJob.useQuery(
    { jobId: bookingId ?? '' },
    { enabled: !!bookingId }
  );

  React.useEffect(() => {
    if (reviewQuery.data) {
      setHasReviewed(true);
    }
  }, [reviewQuery.data]);
  const [showLiveBanner, setShowLiveBanner] = useState<boolean>(false);
  const liveBannerAnim = useRef(new Animated.Value(0)).current;
  const liveDotAnim = useRef(new Animated.Value(1)).current;

  interface BookingData {
    id: string;
    displayId?: string;
    customerId?: string;
    customerName: string;
    service: string;
    description: string;
    status: string;
    date: string;
    time: string;
    address: string;
    workerId?: string;
    workerName?: string;
    workerPhone?: string;
    workerRating?: number;
    workerJobsCompleted?: number;
    workerSpecialty?: string;
    priority: string;
    estimatedArrival?: string;
    estimatedDuration?: string;
    eta?: string;
    progressPercent?: number;
    lastUpdate?: string;
    quotedPrice?: string;
    paymentStatus?: string;
    timeline?: { id: string; timestamp: string; event: string; actor: string; note?: string; status: 'completed' | 'current' | 'upcoming' }[];
    evidence?: { id: string; type: string; uri: string; caption?: string; timestamp: string }[];
    completionNotes?: string;
  }

  const booking = useMemo<BookingData | undefined>(() => {
    const dbJob = jobQuery.data;
    if (!dbJob) return undefined;

    const statusToProgress: Record<string, number> = {
      pending: 10, confirmed: 25, in_progress: 60, waiting_parts: 45, completed: 100, cancelled: 0,
    };
    const statusToEta: Record<string, string> = {
      pending: 'Awaiting confirmation', confirmed: 'Scheduled', in_progress: 'Worker on site',
      waiting_parts: 'Paused', completed: 'Job completed', cancelled: 'Cancelled',
    };

    const base: BookingData = {
      id: dbJob.id,
      displayId: dbJob.displayId || dbJob.id,
      customerId: dbJob.customerId,
      customerName: dbJob.customerName,
      service: dbJob.service,
      description: dbJob.description,
      status: dbJob.status,
      date: dbJob.date,
      time: dbJob.time,
      address: dbJob.address,
      workerId: dbJob.workerId,
      workerName: dbJob.workerName,
      priority: dbJob.priority,
      estimatedDuration: dbJob.estimatedDuration,
      progressPercent: statusToProgress[dbJob.status] ?? 10,
      eta: statusToEta[dbJob.status] ?? '',
      lastUpdate: dbJob.updatedAt ? new Date(dbJob.updatedAt).toLocaleString() : undefined,
      evidence: (dbJob.evidence as BookingData['evidence']) ?? [],
      completionNotes: dbJob.completionNotes,
      timeline: [{
        id: 'db-t1',
        timestamp: dbJob.createdAt?.slice(0, 16).replace('T', ' ') ?? '',
        event: 'Job created',
        actor: 'Admin',
        status: 'completed' as const,
      }],
    };

    if (!liveData) return base;
    return {
      ...base,
      status: liveData.status ?? base.status,
      evidence: (liveData.evidence as BookingData['evidence']) ?? base.evidence,
      completionNotes: liveData.completionNotes ?? base.completionNotes,
      progressPercent: liveData.progressPercent ?? base.progressPercent,
      eta: liveData.eta ?? base.eta,
      lastUpdate: liveData.lastUpdateLabel ?? base.lastUpdate,
      timeline: liveData.timeline ?? base.timeline,
    };
  }, [jobQuery.data, liveData]);

  useEffect(() => {
    if (liveData && liveData.lastUpdatedAt) {
      setShowLiveBanner(true);
      Animated.timing(liveBannerAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
      const timeout = setTimeout(() => {
        Animated.timing(liveBannerAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start(() => setShowLiveBanner(false));
      }, 4000);
      return () => clearTimeout(timeout);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveData?.lastUpdatedAt, liveBannerAnim]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(liveDotAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
        Animated.timing(liveDotAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    ).start();
  }, [liveDotAnim]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(progressAnim, {
        toValue: booking?.progressPercent ?? 0,
        duration: 800,
        useNativeDriver: false,
      }),
    ]).start();

    if (booking?.status === 'in_progress') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 1000, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
        ])
      ).start();
    }
  }, [booking, fadeAnim, progressAnim, pulseAnim]);

  if (!booking) {
    return (
      <View style={styles.container}>
        <SafeAreaView edges={['top']}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <ArrowLeft size={22} color={Colors.white} />
          </TouchableOpacity>
        </SafeAreaView>
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Booking not found</Text>
        </View>
      </View>
    );
  }

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'in_progress':
        return { color: Colors.info, bg: Colors.infoLight, label: 'In Progress', icon: Navigation };
      case 'confirmed':
        return { color: '#7C3AED', bg: '#EDE9FE', label: 'Confirmed', icon: Calendar };
      case 'completed':
        return { color: Colors.success, bg: Colors.successLight, label: 'Completed', icon: CheckCircle2 };
      case 'pending':
        return { color: Colors.accent, bg: '#FEF3C7', label: 'Pending', icon: Clock };
      case 'cancelled':
        return { color: Colors.danger, bg: Colors.dangerLight, label: 'Cancelled', icon: AlertTriangle };
      default:
        return { color: Colors.gray400, bg: Colors.gray100, label: status, icon: Circle };
    }
  };

  const getPaymentLabel = (ps?: string) => {
    switch (ps) {
      case 'paid': return 'Paid in Full';
      case 'deposit_paid': return 'Deposit Paid';
      case 'unpaid': return 'Unpaid';
      case 'refunded': return 'Refunded';
      default: return 'N/A';
    }
  };

  const getPaymentColor = (ps?: string) => {
    switch (ps) {
      case 'paid': return Colors.success;
      case 'deposit_paid': return Colors.accent;
      case 'unpaid': return Colors.danger;
      case 'refunded': return Colors.info;
      default: return Colors.gray400;
    }
  };

  const statusConfig = getStatusConfig(booking.status);
  const StatusIcon = statusConfig.icon;

  const handleCall = () => {
    if (booking.workerPhone) {
      void Linking.openURL(`tel:${booking.workerPhone}`);
    }
  };

  const handleMessage = () => {
    if (booking.workerPhone) {
      void Linking.openURL(`sms:${booking.workerPhone}`);
    }
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const completedSteps = booking.timeline?.filter(t => t.status === 'completed').length ?? 0;
  const totalSteps = booking.timeline?.length ?? 0;

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => router.back()}
              testID="back-button"
            >
              <ArrowLeft size={20} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Track Job</Text>
            <View style={styles.headerJobIdBadge}>
              <Text style={styles.headerJobIdText}>{booking.displayId || booking.id}</Text>
            </View>
          </View>

          <Animated.View style={[styles.statusHero, { opacity: fadeAnim }]}>
            <View style={[styles.statusIconWrap, { backgroundColor: statusConfig.bg }]}>
              {booking.status === 'in_progress' ? (
                <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                  <StatusIcon size={28} color={statusConfig.color} />
                </Animated.View>
              ) : (
                <StatusIcon size={28} color={statusConfig.color} />
              )}
            </View>
            <Text style={styles.statusHeroLabel}>{statusConfig.label}</Text>
            {!!booking.eta && (
              <Text style={styles.etaText}>{booking.eta}</Text>
            )}
          </Animated.View>

          <View style={styles.progressBarWrap}>
            <View style={styles.progressBarBg}>
              <Animated.View
                style={[
                  styles.progressBarFill,
                  {
                    width: progressWidth,
                    backgroundColor: booking.status === 'completed' ? Colors.success : Colors.accent,
                  },
                ]}
              />
            </View>
            <View style={styles.progressLabels}>
              <Text style={styles.progressText}>{completedSteps}/{totalSteps} steps</Text>
              <Text style={styles.progressPercent}>{booking.progressPercent}%</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>

      {showLiveBanner && (
        <Animated.View style={[styles.liveBanner, { opacity: liveBannerAnim }]}>
          <Animated.View style={[styles.liveDot, { opacity: liveDotAnim }]} />
          <Text style={styles.liveBannerText}>Live update received</Text>
        </Animated.View>
      )}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {quoteData && quoteData.status === 'pending' && (
          <View style={styles.quoteAcceptCard}>
            <View style={styles.quoteAcceptHeader}>
              <View style={styles.quoteAcceptIconWrap}>
                <Receipt size={22} color={Colors.white} />
              </View>
              <View style={styles.quoteAcceptTextWrap}>
                <Text style={styles.quoteAcceptTitle}>Quote Awaiting Approval</Text>
                <Text style={styles.quoteAcceptSub}>Please review the quote and accept or decline.</Text>
              </View>
            </View>
            <View style={styles.quoteAcceptAmountBox}>
              <Text style={styles.quoteAcceptAmountLabel}>Quoted Amount</Text>
              <Text style={styles.quoteAcceptAmountValue}>£{parseFloat(quoteData.amount).toFixed(2)}</Text>
              <View style={styles.quoteAcceptDepositRow}>
                <Text style={styles.quoteAcceptDepositText}>Deposit ({quoteData.depositPercent}%): £{parseFloat(quoteData.depositAmount).toFixed(2)}</Text>
              </View>
            </View>
            {!!quoteData.description && (
              <View style={styles.quoteAcceptDescWrap}>
                <Text style={styles.quoteAcceptDescText}>{quoteData.description}</Text>
              </View>
            )}
            <View style={styles.quoteAcceptActions}>
              <TouchableOpacity
                style={styles.quoteDeclineBtn}
                onPress={() => setShowDeclineModal(true)}
                activeOpacity={0.7}
                testID="decline-quote-btn"
              >
                <ThumbsDown size={16} color={Colors.danger} />
                <Text style={styles.quoteDeclineBtnText}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quoteAcceptBtn, acceptQuoteMut.isPending && { opacity: 0.6 }]}
                onPress={() => {
                  Alert.alert(
                    'Accept Quote',
                    `Accept the quote of £${parseFloat(quoteData.amount).toFixed(2)}?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Accept',
                        onPress: () => {
                          acceptQuoteMut.mutate({
                            quoteId: quoteData.id,
                            customerId: user?.id ?? '',
                            customerName: user?.name ?? quoteData.customerName,
                          });
                        },
                      },
                    ]
                  );
                }}
                disabled={acceptQuoteMut.isPending}
                activeOpacity={0.7}
                testID="accept-quote-btn"
              >
                <ThumbsUp size={16} color={Colors.white} />
                <Text style={styles.quoteAcceptBtnText}>
                  {acceptQuoteMut.isPending ? 'Accepting...' : 'Accept Quote'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {quoteData && quoteData.status === 'rejected' && (
          <View style={styles.quoteRejectedCard}>
            <View style={styles.quoteRejectedHeader}>
              <XCircle size={20} color={Colors.danger} />
              <Text style={styles.quoteRejectedTitle}>Quote Declined</Text>
            </View>
            <Text style={styles.quoteRejectedSub}>
              You declined the quote of £{parseFloat(quoteData.amount).toFixed(2)}. Contact admin for further discussion.
            </Text>
          </View>
        )}

        {quoteData && (quoteData.status === 'accepted' || quoteData.status === 'approved') && !quoteData.fullyPaid && (
          <View style={styles.completedPaymentCta}>
            <View style={styles.completedPaymentCtaHeader}>
              <View style={styles.completedPaymentCtaIconWrap}>
                <Banknote size={22} color={Colors.white} />
              </View>
              <View style={styles.completedPaymentCtaTextWrap}>
                <Text style={styles.completedPaymentCtaTitle}>Payment Due</Text>
                <Text style={styles.completedPaymentCtaSub}>
                  {booking.status === 'completed'
                    ? 'This job is complete. Please settle the outstanding balance.'
                    : 'You have accepted the quote. You can make a payment below.'}
                </Text>
              </View>
            </View>
            <View style={styles.completedPaymentCtaAmountRow}>
              <View>
                <Text style={styles.completedPaymentCtaAmountLabel}>Outstanding</Text>
                <Text style={styles.completedPaymentCtaAmount}>
                  £{Math.max(0, parseFloat(quoteData.amount) - parseFloat(quoteData.totalPaid)).toFixed(2)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.completedPaymentCtaBtn}
                onPress={() => {
                  router.push({
                    pathname: '/(customer)/bookings/payment',
                    params: {
                      quoteId: quoteData.id,
                      jobId: quoteData.jobId,
                      amount: quoteData.amount,
                      depositAmount: quoteData.depositAmount,
                      depositPercent: quoteData.depositPercent,
                      totalPaid: quoteData.totalPaid,
                      customerName: quoteData.customerName,
                    },
                  });
                }}
                activeOpacity={0.8}
                testID="completed-pay-now-btn"
              >
                <CreditCard size={18} color={Colors.white} />
                <Text style={styles.completedPaymentCtaBtnText}>
                  {quoteData.depositPaid ? 'Pay Balance' : 'Pay Now'}
                </Text>
                <ChevronRight size={16} color={Colors.white} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {liveData && (
          <View style={styles.liveIndicatorCard}>
            <View style={styles.liveIndicatorRow}>
              <Animated.View style={[styles.liveIndicatorDot, { opacity: liveDotAnim }]} />
              <Text style={styles.liveIndicatorText}>Live Tracking Active</Text>
            </View>
            <Text style={styles.liveIndicatorSub}>
              Changes from the tradesperson appear here instantly
            </Text>
          </View>
        )}
        <View style={styles.serviceCard}>
          <Text style={styles.serviceName}>{booking.service}</Text>
          <Text style={styles.serviceDesc}>{booking.description}</Text>
          <View style={styles.serviceMetaRow}>
            <View style={styles.serviceMeta}>
              <Calendar size={14} color={Colors.gray400} />
              <Text style={styles.serviceMetaText}>{booking.date} · {booking.time}</Text>
            </View>
            <View style={styles.serviceMeta}>
              <MapPin size={14} color={Colors.gray400} />
              <Text style={styles.serviceMetaText} numberOfLines={1}>{booking.address}</Text>
            </View>
            {!!booking.estimatedDuration && (
              <View style={styles.serviceMeta}>
                <Timer size={14} color={Colors.gray400} />
                <Text style={styles.serviceMetaText}>Est. {booking.estimatedDuration}</Text>
              </View>
            )}
          </View>
          {booking.priority === 'emergency' && (
            <View style={styles.emergencyBanner}>
              <AlertTriangle size={14} color={Colors.danger} />
              <Text style={styles.emergencyText}>Emergency Priority</Text>
            </View>
          )}
        </View>

        {!!booking.workerName && (
          <View style={styles.workerCard}>
            <View style={styles.workerCardHeader}>
              <Text style={styles.sectionLabel}>Assigned Worker</Text>
              {!!booking.lastUpdate && (
                <Text style={styles.lastUpdateText}>Updated {booking.lastUpdate}</Text>
              )}
            </View>
            <View style={styles.workerInfo}>
              <View style={styles.workerAvatarWrap}>
                <View style={styles.workerAvatar}>
                  <Text style={styles.workerAvatarText}>
                    {booking.workerName.split(' ').map(n => n[0]).join('')}
                  </Text>
                </View>
                {booking.status === 'in_progress' && (
                  <View style={styles.onlineDot} />
                )}
              </View>
              <View style={styles.workerDetails}>
                <Text style={styles.workerName}>{booking.workerName}</Text>
                {!!booking.workerSpecialty && (
                  <Text style={styles.workerSpecialty}>{booking.workerSpecialty}</Text>
                )}
                <View style={styles.workerStatsRow}>
                  {!!booking.workerRating && (
                    <View style={styles.workerStat}>
                      <Star size={12} color="#F59E0B" fill="#F59E0B" />
                      <Text style={styles.workerStatText}>{booking.workerRating}</Text>
                    </View>
                  )}
                  {!!booking.workerJobsCompleted && (
                    <View style={styles.workerStat}>
                      <Briefcase size={12} color={Colors.gray400} />
                      <Text style={styles.workerStatText}>{booking.workerJobsCompleted} jobs</Text>
                    </View>
                  )}
                  <View style={styles.workerStat}>
                    <Shield size={12} color={Colors.success} />
                    <Text style={[styles.workerStatText, { color: Colors.success }]}>Verified</Text>
                  </View>
                </View>
              </View>
            </View>
            {booking.status !== 'completed' && booking.status !== 'cancelled' && (
              <View style={styles.contactActions}>
                <TouchableOpacity
                  style={styles.contactBtn}
                  onPress={handleCall}
                  activeOpacity={0.7}
                  testID="call-worker-btn"
                >
                  <Phone size={18} color={Colors.white} />
                  <Text style={styles.contactBtnText}>Call</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.contactBtn, styles.contactBtnSecondary]}
                  onPress={handleMessage}
                  activeOpacity={0.7}
                  testID="message-worker-btn"
                >
                  <MessageSquare size={18} color={Colors.primary} />
                  <Text style={[styles.contactBtnText, styles.contactBtnSecondaryText]}>Message</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {quoteData && (quoteData.status === 'accepted' || quoteData.status === 'approved') && (
          <View style={styles.quotePaymentCard}>
            <View style={styles.quotePaymentHeader}>
              <View style={styles.quotePaymentHeaderLeft}>
                <View style={styles.quoteIconWrap}>
                  <Receipt size={16} color={Colors.white} />
                </View>
                <Text style={styles.sectionLabel}>Quote & Payment</Text>
              </View>
              {quoteData.fullyPaid && (
                <View style={styles.paidBadge}>
                  <CheckCircle2 size={12} color={Colors.success} />
                  <Text style={styles.paidBadgeText}>Paid</Text>
                </View>
              )}
              {!quoteData.fullyPaid && quoteData.depositPaid && (
                <View style={[styles.paidBadge, { backgroundColor: '#FEF3C7' }]}>
                  <Banknote size={12} color={Colors.accent} />
                  <Text style={[styles.paidBadgeText, { color: Colors.accent }]}>Deposit Paid</Text>
                </View>
              )}
              {!quoteData.fullyPaid && !quoteData.depositPaid && (
                <View style={[styles.paidBadge, { backgroundColor: '#DBEAFE' }]}>
                  <CheckCircle2 size={12} color={Colors.info} />
                  <Text style={[styles.paidBadgeText, { color: Colors.info }]}>Accepted</Text>
                </View>
              )}
            </View>

            <View style={styles.quoteAmountSection}>
              <View style={styles.quoteMainAmount}>
                <Text style={styles.quoteMainLabel}>Total Quote</Text>
                <Text style={styles.quoteMainValue}>£{parseFloat(quoteData.amount).toFixed(2)}</Text>
              </View>
              <View style={styles.quoteAmountDivider} />
              <View style={styles.quoteAmountDetails}>
                <View style={styles.quoteDetailRow}>
                  <Text style={styles.quoteDetailLabel}>Deposit ({quoteData.depositPercent}%)</Text>
                  <Text style={styles.quoteDetailValue}>£{parseFloat(quoteData.depositAmount).toFixed(2)}</Text>
                </View>
                <View style={styles.quoteDetailRow}>
                  <Text style={styles.quoteDetailLabel}>Paid</Text>
                  <Text style={[styles.quoteDetailValue, { color: Colors.success }]}>£{parseFloat(quoteData.totalPaid).toFixed(2)}</Text>
                </View>
                <View style={styles.quoteDetailRow}>
                  <Text style={styles.quoteDetailLabel}>Remaining</Text>
                  <Text style={[styles.quoteDetailValue, {
                    color: parseFloat(quoteData.totalPaid) >= parseFloat(quoteData.amount) ? Colors.success : Colors.danger
                  }]}>
                    £{Math.max(0, parseFloat(quoteData.amount) - parseFloat(quoteData.totalPaid)).toFixed(2)}
                  </Text>
                </View>
              </View>
            </View>

            {!!quoteData.description && (
              <View style={styles.quoteDescWrap}>
                <Text style={styles.quoteDescText}>{quoteData.description}</Text>
              </View>
            )}

            {quoteData.payments && quoteData.payments.length > 0 && (
              <View style={styles.paymentHistorySection}>
                <Text style={styles.paymentHistoryTitle}>Payment History</Text>
                {quoteData.payments.map((p: { id: string; amount: string; method: string; cardLast4?: string | null; createdAt: string }) => (
                  <View key={p.id} style={styles.paymentHistoryItem}>
                    <View style={styles.paymentHistoryLeft}>
                      <View style={styles.paymentHistoryDot} />
                      <View>
                        <Text style={styles.paymentHistoryMethod}>
                          {p.method.replace(/_/g, ' ')}
                          {p.cardLast4 ? ` ····${p.cardLast4}` : ''}
                        </Text>
                        <Text style={styles.paymentHistoryDate}>
                          {new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.paymentHistoryAmount}>£{parseFloat(p.amount).toFixed(2)}</Text>
                  </View>
                ))}
              </View>
            )}

            {!quoteData.fullyPaid && (
              <TouchableOpacity
                style={styles.payNowBtn}
                onPress={() => {
                  router.push({
                    pathname: '/(customer)/bookings/payment',
                    params: {
                      quoteId: quoteData.id,
                      jobId: quoteData.jobId,
                      amount: quoteData.amount,
                      depositAmount: quoteData.depositAmount,
                      depositPercent: quoteData.depositPercent,
                      totalPaid: quoteData.totalPaid,
                      customerName: quoteData.customerName,
                    },
                  });
                }}
                activeOpacity={0.8}
                testID="pay-now-btn"
              >
                <Lock size={16} color={Colors.white} />
                <Text style={styles.payNowBtnText}>
                  {quoteData.depositPaid ? 'Pay Remaining Balance' : 'Pay Deposit Now'}
                </Text>
                <ChevronRight size={16} color={Colors.white} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {!quoteData && !isCreatingQuote && (
          <View style={styles.jobCostCard}>
            <View style={styles.jobCostHeader}>
              <View style={styles.jobCostIconWrap}>
                <Banknote size={16} color={Colors.white} />
              </View>
              <Text style={styles.sectionLabel}>Job Cost</Text>
            </View>
            {booking.quotedPrice ? (
              <View style={styles.jobCostBody}>
                <View style={styles.jobCostAmountRow}>
                  <Text style={styles.jobCostAmountLabel}>Estimated Price</Text>
                  <Text style={styles.jobCostAmountValue}>£{booking.quotedPrice}</Text>
                </View>
                <Text style={styles.jobCostNote}>
                  A quote has been set for this job. Tap below to view and accept it.
                </Text>
                <TouchableOpacity
                  style={styles.viewQuoteBtn}
                  onPress={handleCreateAndShowQuote}
                  activeOpacity={0.8}
                  testID="view-quote-btn"
                >
                  <Receipt size={16} color={Colors.white} />
                  <Text style={styles.viewQuoteBtnText}>View & Accept Quote</Text>
                  <ChevronRight size={16} color={Colors.white} />
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.jobCostBody}>
                <View style={styles.jobCostPendingRow}>
                  <Clock size={16} color={Colors.accent} />
                  <Text style={styles.jobCostPendingText}>Quote pending</Text>
                </View>
                <Text style={styles.jobCostNote}>
                  The admin will issue a quote for this job. You'll need to accept the quote before you can make a payment.
                </Text>
              </View>
            )}
          </View>
        )}

        {!quoteData && isCreatingQuote && (
          <View style={styles.jobCostCard}>
            <View style={styles.jobCostHeader}>
              <View style={styles.jobCostIconWrap}>
                <Banknote size={16} color={Colors.white} />
              </View>
              <Text style={styles.sectionLabel}>Loading Quote...</Text>
            </View>
            <View style={styles.jobCostBody}>
              <Text style={styles.jobCostNote}>Fetching your quote details, please wait...</Text>
            </View>
          </View>
        )}

        {booking.timeline && booking.timeline.length > 0 && (
          <View style={styles.timelineCard}>
            <Text style={styles.sectionLabel}>Job Timeline</Text>
            <View style={styles.timelineList}>
              {booking.timeline.map((item, index) => {
                const isLast = index === booking.timeline!.length - 1;
                return (
                  <View key={item.id} style={styles.timelineItem}>
                    <View style={styles.timelineLeft}>
                      {!isLast && (
                        <View
                          style={[
                            styles.timelineLine,
                            {
                              backgroundColor:
                                item.status === 'completed' ? Colors.success + '40' : Colors.gray200,
                            },
                          ]}
                        />
                      )}
                      {item.status === 'completed' ? (
                        <CheckCircle2 size={20} color={Colors.success} />
                      ) : item.status === 'current' ? (
                        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                          <CircleDot size={20} color={Colors.info} />
                        </Animated.View>
                      ) : (
                        <Circle size={20} color={Colors.gray300} />
                      )}
                    </View>
                    <View style={[styles.timelineContent, isLast && { paddingBottom: 0 }]}>
                      <Text
                        style={[
                          styles.timelineEvent,
                          item.status === 'upcoming' && { color: Colors.gray400 },
                        ]}
                      >
                        {item.event}
                      </Text>
                      {item.timestamp ? (
                        <Text style={styles.timelineTime}>{item.timestamp}</Text>
                      ) : null}
                      {item.note ? (
                        <Text style={styles.timelineNote}>{item.note}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {!!booking.estimatedArrival && booking.status !== 'completed' && (
          <View style={styles.etaCard}>
            <View style={styles.etaCardInner}>
              <View style={styles.etaIconWrap}>
                <Clock size={20} color={Colors.accent} />
              </View>
              <View style={styles.etaDetails}>
                <Text style={styles.etaCardLabel}>Estimated Arrival</Text>
                <Text style={styles.etaCardValue}>{booking.estimatedArrival}</Text>
              </View>
              <ChevronRight size={18} color={Colors.gray300} />
            </View>
          </View>
        )}

        {booking.evidence && booking.evidence.length > 0 && (
          <View style={styles.evidenceCard}>
            <View style={styles.evidenceHeader}>
              <View style={styles.evidenceHeaderLeft}>
                <View style={styles.evidenceIconWrap}>
                  <Camera size={16} color={Colors.white} />
                </View>
                <Text style={styles.sectionLabel}>Work Evidence</Text>
              </View>
              <View style={styles.evidenceCountBadge}>
                <Text style={styles.evidenceCountText}>{booking.evidence.length} items</Text>
              </View>
            </View>

            <View style={styles.evidenceFilterRow}>
              {(['before_photo', 'after_photo', 'video', 'receipt'] as const).map((type) => {
                const count = booking.evidence!.filter(e => e.type === type).length;
                if (count === 0) return null;
                const config = getEvidenceTypeConfig(type);
                return (
                  <View key={type} style={[styles.evidenceFilterChip, { backgroundColor: config.bg }]}>
                    <config.icon size={12} color={config.color} />
                    <Text style={[styles.evidenceFilterText, { color: config.color }]}>{config.label} ({count})</Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.evidenceGrid}>
              {booking.evidence.map((item) => {
                const config = getEvidenceTypeConfig(item.type);
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.evidenceItem}
                    onPress={() => setSelectedImage(item.uri)}
                    activeOpacity={0.8}
                    testID={`evidence-${item.id}`}
                  >
                    <Image source={{ uri: item.uri }} style={styles.evidenceImage} />
                    <View style={[styles.evidenceTypeBadge, { backgroundColor: config.color }]}>
                      <config.icon size={10} color={Colors.white} />
                      <Text style={styles.evidenceTypeText}>{config.label}</Text>
                    </View>
                    {item.caption && (
                      <View style={styles.evidenceCaptionWrap}>
                        <Text style={styles.evidenceCaption} numberOfLines={2}>{item.caption}</Text>
                        <Text style={styles.evidenceTimestamp}>
                          {item.timestamp ? new Date(item.timestamp).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Review & Rating - only for completed jobs */}
        {booking.status === 'completed' && !hasReviewed && (
          <TouchableOpacity
            style={styles.reviewBtn}
            onPress={() => setShowReviewModal(true)}
            activeOpacity={0.8}
            testID="leave-review-btn"
          >
            <Star size={18} color="#F59E0B" fill="#F59E0B" />
            <Text style={styles.reviewBtnText}>Leave a Review</Text>
          </TouchableOpacity>
        )}

        {hasReviewed && reviewQuery.data && (
          <View style={styles.reviewCard}>
            <View style={styles.reviewCardHeader}>
              <Star size={16} color="#F59E0B" fill="#F59E0B" />
              <Text style={styles.sectionLabel}>Your Review</Text>
            </View>
            <View style={styles.reviewStarsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  size={20}
                  color="#F59E0B"
                  fill={s <= reviewQuery.data!.rating ? '#F59E0B' : 'transparent'}
                />
              ))}
              <Text style={styles.reviewRatingText}>{reviewQuery.data.rating}/5</Text>
            </View>
            {!!reviewQuery.data.comment && (
              <Text style={styles.reviewCommentText}>{reviewQuery.data.comment}</Text>
            )}
          </View>
        )}

        {/* Dispute / Support */}
        {booking.status !== 'cancelled' && (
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

        {!!booking.completionNotes && (
          <View style={styles.completionNotesCard}>
            <View style={styles.completionNotesHeader}>
              <View style={styles.completionNotesIconWrap}>
                <FileText size={16} color={Colors.white} />
              </View>
              <Text style={styles.sectionLabel}>Worker’s Completion Notes</Text>
            </View>
            <View style={styles.completionNotesBg}>
              <Text style={styles.completionNotesText}>{booking.completionNotes}</Text>
            </View>
            {!!booking.workerName && (
              <View style={styles.completionNotesFooter}>
                <View style={styles.completionNotesAvatar}>
                  <Text style={styles.completionNotesAvatarText}>
                    {booking.workerName.split(' ').map(n => n[0]).join('')}
                  </Text>
                </View>
                <Text style={styles.completionNotesAuthor}>{booking.workerName}</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {quoteData && (quoteData.status === 'accepted' || quoteData.status === 'approved') && !quoteData.fullyPaid && (
        <View style={styles.stickyPayBar}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.stickyPayBarInner}>
              <View style={styles.stickyPayBarLeft}>
                <Text style={styles.stickyPayBarLabel}>Outstanding</Text>
                <Text style={styles.stickyPayBarAmount}>
                  £{Math.max(0, parseFloat(quoteData.amount) - parseFloat(quoteData.totalPaid)).toFixed(2)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.stickyPayBtn}
                onPress={() => {
                  router.push({
                    pathname: '/(customer)/bookings/payment',
                    params: {
                      quoteId: quoteData.id,
                      jobId: quoteData.jobId,
                      amount: quoteData.amount,
                      depositAmount: quoteData.depositAmount,
                      depositPercent: quoteData.depositPercent,
                      totalPaid: quoteData.totalPaid,
                      customerName: quoteData.customerName,
                    },
                  });
                }}
                activeOpacity={0.8}
                testID="sticky-pay-btn"
              >
                <CreditCard size={18} color={Colors.white} />
                <Text style={styles.stickyPayBtnText}>
                  {quoteData.depositPaid ? 'Pay Balance' : 'Pay Now'}
                </Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      )}

      {quoteData && quoteData.status === 'pending' && (
        <View style={styles.stickyPayBar}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.stickyPayBarInner}>
              <View style={styles.stickyPayBarLeft}>
                <Text style={styles.stickyPayBarLabel}>Quote</Text>
                <Text style={styles.stickyPayBarAmount}>£{parseFloat(quoteData.amount).toFixed(2)}</Text>
              </View>
              <TouchableOpacity
                style={[styles.stickyPayBtn, { backgroundColor: Colors.success }]}
                onPress={() => {
                  Alert.alert(
                    'Accept Quote',
                    `Accept the quote of £${parseFloat(quoteData.amount).toFixed(2)}?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Accept',
                        onPress: () => {
                          acceptQuoteMut.mutate({
                            quoteId: quoteData.id,
                            customerId: user?.id ?? '',
                            customerName: user?.name ?? quoteData.customerName,
                          });
                        },
                      },
                    ]
                  );
                }}
                disabled={acceptQuoteMut.isPending}
                activeOpacity={0.8}
                testID="sticky-accept-btn"
              >
                <ThumbsUp size={18} color={Colors.white} />
                <Text style={styles.stickyPayBtnText}>
                  {acceptQuoteMut.isPending ? 'Accepting...' : 'Accept Quote'}
                </Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      )}

      {/* Review Modal */}
      <Modal visible={showReviewModal} transparent animationType="slide">
        <View style={styles.reviewModalOverlay}>
          <View style={styles.reviewModalCard}>
            <Text style={styles.reviewModalTitle}>Rate the Tradesperson</Text>
            <Text style={styles.reviewModalSub}>How was your experience with {booking?.workerName}?</Text>
            <View style={styles.reviewStarsInput}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setReviewRating(s)} testID={`star-${s}`}>
                  <Star
                    size={36}
                    color="#F59E0B"
                    fill={s <= reviewRating ? '#F59E0B' : 'transparent'}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.reviewInput}
              placeholder="Add a comment (optional)..."
              placeholderTextColor={Colors.gray400}
              value={reviewComment}
              onChangeText={setReviewComment}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              testID="review-comment-input"
            />
            <View style={styles.reviewModalActions}>
              <TouchableOpacity
                style={styles.reviewModalCancel}
                onPress={() => { setShowReviewModal(false); setReviewRating(0); setReviewComment(''); }}
              >
                <Text style={styles.reviewModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.reviewModalSubmit, reviewRating === 0 && { opacity: 0.5 }]}
                disabled={reviewRating === 0 || isSubmittingReview}
                onPress={async () => {
                  if (!booking || reviewRating === 0) return;
                  setIsSubmittingReview(true);
                  try {
                    await trpcClient.reviews.create.mutate({
                      jobId: booking.id,
                      customerId: user?.id ?? '',
                      workerId: booking.workerId ?? '',
                      rating: reviewRating,
                      comment: reviewComment.trim() || undefined,
                    });
                    setShowReviewModal(false);
                    setHasReviewed(true);
                    reviewQuery.refetch();
                    Alert.alert('Thank you!', 'Your review has been submitted.');
                  } catch (err: any) {
                    Alert.alert('Error', err?.message ?? 'Failed to submit review.');
                  } finally {
                    setIsSubmittingReview(false);
                  }
                }}
                testID="submit-review-btn"
              >
                <Text style={styles.reviewModalSubmitText}>{isSubmittingReview ? 'Submitting...' : 'Submit Review'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Dispute Modal */}
      <Modal visible={showDisputeModal} transparent animationType="slide">
        <View style={styles.reviewModalOverlay}>
          <View style={styles.reviewModalCard}>
            <Text style={styles.reviewModalTitle}>Raise a Dispute</Text>
            <Text style={styles.reviewModalSub}>Describe the issue with this job</Text>
            <TextInput
              style={styles.reviewInput}
              placeholder="Describe the issue in detail..."
              placeholderTextColor={Colors.gray400}
              value={disputeReason}
              onChangeText={setDisputeReason}
              multiline
              numberOfLines={5}
              textAlignVertical="top"
              testID="dispute-reason-input"
            />
            <View style={styles.reviewModalActions}>
              <TouchableOpacity
                style={styles.reviewModalCancel}
                onPress={() => { setShowDisputeModal(false); setDisputeReason(''); }}
              >
                <Text style={styles.reviewModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.reviewModalSubmit, { backgroundColor: Colors.accent }]}
                disabled={isSubmittingDispute}
                onPress={async () => {
                  if (!disputeReason.trim()) {
                    Alert.alert('Required', 'Please describe the issue.');
                    return;
                  }
                  setIsSubmittingDispute(true);
                  try {
                    await trpcClient.jobs.createDispute.mutate({
                      jobId: booking?.id ?? '',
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
                testID="submit-dispute-btn"
              >
                <Text style={styles.reviewModalSubmitText}>{isSubmittingDispute ? 'Submitting...' : 'Submit Dispute'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Decline Quote Modal */}
      <Modal visible={showDeclineModal} transparent animationType="slide">
        <View style={styles.reviewModalOverlay}>
          <View style={styles.reviewModalCard}>
            <Text style={styles.reviewModalTitle}>Decline Quote</Text>
            <Text style={styles.reviewModalSub}>Let us know why you're declining this quote (optional)</Text>
            <TextInput
              style={styles.reviewInput}
              placeholder="Reason for declining..."
              placeholderTextColor={Colors.gray400}
              value={declineReason}
              onChangeText={setDeclineReason}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              testID="decline-reason-input"
            />
            <View style={styles.reviewModalActions}>
              <TouchableOpacity
                style={styles.reviewModalCancel}
                onPress={() => { setShowDeclineModal(false); setDeclineReason(''); }}
              >
                <Text style={styles.reviewModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.reviewModalSubmit, { backgroundColor: Colors.danger }]}
                disabled={declineQuoteMut.isPending}
                onPress={() => {
                  if (!quoteData) return;
                  declineQuoteMut.mutate({
                    quoteId: quoteData.id,
                    customerId: user?.id ?? '',
                    customerName: user?.name ?? quoteData.customerName,
                    reason: declineReason.trim() || undefined,
                  });
                }}
                testID="submit-decline-btn"
              >
                <Text style={styles.reviewModalSubmitText}>
                  {declineQuoteMut.isPending ? 'Declining...' : 'Decline Quote'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={!!selectedImage} transparent animationType="fade">
        <TouchableOpacity
          style={styles.imageModalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedImage(null)}
        >
          <View style={styles.imageModalContent}>
            {selectedImage && (
              <Image source={{ uri: selectedImage }} style={styles.imageModalImage} resizeMode="contain" />
            )}
          </View>
          <TouchableOpacity style={styles.imageModalClose} onPress={() => setSelectedImage(null)}>
            <Text style={styles.imageModalCloseText}>Close</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const getEvidenceTypeConfig = (type: string) => {
  switch (type) {
    case 'before_photo':
      return { label: 'Before', color: '#7C3AED', bg: '#EDE9FE', icon: Camera };
    case 'after_photo':
      return { label: 'After', color: Colors.success, bg: Colors.successLight, icon: Camera };
    case 'video':
      return { label: 'Video', color: Colors.info, bg: Colors.infoLight, icon: Video };
    case 'receipt':
      return { label: 'Receipt', color: '#D97706', bg: '#FEF3C7', icon: Receipt };
    default:
      return { label: type, color: Colors.gray500, bg: Colors.gray100, icon: ImageIcon };
  }
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  headerBg: {
    backgroundColor: Colors.primary,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  headerJobIdBadge: {
    width: 'auto',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  headerJobIdText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.white,
    letterSpacing: 0.5,
  },
  statusHero: {
    alignItems: 'center',
    marginBottom: 20,
  },
  statusIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  statusHeroLabel: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: Colors.white,
    marginBottom: 4,
  },
  etaText: {
    fontSize: 14,
    color: Colors.gray300,
    fontWeight: '500' as const,
  },
  progressBarWrap: {
    marginTop: 4,
  },
  progressBarBg: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 6,
    borderRadius: 3,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  progressText: {
    fontSize: 12,
    color: Colors.gray300,
    fontWeight: '500' as const,
  },
  progressPercent: {
    fontSize: 12,
    color: Colors.accent,
    fontWeight: '700' as const,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 100,
    gap: 14,
  },
  serviceCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  serviceName: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 6,
  },
  serviceDesc: {
    fontSize: 14,
    color: Colors.gray500,
    lineHeight: 20,
    marginBottom: 14,
  },
  serviceMetaRow: {
    gap: 8,
  },
  serviceMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  serviceMetaText: {
    fontSize: 13,
    color: Colors.gray500,
    flex: 1,
  },
  emergencyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.dangerLight,
    backgroundColor: Colors.dangerLight,
    marginHorizontal: -18,
    marginBottom: -18,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  emergencyText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: Colors.danger,
  },
  workerCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  workerCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.gray700,
  },
  lastUpdateText: {
    fontSize: 11,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  workerInfo: {
    flexDirection: 'row',
    gap: 14,
  },
  workerAvatarWrap: {
    position: 'relative',
  },
  workerAvatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  workerAvatarText: {
    fontSize: 18,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  onlineDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.success,
    borderWidth: 2.5,
    borderColor: Colors.white,
  },
  workerDetails: {
    flex: 1,
  },
  workerName: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 2,
  },
  workerSpecialty: {
    fontSize: 12,
    color: Colors.gray500,
    marginBottom: 8,
  },
  workerStatsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  workerStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  workerStatText: {
    fontSize: 12,
    color: Colors.gray500,
    fontWeight: '600' as const,
  },
  contactActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  contactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
  },
  contactBtnText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  contactBtnSecondary: {
    backgroundColor: Colors.gray50,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  contactBtnSecondaryText: {
    color: Colors.primary,
  },
  jobCostCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  jobCostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  jobCostIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  jobCostBody: {
    gap: 6,
  },
  jobCostAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  jobCostAmountLabel: {
    fontSize: 13,
    color: Colors.gray500,
    fontWeight: '500' as const,
  },
  jobCostAmountValue: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  jobCostPendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  jobCostPendingText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
  jobCostNote: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
    marginTop: 8,
    lineHeight: 18,
  },
  paymentCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  paymentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  paymentLabel: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  paymentAmount: {
    fontSize: 18,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  paymentBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  paymentBadgeText: {
    fontSize: 12,
    fontWeight: '700' as const,
  },
  timelineCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  timelineList: {
    marginTop: 14,
  },
  timelineItem: {
    flexDirection: 'row',
    gap: 12,
  },
  timelineLeft: {
    alignItems: 'center',
    width: 20,
  },
  timelineLine: {
    position: 'absolute',
    top: 24,
    bottom: 0,
    width: 2,
    borderRadius: 1,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 20,
  },
  timelineEvent: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.gray700,
    marginBottom: 2,
  },
  timelineTime: {
    fontSize: 11,
    color: Colors.gray400,
    fontWeight: '500' as const,
    marginBottom: 2,
  },
  timelineNote: {
    fontSize: 12,
    color: Colors.gray500,
    fontStyle: 'italic' as const,
    marginTop: 2,
  },
  etaCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  etaCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  etaIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  etaDetails: {
    flex: 1,
  },
  etaCardLabel: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  etaCardValue: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: Colors.gray400,
  },
  evidenceCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  evidenceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  evidenceHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  evidenceIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#7C3AED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  evidenceCountBadge: {
    backgroundColor: Colors.gray100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  evidenceCountText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.gray500,
  },
  evidenceFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  evidenceFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  evidenceFilterText: {
    fontSize: 11,
    fontWeight: '600' as const,
  },
  evidenceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  evidenceItem: {
    width: '47%' as unknown as number,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Colors.gray50,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  evidenceImage: {
    width: '100%',
    height: 110,
    backgroundColor: Colors.gray200,
  },
  evidenceTypeBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  evidenceTypeText: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  evidenceCaptionWrap: {
    padding: 10,
    gap: 3,
  },
  evidenceCaption: {
    fontSize: 12,
    color: Colors.gray700,
    fontWeight: '500' as const,
    lineHeight: 16,
  },
  evidenceTimestamp: {
    fontSize: 10,
    color: Colors.gray400,
  },
  completionNotesCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  completionNotesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  completionNotesIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  completionNotesBg: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 3,
    borderLeftColor: Colors.success,
  },
  completionNotesText: {
    fontSize: 14,
    color: Colors.gray700,
    lineHeight: 21,
  },
  completionNotesFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  completionNotesAvatar: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  completionNotesAvatarText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  completionNotesAuthor: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalContent: {
    width: '90%',
    height: '70%',
  },
  imageModalImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  imageModalClose: {
    marginTop: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
  },
  imageModalCloseText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  quotePaymentCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  quotePaymentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  quotePaymentHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quoteIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  paidBadgeText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.success,
  },
  quoteAmountSection: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  quoteMainAmount: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  quoteMainLabel: {
    fontSize: 14,
    color: Colors.gray500,
    fontWeight: '500' as const,
  },
  quoteMainValue: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  quoteAmountDivider: {
    height: 1,
    backgroundColor: Colors.gray200,
    marginBottom: 12,
  },
  quoteAmountDetails: {
    gap: 8,
  },
  quoteDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quoteDetailLabel: {
    fontSize: 13,
    color: Colors.gray500,
    fontWeight: '500' as const,
  },
  quoteDetailValue: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.gray700,
  },
  quoteDescWrap: {
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    borderLeftWidth: 3,
    borderLeftColor: Colors.info,
  },
  quoteDescText: {
    fontSize: 13,
    color: Colors.gray600,
    lineHeight: 19,
  },
  paymentHistorySection: {
    marginBottom: 14,
  },
  paymentHistoryTitle: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: Colors.gray600,
    marginBottom: 10,
  },
  paymentHistoryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  paymentHistoryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  paymentHistoryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  paymentHistoryMethod: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray700,
    textTransform: 'capitalize' as const,
  },
  paymentHistoryDate: {
    fontSize: 11,
    color: Colors.gray400,
    marginTop: 2,
  },
  paymentHistoryAmount: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.success,
  },
  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.success,
    paddingVertical: 14,
    borderRadius: 12,
  },
  payNowBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  liveBanner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    backgroundColor: Colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.white,
  },
  liveBannerText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  liveIndicatorCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  liveIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  liveIndicatorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveIndicatorText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.success,
  },
  liveIndicatorSub: {
    fontSize: 12,
    color: '#16A34A',
    paddingLeft: 16,
  },
  reviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderRadius: 16,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: '#F59E0B40',
  },
  reviewBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: '#92400E',
  },
  reviewCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  reviewCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  reviewStarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  reviewRatingText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.gray700,
    marginLeft: 8,
  },
  reviewCommentText: {
    fontSize: 14,
    color: Colors.gray600,
    lineHeight: 20,
    fontStyle: 'italic' as const,
  },
  disputeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.accent + '40',
  },
  disputeBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  completedPaymentCta: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 2,
    borderColor: Colors.success,
    shadowColor: Colors.success,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  completedPaymentCtaHeader: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  completedPaymentCtaIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  completedPaymentCtaTextWrap: {
    flex: 1,
  },
  completedPaymentCtaTitle: {
    fontSize: 17,
    fontWeight: '800' as const,
    color: Colors.gray800,
    marginBottom: 2,
  },
  completedPaymentCtaSub: {
    fontSize: 13,
    color: Colors.gray500,
    lineHeight: 18,
  },
  completedPaymentCtaAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 14,
  },
  completedPaymentCtaAmountLabel: {
    fontSize: 12,
    color: Colors.gray500,
    fontWeight: '500' as const,
    marginBottom: 2,
  },
  completedPaymentCtaAmount: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: Colors.success,
  },
  completedPaymentCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.success,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
  },
  completedPaymentCtaBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  reviewModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  reviewModalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
  },
  reviewModalTitle: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: Colors.gray800,
    marginBottom: 4,
  },
  reviewModalSub: {
    fontSize: 14,
    color: Colors.gray500,
    marginBottom: 20,
  },
  reviewStarsInput: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 20,
  },
  reviewInput: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: Colors.gray700,
    minHeight: 100,
    borderWidth: 1,
    borderColor: Colors.gray200,
    marginBottom: 16,
  },
  reviewModalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  reviewModalCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
  },
  reviewModalCancelText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  reviewModalSubmit: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  reviewModalSubmitText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  quoteAcceptCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 2,
    borderColor: Colors.accent,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  quoteAcceptHeader: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  quoteAcceptIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quoteAcceptTextWrap: {
    flex: 1,
  },
  quoteAcceptTitle: {
    fontSize: 17,
    fontWeight: '800' as const,
    color: Colors.gray800,
    marginBottom: 2,
  },
  quoteAcceptSub: {
    fontSize: 13,
    color: Colors.gray500,
    lineHeight: 18,
  },
  quoteAcceptAmountBox: {
    backgroundColor: '#FFFBF0',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.accent + '30',
  },
  quoteAcceptAmountLabel: {
    fontSize: 12,
    color: Colors.gray500,
    fontWeight: '500' as const,
    marginBottom: 4,
  },
  quoteAcceptAmountValue: {
    fontSize: 32,
    fontWeight: '800' as const,
    color: Colors.primary,
    marginBottom: 6,
  },
  quoteAcceptDepositRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quoteAcceptDepositText: {
    fontSize: 13,
    color: Colors.gray500,
    fontWeight: '600' as const,
  },
  quoteAcceptDescWrap: {
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    borderLeftWidth: 3,
    borderLeftColor: Colors.info,
  },
  quoteAcceptDescText: {
    fontSize: 13,
    color: Colors.gray600,
    lineHeight: 19,
  },
  quoteAcceptActions: {
    flexDirection: 'row',
    gap: 10,
  },
  quoteDeclineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.dangerLight,
    borderWidth: 1,
    borderColor: Colors.danger + '30',
  },
  quoteDeclineBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.danger,
  },
  quoteAcceptBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.success,
  },
  quoteAcceptBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  quoteRejectedCard: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.danger + '30',
  },
  quoteRejectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  quoteRejectedTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.danger,
  },
  quoteRejectedSub: {
    fontSize: 13,
    color: Colors.gray600,
    lineHeight: 19,
  },
  viewQuoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.accent,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 14,
  },
  viewQuoteBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  stickyPayBar: {
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
    paddingHorizontal: 20,
    paddingTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
  stickyPayBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
  },
  stickyPayBarLeft: {
    gap: 2,
  },
  stickyPayBarLabel: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  stickyPayBarAmount: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: Colors.primary,
  },
  stickyPayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.info,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  stickyPayBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.white,
  },
});
