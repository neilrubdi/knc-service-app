import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Clock, MapPin, ChevronRight, CalendarDays, Navigation, Timer, Banknote } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpcClient } from '@/lib/trpc';

interface DBBooking {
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
}

export default function BookingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [dbBookings, setDbBookings] = useState<DBBooking[]>([]);
  const [_isLoading, setIsLoading] = useState<boolean>(true);

  const fetchBookings = useCallback(async (silent = false) => {
    if (!user?.id) return;
    if (!silent) setIsLoading(true);
    try {
      const result = await trpcClient.jobs.getCustomerJobs.query({
        customerId: user.id,
        customerName: user.name ?? '',
        customerEmail: user.email ?? '',
      });
      setDbBookings(result as DBBooking[]);
      console.log('[Bookings] Fetched', result.length, 'bookings');
    } catch (err: any) {
      if (!silent) {
        console.warn('[Bookings] Fetch error:', err?.message);
      }
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.name]);

  useEffect(() => {
    void fetchBookings();
    const interval = setInterval(() => { void fetchBookings(true); }, 60000);
    return () => clearInterval(interval);
  }, [fetchBookings]);

  const allBookings = useMemo(() => dbBookings, [dbBookings]);
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'in_progress': return Colors.info;
      case 'confirmed': return Colors.success;
      case 'completed': return Colors.gray500;
      case 'pending': return Colors.accent;
      default: return Colors.gray400;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'in_progress': return 'In Progress';
      case 'confirmed': return 'Confirmed';
      case 'completed': return 'Completed';
      case 'pending': return 'Pending';
      case 'cancelled': return 'Cancelled';
      default: return status;
    }
  };

  const active = allBookings.filter(b => b.status !== 'completed' && b.status !== 'cancelled');
  const past = allBookings.filter(b => b.status === 'completed' || b.status === 'cancelled');

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>My Bookings</Text>
            <Text style={styles.headerSub}>{allBookings.length} total</Text>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {active.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Active</Text>
            {active.map((booking) => (
              <TouchableOpacity
                key={booking.id}
                style={styles.bookingCard}
                activeOpacity={0.7}
                onPress={() => router.push(`/(customer)/bookings/${booking.id}`)}
                testID={`booking-card-${booking.id}`}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(booking.status) + '18' }]}>
                    <View style={[styles.statusDot, { backgroundColor: getStatusColor(booking.status) }]} />
                    <Text style={[styles.statusLabel, { color: getStatusColor(booking.status) }]}>
                      {getStatusLabel(booking.status)}
                    </Text>
                  </View>
                  {booking.priority === 'emergency' && (
                    <View style={styles.urgentBadge}>
                      <Text style={styles.urgentText}>EMERGENCY</Text>
                    </View>
                  )}
                  <View style={styles.jobIdChip}>
                    <Text style={styles.jobIdChipText}>{booking.displayId || booking.id}</Text>
                  </View>
                  <ChevronRight size={18} color={Colors.gray300} style={styles.chevron} />
                </View>
                <Text style={styles.cardService}>{booking.service}</Text>
                <Text style={styles.cardDesc} numberOfLines={2}>{booking.description}</Text>
                <View style={styles.cardMeta}>
                  <View style={styles.metaItem}>
                    <Clock size={14} color={Colors.gray400} />
                    <Text style={styles.metaText}>{booking.date} · {booking.time}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <MapPin size={14} color={Colors.gray400} />
                    <Text style={styles.metaText} numberOfLines={1}>{booking.address}</Text>
                  </View>
                </View>
                {!!booking.workerName && (
                  <View style={styles.assignedRow}>
                    <View style={styles.assignedAvatar}>
                      <Text style={styles.assignedAvatarText}>{booking.workerName.charAt(0)}</Text>
                    </View>
                    <Text style={styles.assignedName}>Assigned: {booking.workerName}</Text>
                  </View>
                )}
                {booking.status === 'in_progress' && (
                  <View style={styles.trackingHint}>
                    <Navigation size={13} color={Colors.info} />
                    <Text style={styles.trackingHintText}>Tap to track live</Text>
                    <ChevronRight size={14} color={Colors.info} />
                  </View>
                )}
                {!!booking.estimatedDuration && booking.status !== 'in_progress' && (
                  <View style={styles.durationRow}>
                    <Timer size={13} color={Colors.gray400} />
                    <Text style={styles.durationText}>Est. {booking.estimatedDuration}</Text>
                  </View>
                )}
                {!!booking.quotedPrice && (
                  <View style={styles.priceRow}>
                    <Banknote size={14} color={Colors.accent} />
                    <Text style={styles.priceText}>£{booking.quotedPrice}</Text>
                    <View style={styles.priceBadge}>
                      <Text style={styles.priceBadgeText}>Estimated</Text>
                    </View>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {past.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Completed</Text>
            {past.map((booking) => (
              <TouchableOpacity
                key={booking.id}
                style={[styles.bookingCard, styles.pastCard]}
                activeOpacity={0.7}
                onPress={() => router.push(`/(customer)/bookings/${booking.id}`)}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(booking.status) + '18' }]}>
                    <Text style={[styles.statusLabel, { color: getStatusColor(booking.status) }]}>
                      {getStatusLabel(booking.status)}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={Colors.gray300} style={styles.chevron} />
                </View>
                <Text style={styles.cardService}>{booking.service}</Text>
                <Text style={styles.cardDesc} numberOfLines={1}>{booking.description}</Text>
                <View style={styles.metaItem}>
                  <CalendarDays size={14} color={Colors.gray400} />
                  <Text style={styles.metaText}>{booking.date}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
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
  headerContent: {
    paddingTop: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: Colors.white,
  },
  headerSub: {
    fontSize: 14,
    color: Colors.gray300,
    marginTop: 4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 30,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.gray600,
    marginBottom: 12,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  bookingCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  pastCard: {
    opacity: 0.75,
  },
  cardTop: {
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
  statusLabel: {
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
  chevron: {
    marginLeft: 'auto',
  },
  cardService: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 14,
    color: Colors.gray500,
    marginBottom: 12,
  },
  cardMeta: {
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
  assignedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
    gap: 10,
  },
  assignedAvatar: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  assignedAvatarText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  assignedName: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  trackingHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.infoLight,
    backgroundColor: Colors.infoLight,
    marginHorizontal: -18,
    marginBottom: -18,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  trackingHintText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.info,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  durationText: {
    fontSize: 12,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  priceText: {
    fontSize: 16,
    fontWeight: '800' as const,
    color: Colors.primary,
    flex: 1,
  },
  priceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.infoLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  priceBadgeText: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: Colors.info,
  },
  jobIdChip: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 4,
  },
  jobIdChipText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: Colors.white,
    letterSpacing: 0.3,
  },
});
