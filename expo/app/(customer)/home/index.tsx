import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Linking,
  Platform,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Shield,
  Phone,
  Wrench,
  HardHat,
  Building2,
  Store,
  Monitor,
  Siren,
  ChevronRight,
  Clock,
  MapPin,
  Zap,
  Droplets,
  X,
  CheckCircle,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { services, serviceDetails } from '@/mocks/services';
import { trpcClient } from '@/lib/trpc';
import { scheduleLocalNotification } from '@/utils/notifications';


const iconMap: Record<string, React.ComponentType<{ size: number; color: string }>> = {
  Wrench,
  HardHat,
  Building2,
  Store,
  Monitor,
  Siren,
  Zap,
  Droplets,
};

interface DBBooking {
  id: string;
  service: string;
  description: string;
  status: string;
  date: string;
  time: string;
  address: string;
  workerName: string;
  priority: string;
  estimatedDuration: string;
}

export default function CustomerHomeScreen() {
  const { user } = useAuth();
  const _router = useRouter();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [activeBooking, setActiveBooking] = useState<DBBooking | null>(null);
  const [showQuoteModal, setShowQuoteModal] = useState<boolean>(false);
  const [quoteService, setQuoteService] = useState<string>('');
  const [quoteDescription, setQuoteDescription] = useState<string>('');
  const [quoteAddress, setQuoteAddress] = useState<string>('');
  const [quoteDate, setQuoteDate] = useState<string>('');
  const [isSubmittingQuote, setIsSubmittingQuote] = useState<boolean>(false);
  const [showServicePicker, setShowServicePicker] = useState<boolean>(false);
  const [selectedServiceDetail, setSelectedServiceDetail] = useState<string | null>(null);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const fetchActive = async () => {
      try {
        const result = await trpcClient.jobs.getCustomerJobs.query({
          customerId: user.id,
          customerName: user.name,
        });
        if (cancelled) return;
        const active = (result as DBBooking[]).find(
          (b) => b.status === 'in_progress' || b.status === 'confirmed' || b.status === 'pending'
        );
        setActiveBooking(active ?? null);
        console.log('[CustomerHome] Active booking:', active?.id ?? 'none');
      } catch (err: any) {
        console.log('[CustomerHome] Skipping bookings fetch:', err?.message);
      }
    };
    void fetchActive();
    const interval = setInterval(() => { void fetchActive(); }, 60000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [user?.id, user?.name]);

  const firstName = user?.name?.split(' ')[0] ?? 'there';

  const handleEmergencyCall = () => {
    if (Platform.OS === 'web') {
      window.open('tel:+447510601301', '_self');
    } else {
      void Linking.openURL('tel:+447510601301');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'in_progress': return Colors.info;
      case 'confirmed': return Colors.success;
      case 'completed': return Colors.gray500;
      default: return Colors.accent;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'in_progress': return 'In Progress';
      case 'confirmed': return 'Confirmed';
      case 'completed': return 'Completed';
      case 'pending': return 'Pending';
      default: return status;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.greeting}>Hello, {firstName}</Text>
              <Text style={styles.subGreeting}>What do you need today?</Text>
            </View>
            <View style={styles.logoBadge}>
              <Shield size={22} color={Colors.accent} />
            </View>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={{ opacity: fadeAnim }}>
          <TouchableOpacity
            style={styles.emergencyCard}
            activeOpacity={0.85}
            onPress={handleEmergencyCall}
          >
            <View style={styles.emergencyLeft}>
              <View style={styles.emergencyIconWrap}>
                <Phone size={20} color={Colors.white} />
              </View>
              <View>
                <Text style={styles.emergencyTitle}>24/7 Emergency</Text>
                <Text style={styles.emergencyNumber}>+44 7510 601301</Text>
              </View>
            </View>
            <Text style={styles.emergencyCallText}>Call Now</Text>
          </TouchableOpacity>

          {activeBooking && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Active Booking</Text>
              <TouchableOpacity style={styles.activeBookingCard} activeOpacity={0.8}>
                <View style={styles.bookingTop}>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(activeBooking.status) + '18' }]}>
                    <View style={[styles.statusDot, { backgroundColor: getStatusColor(activeBooking.status) }]} />
                    <Text style={[styles.statusText, { color: getStatusColor(activeBooking.status) }]}>
                      {getStatusLabel(activeBooking.status)}
                    </Text>
                  </View>
                  {activeBooking.priority === 'emergency' && (
                    <View style={styles.urgentBadge}>
                      <Text style={styles.urgentText}>URGENT</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.bookingService}>{activeBooking.service}</Text>
                <Text style={styles.bookingDesc} numberOfLines={1}>{activeBooking.description}</Text>
                <View style={styles.bookingMeta}>
                  <View style={styles.metaItem}>
                    <Clock size={14} color={Colors.gray400} />
                    <Text style={styles.metaText}>{activeBooking.date} · {activeBooking.time}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <MapPin size={14} color={Colors.gray400} />
                    <Text style={styles.metaText} numberOfLines={1}>{activeBooking.address}</Text>
                  </View>
                </View>
                {!!activeBooking.workerName && (
                  <View style={styles.workerRow}>
                    <View style={styles.workerAvatar}>
                      <Text style={styles.workerAvatarText}>
                        {activeBooking.workerName.charAt(0)}
                      </Text>
                    </View>
                    <Text style={styles.workerName}>{activeBooking.workerName}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Our Services</Text>
            <View style={styles.servicesGrid}>
              {services.map((service) => {
                const IconComponent = iconMap[service.icon];
                const isEmergency = service.category === 'emergency';
                return (
                  <TouchableOpacity
                    key={service.id}
                    style={[styles.serviceCard, isEmergency && styles.emergencyServiceCard]}
                    activeOpacity={0.8}
                    onPress={() => setSelectedServiceDetail(service.title)}
                  >
                    <View style={[styles.serviceIconWrap, isEmergency && styles.emergencyIconBg]}>
                      {IconComponent && (
                        <IconComponent
                          size={22}
                          color={isEmergency ? Colors.danger : Colors.accent}
                        />
                      )}
                    </View>
                    <Text style={[styles.serviceTitle, isEmergency && styles.emergencyServiceTitle]}>
                      {service.title}
                    </Text>
                    <Text style={styles.serviceDesc} numberOfLines={2}>
                      {service.description}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>How It Works</Text>
            <View style={styles.stepsContainer}>
              {[
                { num: '01', title: 'One Call', desc: 'Contact us day or night' },
                { num: '02', title: 'Free Quote', desc: 'Clear, no-obligation pricing' },
                { num: '03', title: 'Job Done', desc: 'Delivered to the highest standard' },
              ].map((step, i) => (
                <View key={step.num} style={styles.stepRow}>
                  <View style={styles.stepNumWrap}>
                    <Text style={styles.stepNum}>{step.num}</Text>
                    {i < 2 && <View style={styles.stepLine} />}
                  </View>
                  <View style={styles.stepContent}>
                    <Text style={styles.stepTitle}>{step.title}</Text>
                    <Text style={styles.stepDesc}>{step.desc}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <TouchableOpacity
            style={styles.quoteBtn}
            activeOpacity={0.85}
            onPress={() => setShowQuoteModal(true)}
            testID="request-quote-btn"
          >
            <Text style={styles.quoteBtnText}>Request a Free Quote</Text>
            <ChevronRight size={20} color={Colors.primary} />
          </TouchableOpacity>
        </Animated.View>
      </ScrollView>

      <Modal visible={!!selectedServiceDetail} transparent animationType="slide">
        <View style={styles.quoteModalOverlay}>
          <View style={styles.quoteModalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text style={styles.quoteModalTitle}>{selectedServiceDetail}</Text>
              <TouchableOpacity onPress={() => setSelectedServiceDetail(null)}>
                <X size={22} color={Colors.gray500} />
              </TouchableOpacity>
            </View>
            {selectedServiceDetail && serviceDetails[selectedServiceDetail] ? (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
                <Text style={{ fontSize: 14, color: Colors.gray600, lineHeight: 21, marginBottom: 16 }}>
                  {serviceDetails[selectedServiceDetail].overview}
                </Text>
                <Text style={{ fontSize: 15, fontWeight: '700' as const, color: Colors.primary, marginBottom: 8 }}>What We Cover</Text>
                {serviceDetails[selectedServiceDetail].includes.map((item, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <CheckCircle size={14} color={Colors.success} />
                    <Text style={{ fontSize: 13, color: Colors.gray600 }}>{item}</Text>
                  </View>
                ))}
                <Text style={{ fontSize: 15, fontWeight: '700' as const, color: Colors.primary, marginTop: 14, marginBottom: 8 }}>Benefits</Text>
                {serviceDetails[selectedServiceDetail].benefits.map((item, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <Shield size={14} color={Colors.accent} />
                    <Text style={{ fontSize: 13, color: Colors.gray600 }}>{item}</Text>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <Text style={{ fontSize: 14, color: Colors.gray500 }}>Details coming soon.</Text>
            )}
            <TouchableOpacity
              style={[styles.quoteModalSubmit, { marginTop: 16 }]}
              onPress={() => {
                const svc = selectedServiceDetail;
                setSelectedServiceDetail(null);
                setQuoteService(svc ?? '');
                setShowQuoteModal(true);
              }}
            >
              <Text style={styles.quoteModalSubmitText}>Request a Quote</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showQuoteModal} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.quoteModalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.quoteModalCard}>
            <Text style={styles.quoteModalTitle}>Request a Free Quote</Text>
            <Text style={styles.quoteModalSub}>Tell us what you need and we'll get back to you with a quote.</Text>

            <Text style={styles.quoteLabel}>Service Type *</Text>
            <TouchableOpacity
              style={styles.quotePickerBtn}
              onPress={() => setShowServicePicker(!showServicePicker)}
            >
              <Text style={[styles.quotePickerText, quoteService ? styles.quotePickerSelected : null]}>
                {quoteService || 'Select a service...'}
              </Text>
            </TouchableOpacity>
            {showServicePicker && (
              <View style={styles.quotePickerOptions}>
                {services.map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.quotePickerOption, quoteService === s.title && styles.quotePickerOptionActive]}
                    onPress={() => { setQuoteService(s.title); setShowServicePicker(false); }}
                  >
                    <Text style={[styles.quotePickerOptionText, quoteService === s.title && styles.quotePickerOptionTextActive]}>
                      {s.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Text style={styles.quoteLabel}>Description *</Text>
            <TextInput
              style={styles.quoteTextArea}
              placeholder="Describe what needs to be done..."
              placeholderTextColor={Colors.gray400}
              value={quoteDescription}
              onChangeText={setQuoteDescription}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              testID="quote-description"
            />

            <Text style={styles.quoteLabel}>Address</Text>
            <TextInput
              style={styles.quoteInput}
              placeholder="Your address"
              placeholderTextColor={Colors.gray400}
              value={quoteAddress}
              onChangeText={setQuoteAddress}
              testID="quote-address"
            />

            <Text style={styles.quoteLabel}>Preferred Date</Text>
            <TextInput
              style={styles.quoteInput}
              placeholder="dd-mm-yy"
              placeholderTextColor={Colors.gray400}
              value={quoteDate}
              onChangeText={setQuoteDate}
              testID="quote-date"
            />

            <View style={styles.quoteModalActions}>
              <TouchableOpacity
                style={styles.quoteModalCancel}
                onPress={() => {
                  setShowQuoteModal(false);
                  setQuoteService('');
                  setQuoteDescription('');
                  setQuoteAddress('');
                  setQuoteDate('');
                }}
              >
                <Text style={styles.quoteModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quoteModalSubmit, isSubmittingQuote && { opacity: 0.6 }]}
                disabled={isSubmittingQuote}
                onPress={async () => {
                  if (!quoteService) {
                    Alert.alert('Required', 'Please select a service.');
                    return;
                  }
                  if (!quoteDescription.trim()) {
                    Alert.alert('Required', 'Please describe what needs to be done.');
                    return;
                  }
                  setIsSubmittingQuote(true);
                  try {
                    const quoteResult = await trpcClient.quoteRequests.create.mutate({
                      customerId: user?.id ?? '',
                      customerName: user?.name ?? '',
                      customerEmail: user?.email ?? undefined,
                      customerPhone: user?.phone ?? undefined,
                      service: quoteService,
                      description: quoteDescription.trim(),
                      address: quoteAddress.trim() || undefined,
                      preferredDate: quoteDate.trim() || undefined,
                    });
                    const quoteRef = quoteResult?.referenceNumber ?? quoteResult?.id ?? 'N/A';
                    const quoteId = quoteResult?.id ?? 'N/A';
                    console.log('[CustomerHome] Quote created with ID:', quoteId);

                    try {
                      await trpcClient.notifications.create.mutate({
                        userId: user?.id ?? '',
                        title: 'Quote Request Submitted',
                        message: `Your quote request (Ref: ${quoteRef}) has been submitted. We will get back to you shortly.`,
                        type: 'info',
                        relatedId: quoteId,
                        relatedType: 'quote_request',
                      });
                    } catch (notifErr: any) {
                      console.error('[CustomerHome] Notification error:', notifErr?.message);
                    }

                    setShowQuoteModal(false);
                    setQuoteService('');
                    setQuoteDescription('');
                    setQuoteAddress('');
                    setQuoteDate('');
                    void scheduleLocalNotification(
                      'Quote Request Submitted',
                      `Your quote (Ref: ${quoteRef}) has been submitted. We'll get back to you shortly.`,
                      { quoteId, type: 'quote_request' }
                    );

                    Alert.alert(
                      'Quote Requested!',
                      `Your quote has been submitted successfully.\n\nReference: ${quoteRef}\n\nPlease save this reference for your records. We will get back to you shortly.`
                    );
                  } catch (err: any) {
                    Alert.alert('Error', err?.message ?? 'Failed to submit quote request.');
                  } finally {
                    setIsSubmittingQuote(false);
                  }
                }}
                testID="submit-quote-btn"
              >
                <Text style={styles.quoteModalSubmitText}>{isSubmittingQuote ? 'Submitting...' : 'Submit Request'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  headerBg: {
    backgroundColor: Colors.primary,
    paddingBottom: 20,
    paddingHorizontal: 22,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  greeting: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  subGreeting: {
    fontSize: 14,
    color: Colors.gray300,
    marginTop: 4,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(232,168,56,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 30,
  },
  emergencyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.danger,
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  emergencyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emergencyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emergencyTitle: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  emergencyNumber: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  emergencyCallText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.white,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    overflow: 'hidden',
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 14,
  },
  activeBookingCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  bookingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600' as const,
  },
  urgentBadge: {
    backgroundColor: Colors.dangerLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  urgentText: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: Colors.danger,
  },
  bookingService: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  bookingDesc: {
    fontSize: 14,
    color: Colors.gray500,
    marginBottom: 12,
  },
  bookingMeta: {
    gap: 6,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
    color: Colors.gray500,
    flex: 1,
  },
  workerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
    gap: 10,
  },
  workerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  workerAvatarText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  workerName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.gray700,
  },
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  serviceCard: {
    width: '47%' as const,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.gray100,
    flexGrow: 1,
    minWidth: 150,
  },
  emergencyServiceCard: {
    borderColor: Colors.dangerLight,
    backgroundColor: '#FFF8F8',
  },
  serviceIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: 'rgba(232,168,56,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  emergencyIconBg: {
    backgroundColor: Colors.dangerLight,
  },
  serviceTitle: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  emergencyServiceTitle: {
    color: Colors.danger,
  },
  serviceDesc: {
    fontSize: 12,
    color: Colors.gray500,
    lineHeight: 17,
  },
  stepsContainer: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 16,
  },
  stepNumWrap: {
    alignItems: 'center',
    width: 36,
  },
  stepNum: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: Colors.accent,
  },
  stepLine: {
    width: 2,
    flex: 1,
    backgroundColor: Colors.gray100,
    marginVertical: 6,
  },
  stepContent: {
    flex: 1,
    paddingBottom: 20,
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 2,
  },
  stepDesc: {
    fontSize: 13,
    color: Colors.gray500,
  },
  quoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    borderRadius: 16,
    paddingVertical: 18,
    gap: 8,
  },
  quoteBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  quoteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  quoteModalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    maxHeight: '85%',
  },
  quoteModalTitle: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  quoteModalSub: {
    fontSize: 14,
    color: Colors.gray500,
    marginBottom: 20,
  },
  quoteLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray600,
    marginBottom: 6,
    marginTop: 12,
  },
  quotePickerBtn: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  quotePickerText: {
    fontSize: 15,
    color: Colors.gray400,
  },
  quotePickerSelected: {
    color: Colors.gray800,
  },
  quotePickerOptions: {
    marginTop: 4,
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.gray200,
    overflow: 'hidden',
  },
  quotePickerOption: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  quotePickerOptionActive: {
    backgroundColor: Colors.accent + '18',
  },
  quotePickerOptionText: {
    fontSize: 14,
    color: Colors.gray700,
  },
  quotePickerOptionTextActive: {
    color: Colors.accent,
    fontWeight: '600' as const,
  },
  quoteTextArea: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.gray800,
    minHeight: 80,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  quoteInput: {
    backgroundColor: Colors.gray50,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.gray800,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  quoteModalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  quoteModalCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
  },
  quoteModalCancelText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  quoteModalSubmit: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.accent,
    alignItems: 'center',
  },
  quoteModalSubmitText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
});
