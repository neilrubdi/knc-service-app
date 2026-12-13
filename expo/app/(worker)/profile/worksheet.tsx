import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Download,
  Share2,
  FileText,
  Calendar,
  MapPin,
  CheckCircle2,
  User,
  Briefcase,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { trpc } from '@/lib/trpc';

export default function WorksheetScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [selectedPeriod, setSelectedPeriod] = useState<'week' | 'month' | 'all'>('month');

  const jobsQuery = trpc.jobs.getWorkerJobs.useQuery(
    { workerId: user?.id ?? '' },
    { enabled: !!user?.id }
  );

  const allJobs = useMemo(() => jobsQuery.data ?? [], [jobsQuery.data]);

  const filteredJobs = useMemo(() => {
    const now = new Date();
    return allJobs.filter((j: any) => {
      if (selectedPeriod === 'all') return true;
      const jobDate = new Date(j.createdAt);
      if (selectedPeriod === 'week') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return jobDate >= weekAgo;
      }
      if (selectedPeriod === 'month') {
        const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        return jobDate >= monthAgo;
      }
      return true;
    });
  }, [allJobs, selectedPeriod]);

  const stats = useMemo(() => {
    const completed = filteredJobs.filter((j: any) => j.status === 'completed').length;
    const active = filteredJobs.filter((j: any) => j.status === 'in_progress').length;
    const pending = filteredJobs.filter((j: any) => j.status === 'pending' || j.status === 'confirmed').length;
    return { total: filteredJobs.length, completed, active, pending };
  }, [filteredJobs]);

  const generateWorksheetText = useCallback(() => {
    const lines: string[] = [];
    lines.push('═══════════════════════════════════');
    lines.push('       KNC SOLUTIONS WORKSHEET');
    lines.push('═══════════════════════════════════');
    lines.push('');
    lines.push(`Worker: ${user?.name ?? 'N/A'}`);
    lines.push(`Email: ${user?.email ?? 'N/A'}`);
    lines.push(`Period: ${selectedPeriod === 'week' ? 'Last 7 days' : selectedPeriod === 'month' ? 'Last 30 days' : 'All time'}`);
    lines.push(`Generated: ${new Date().toLocaleDateString('en-GB')} at ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`);
    lines.push('');
    lines.push('───────────────────────────────────');
    lines.push('SUMMARY');
    lines.push('───────────────────────────────────');
    lines.push(`Total Jobs: ${stats.total}`);
    lines.push(`Completed: ${stats.completed}`);
    lines.push(`Active: ${stats.active}`);
    lines.push(`Pending: ${stats.pending}`);
    lines.push('');
    lines.push('───────────────────────────────────');
    lines.push('JOB DETAILS');
    lines.push('───────────────────────────────────');

    filteredJobs.forEach((job: any, index: number) => {
      lines.push('');
      lines.push(`${index + 1}. ${job.service}`);
      lines.push(`   Status: ${job.status.replace('_', ' ').toUpperCase()}`);
      lines.push(`   Date: ${job.date} at ${job.time}`);
      lines.push(`   Customer: ${job.customerName}`);
      lines.push(`   Address: ${job.address}`);
      if (job.estimatedDuration) lines.push(`   Duration: ${job.estimatedDuration}`);
      if (job.completionNotes) lines.push(`   Notes: ${job.completionNotes}`);
      lines.push('   ─────────────────────────────');
    });

    lines.push('');
    lines.push('═══════════════════════════════════');
    lines.push('         END OF WORKSHEET');
    lines.push('═══════════════════════════════════');

    return lines.join('\n');
  }, [user, selectedPeriod, stats, filteredJobs]);

  const handleShare = useCallback(async () => {
    try {
      const text = generateWorksheetText();
      if (Platform.OS === 'web') {
        if (navigator.clipboard) {
          void navigator.clipboard.writeText(text);
          Alert.alert('Copied', 'Worksheet copied to clipboard.');
        } else {
          Alert.alert('Worksheet', text);
        }
      } else {
        await Share.share({
          title: 'KNC Solutions Worksheet',
          message: text,
        });
      }
      console.log('[Worksheet] Shared successfully');
    } catch (err: any) {
      console.error('[Worksheet] Share error:', err?.message);
    }
  }, [generateWorksheetText]);

  const handleDownload = useCallback(() => {
    const text = generateWorksheetText();
    if (Platform.OS === 'web') {
      try {
        const blob = new Blob([text], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `worksheet_${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        Alert.alert('Downloaded', 'Worksheet downloaded successfully.');
      } catch {
        Alert.alert('Worksheet', 'Worksheet generated. Use Share to export.');
      }
    } else {
      void handleShare();
    }
  }, [generateWorksheetText, handleShare]);

  const periods: { key: 'week' | 'month' | 'all'; label: string }[] = [
    { key: 'week', label: 'This Week' },
    { key: 'month', label: 'This Month' },
    { key: 'all', label: 'All Time' },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.headerBg}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <ArrowLeft size={22} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Worksheet</Text>
            <TouchableOpacity onPress={handleShare} style={styles.shareBtn}>
              <Share2 size={18} color={Colors.accent} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.periodRow}>
          {periods.map((p) => (
            <TouchableOpacity
              key={p.key}
              style={[styles.periodChip, selectedPeriod === p.key && styles.periodChipActive]}
              onPress={() => setSelectedPeriod(p.key)}
            >
              <Text style={[styles.periodLabel, selectedPeriod === p.key && styles.periodLabelActive]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.worksheetCard}>
          <View style={styles.worksheetHeader}>
            <FileText size={22} color={Colors.primary} />
            <Text style={styles.worksheetTitle}>Work Summary</Text>
          </View>

          <View style={styles.workerInfo}>
            <View style={styles.workerRow}>
              <User size={14} color={Colors.gray400} />
              <Text style={styles.workerText}>{user?.name ?? 'N/A'}</Text>
            </View>
            <View style={styles.workerRow}>
              <Calendar size={14} color={Colors.gray400} />
              <Text style={styles.workerText}>
                {selectedPeriod === 'week' ? 'Last 7 days' : selectedPeriod === 'month' ? 'Last 30 days' : 'All time'}
              </Text>
            </View>
          </View>

          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: Colors.primary + '0A' }]}>
              <Text style={[styles.statNum, { color: Colors.primary }]}>{stats.total}</Text>
              <Text style={styles.statLabel}>Total Jobs</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: Colors.success + '0A' }]}>
              <Text style={[styles.statNum, { color: Colors.success }]}>{stats.completed}</Text>
              <Text style={styles.statLabel}>Completed</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: Colors.info + '0A' }]}>
              <Text style={[styles.statNum, { color: Colors.info }]}>{stats.active}</Text>
              <Text style={styles.statLabel}>Active</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: Colors.accent + '0A' }]}>
              <Text style={[styles.statNum, { color: Colors.accent }]}>{stats.pending}</Text>
              <Text style={styles.statLabel}>Pending</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Job Entries ({filteredJobs.length})</Text>

        {filteredJobs.map((job: any, index: number) => (
          <View key={job.id} style={styles.entryCard}>
            <View style={styles.entryHeader}>
              <View style={styles.entryNum}>
                <Text style={styles.entryNumText}>{index + 1}</Text>
              </View>
              <View style={styles.entryInfo}>
                <Text style={styles.entryService}>{job.service}</Text>
                <Text style={styles.entryStatus}>
                  {job.status.replace('_', ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())}
                </Text>
              </View>
              {job.status === 'completed' && (
                <CheckCircle2 size={18} color={Colors.success} />
              )}
            </View>
            <View style={styles.entryMeta}>
              <View style={styles.entryMetaRow}>
                <Calendar size={12} color={Colors.gray400} />
                <Text style={styles.entryMetaText}>{job.date} · {job.time}</Text>
              </View>
              <View style={styles.entryMetaRow}>
                <MapPin size={12} color={Colors.gray400} />
                <Text style={styles.entryMetaText} numberOfLines={1}>{job.address}</Text>
              </View>
              <View style={styles.entryMetaRow}>
                <User size={12} color={Colors.gray400} />
                <Text style={styles.entryMetaText}>{job.customerName}</Text>
              </View>
            </View>
          </View>
        ))}

        {filteredJobs.length === 0 && (
          <View style={styles.emptyState}>
            <Briefcase size={40} color={Colors.gray300} />
            <Text style={styles.emptyText}>No jobs for this period</Text>
          </View>
        )}

        <TouchableOpacity style={styles.downloadBtn} onPress={handleDownload} testID="download-worksheet-btn">
          <Download size={20} color={Colors.white} />
          <Text style={styles.downloadBtnText}>Download Worksheet</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.shareBtnLarge} onPress={handleShare}>
          <Share2 size={20} color={Colors.primary} />
          <Text style={styles.shareBtnLargeText}>Share Worksheet</Text>
        </TouchableOpacity>
      </ScrollView>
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
  shareBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(232, 168, 56, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  periodChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.white,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  periodChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  periodLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gray600,
  },
  periodLabelActive: {
    color: Colors.white,
  },
  worksheetCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.gray100,
    marginBottom: 20,
  },
  worksheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  worksheetTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
  workerInfo: {
    gap: 6,
    marginBottom: 18,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  workerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  workerText: {
    fontSize: 14,
    color: Colors.gray600,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: '47%' as any,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  statNum: {
    fontSize: 24,
    fontWeight: '800' as const,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.gray500,
    fontWeight: '600' as const,
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.gray800,
    marginBottom: 12,
  },
  entryCard: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  entryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  entryNum: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  entryNumText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  entryInfo: {
    flex: 1,
  },
  entryService: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.gray800,
  },
  entryStatus: {
    fontSize: 12,
    color: Colors.gray400,
    marginTop: 1,
  },
  entryMeta: {
    gap: 4,
    paddingLeft: 38,
  },
  entryMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  entryMetaText: {
    fontSize: 12,
    color: Colors.gray500,
    flex: 1,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  emptyText: {
    fontSize: 15,
    color: Colors.gray400,
    fontWeight: '500' as const,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 20,
  },
  downloadBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.white,
  },
  shareBtnLarge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.white,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  shareBtnLargeText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
});
