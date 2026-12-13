import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ScrollViewInstance,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Animated,
  ActivityIndicator,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Clock,
  Wrench,
  FileText,
  Building2,
  AlertTriangle,
  ChevronDown,
  Plus,
  X,
  CheckCircle,
  Timer,
  StickyNote,
  UserCheck,
  Camera,
  Image as ImageIcon,
} from 'lucide-react-native';
import { useJobSync, NewJobData } from '@/contexts/JobSyncContext';
import { useAuth } from '@/contexts/AuthContext';
import { services } from '@/mocks/services';
import { trpcClient } from '@/lib/trpc';
import { showImagePickerOptions, PickedImage } from '@/utils/imagePicker';

const DARK = '#0F0F1A';
const SURFACE = '#1A1A2E';
const SURFACE_2 = '#242440';
const SURFACE_3 = '#2E2E4A';
const RED = '#E74C3C';
const RED_DIM = 'rgba(231, 76, 60, 0.15)';
const TEAL = '#1ABC9C';
const TEAL_DIM = 'rgba(26, 188, 156, 0.15)';
const AMBER = '#F39C12';
const AMBER_DIM = 'rgba(243, 156, 18, 0.15)';
const TEXT = '#F1F1F1';
const TEXT_DIM = '#8B8BA3';
const TEXT_MUTED = '#5C5C7A';
const BORDER = '#2A2A44';
const SUCCESS = '#2ECC71';

interface Worker {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  specialty?: string;
}

interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
}

const PRIORITIES: { key: 'normal' | 'urgent' | 'emergency'; label: string; color: string; bg: string }[] = [
  { key: 'normal', label: 'Normal', color: TEAL, bg: TEAL_DIM },
  { key: 'urgent', label: 'Urgent', color: AMBER, bg: AMBER_DIM },
  { key: 'emergency', label: 'Emergency', color: RED, bg: RED_DIM },
];

const PROPERTY_TYPES: { key: 'residential' | 'commercial' | 'retail' | 'office' | 'warehouse'; label: string }[] = [
  { key: 'residential', label: 'Residential' },
  { key: 'commercial', label: 'Commercial' },
  { key: 'retail', label: 'Retail' },
  { key: 'office', label: 'Office' },
  { key: 'warehouse', label: 'Warehouse' },
];

interface FormErrors {
  [key: string]: string | undefined;
}

export default function CreateJobPage() {
  const router = useRouter();
  const { createJob } = useJobSync();
  const { user, isLoading: authLoading } = useAuth();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const successAnim = useRef(new Animated.Value(0)).current;
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [workersLoading, setWorkersLoading] = useState<boolean>(true);
  const [workersError, setWorkersError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customersLoading, setCustomersLoading] = useState<boolean>(true);
  const [customersError, setCustomersError] = useState<string | null>(null);
  const [showCustomerPicker, setShowCustomerPicker] = useState<boolean>(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState<string>('');

  useEffect(() => {
    if (authLoading || !user?.id) {
      if (!authLoading && !user?.id) {
        setWorkersLoading(false);
        setWorkersError('Not authenticated as admin.');
      }
      return;
    }
    const fetchWorkers = async () => {
      try {
        setWorkersLoading(true);
        setWorkersError(null);
        const adminUserId = user.id;
        console.log('[CreateJob] Fetching workers from DB, adminUserId:', adminUserId);
        const result = await trpcClient.admin.getWorkers.query({ adminUserId });
        console.log('[CreateJob] Fetched workers:', result.length);
        const activeWorkers = result.filter((w: Worker) => w.status === 'active');
        setWorkers(activeWorkers);
      } catch (err: any) {
        console.error('[CreateJob] Failed to fetch workers:', err?.message);
        setWorkersError('Could not load tradespersons. Please try again.');
      } finally {
        setWorkersLoading(false);
      }
    };
    void fetchWorkers();
  }, [user?.id, authLoading]);

  useEffect(() => {
    if (authLoading || !user?.id) {
      if (!authLoading && !user?.id) {
        setCustomersLoading(false);
        setCustomersError('Not authenticated as admin.');
      }
      return;
    }
    const fetchCustomers = async () => {
      try {
        setCustomersLoading(true);
        setCustomersError(null);
        const adminUserId = user.id;
        console.log('[CreateJob] Fetching customers from DB...');
        const result = await trpcClient.admin.getCustomers.query({ adminUserId });
        console.log('[CreateJob] Fetched customers:', result.length);
        const activeCustomers = result.filter((c: Customer) => c.status === 'active');
        setCustomers(activeCustomers);
      } catch (err: any) {
        console.error('[CreateJob] Failed to fetch customers:', err?.message);
        setCustomersError('Could not load customers.');
      } finally {
        setCustomersLoading(false);
      }
    };
    void fetchCustomers();
  }, [user?.id, authLoading]);

  const filteredCustomers = customers.filter((c) => {
    if (!customerSearch.trim()) return true;
    const search = customerSearch.toLowerCase();
    return c.name.toLowerCase().includes(search) || c.email.toLowerCase().includes(search) || c.phone.toLowerCase().includes(search);
  });

  const selectCustomer = useCallback((customer: Customer) => {
    // Some backends return a separate `user_id` (auth id) alongside the
    // customers-table `id`. Prefer that, since `/customer-jobs` filters by
    // the signed-in user's auth id.
    const anyCustomer = customer as unknown as Record<string, unknown>;
    const resolvedId =
      (typeof anyCustomer.user_id === 'string' && (anyCustomer.user_id as string)) ||
      (typeof anyCustomer.userId === 'string' && (anyCustomer.userId as string)) ||
      (typeof anyCustomer.auth_user_id === 'string' && (anyCustomer.auth_user_id as string)) ||
      customer.id;
    setSelectedCustomerId(resolvedId);
    setCustomerName(customer.name);
    setCustomerEmail(customer.email);
    setCustomerPhone(customer.phone);
    setShowCustomerPicker(false);
    setCustomerSearch('');
    console.log('[CreateJob] Selected customer:', {
      name: customer.name,
      resolvedId,
      rawId: customer.id,
      keys: Object.keys(anyCustomer),
    });
  }, []);

  const [customerName, setCustomerName] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [selectedService, setSelectedService] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [time, setTime] = useState<string>('');
  const [priority, setPriority] = useState<'normal' | 'urgent' | 'emergency'>('normal');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('');
  const [estimatedDuration, setEstimatedDuration] = useState<string>('');
  const [quotedPrice, setQuotedPrice] = useState<string>('');
  const [propertyType, setPropertyType] = useState<'residential' | 'commercial' | 'retail' | 'office' | 'warehouse'>('residential');
  const [propertyName, setPropertyName] = useState<string>('');
  const [accessNotes, setAccessNotes] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [workInstructions, setWorkInstructions] = useState<string[]>(['']);
  const [showServicePicker, setShowServicePicker] = useState<boolean>(false);
  const [showWorkerPicker, setShowWorkerPicker] = useState<boolean>(false);
  const [workerSpecialtyFilter, setWorkerSpecialtyFilter] = useState<string>('all');
  const [showPropertyTypePicker, setShowPropertyTypePicker] = useState<boolean>(false);
  const [jobImages, setJobImages] = useState<string[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showSuccess, setShowSuccess] = useState<boolean>(false);
  const [createdJobId, setCreatedJobId] = useState<string>('');

  const selectedWorker = workers.find((w) => w.id === selectedWorkerId);

  const validate = useCallback((): boolean => {
    const newErrors: FormErrors = {};
    if (!selectedCustomerId) newErrors.customerName = 'Please select a registered customer';
    if (!customerName.trim()) newErrors.customerName = 'Customer name is required';
    if (!customerPhone.trim()) newErrors.customerPhone = 'Phone number is required';
    if (!selectedService) newErrors.service = 'Please select a service';
    if (!description.trim()) newErrors.description = 'Job description is required';
    if (!address.trim()) newErrors.address = 'Address is required';
    if (!date.trim()) newErrors.date = 'Date is required';
    if (!time.trim()) newErrors.time = 'Time is required';
    if (!selectedWorkerId) newErrors.worker = 'Please assign a tradesperson';
    if (!estimatedDuration.trim()) newErrors.estimatedDuration = 'Estimated duration is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [selectedCustomerId, customerName, customerPhone, selectedService, description, address, date, time, selectedWorkerId, estimatedDuration]);

  const handleSubmit = useCallback(() => {
    if (!validate()) {
      Alert.alert('Missing Information', 'Please fill in all required fields before creating the job.');
      return;
    }

    setIsSubmitting(true);

    const filteredInstructions = workInstructions.filter((i) => i.trim().length > 0);
    const worker = workers.find((w) => w.id === selectedWorkerId);

    const jobData: NewJobData = {
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      customerPhone: customerPhone.trim(),
      service: selectedService,
      description: description.trim(),
      address: address.trim(),
      date: date.trim(),
      time: time.trim(),
      priority,
      workerName: worker?.name ?? '',
      workerId: selectedWorkerId,
      estimatedDuration: estimatedDuration.trim(),
      quotedPrice: quotedPrice.trim() ? `£${quotedPrice.trim()}` : '',
      propertyType,
      propertyName: propertyName.trim() || undefined,
      accessNotes: accessNotes.trim() || undefined,
      workInstructions: filteredInstructions.length > 0 ? filteredInstructions : undefined,
      notes: notes.trim() || undefined,
    };

    const saveJobToDb = async () => {
      try {
        const adminUserId = user?.id ?? '';

        // customer_id must be a registered customer's users.id so the signed-in
        // customer can see the job in their portal. Picker is required.
        const customerId = selectedCustomerId;
        if (!customerId) {
          throw new Error('Please select a registered customer before creating the job.');
        }

        console.log('[AdminCreateJob] Saving job to database with customerId:', customerId);
        const dbResult = await trpcClient.jobs.create.mutate({
          adminUserId,
          customerId,
          customerName: jobData.customerName,
          customerEmail: jobData.customerEmail || undefined,
          customerPhone: jobData.customerPhone || undefined,
          service: jobData.service,
          description: jobData.description,
          address: jobData.address,
          date: jobData.date,
          time: jobData.time,
          priority: jobData.priority,
          workerId: jobData.workerId,
          workerName: jobData.workerName,
          estimatedDuration: jobData.estimatedDuration || undefined,
          quotedPrice: jobData.quotedPrice || undefined,
          propertyType: jobData.propertyType || undefined,
          propertyName: jobData.propertyName || undefined,
          accessNotes: jobData.accessNotes || undefined,
          workInstructions: jobData.workInstructions || undefined,
          notes: jobData.notes || undefined,
          jobImages: jobImages.length > 0 ? jobImages : undefined,
        });
        console.log('[AdminCreateJob] Job saved to DB with ID:', dbResult.id);
        setCreatedJobId(dbResult.id);
      } catch (err: any) {
        console.error('[AdminCreateJob] Failed to save to DB:', err?.message);
        Alert.alert('Could not create job', err?.message ?? 'Unexpected error. Please try again.');
        setIsSubmitting(false);
        return;
      }

      const jobId = createJob(jobData);
      console.log('[AdminCreateJob] Job created locally with ID:', jobId);
      setIsSubmitting(false);
      setShowSuccess(true);

      Animated.spring(successAnim, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: false,
      }).start();

      setTimeout(() => {
        router.back();
      }, 1800);
    };

    void saveJobToDb();
  }, [validate, user?.id, selectedCustomerId, customerName, customerEmail, customerPhone, selectedService, description, address, date, time, priority, selectedWorkerId, estimatedDuration, quotedPrice, propertyType, propertyName, accessNotes, notes, workInstructions, jobImages, createJob, router, successAnim, workers]);

  const addInstruction = useCallback(() => {
    setWorkInstructions((prev) => [...prev, '']);
  }, []);

  const removeInstruction = useCallback((index: number) => {
    setWorkInstructions((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateInstruction = useCallback((index: number, value: string) => {
    setWorkInstructions((prev) => prev.map((item, i) => (i === index ? value : item)));
  }, []);

  if (showSuccess) {
    const scale = successAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.3, 1],
    });

    return (
      <View style={styles.successOverlay}>
        <Animated.View style={[styles.successContent, { transform: [{ scale }] }]}>
          <View style={styles.successIconWrap}>
            <CheckCircle size={56} color={SUCCESS} />
          </View>
          <Text style={styles.successTitle}>Job Created!</Text>
          {createdJobId ? (
            <View style={styles.jobIdBadge}>
              <Text style={styles.jobIdLabel}>Job ID</Text>
              <Text style={styles.jobIdValue}>{createdJobId}</Text>
            </View>
          ) : null}
          <Text style={styles.successSub}>The job has been assigned and the customer will see it in their bookings. Use the Job ID above to create a quote.</Text>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} testID="back-btn">
            <ArrowLeft size={20} color={TEXT} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Create Job</Text>
            <Text style={styles.headerSub}>Fill in all job details</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <User size={16} color={RED} />
              <Text style={styles.sectionTitle}>Customer Details</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Select Customer <Text style={styles.required}>*</Text></Text>
              <TouchableOpacity
                style={[styles.pickerBtn, errors.customerName ? styles.inputError : null]}
                onPress={() => setShowCustomerPicker(!showCustomerPicker)}
                testID="picker-customer"
              >
                <User size={16} color={TEXT_MUTED} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.pickerText, selectedCustomerId ? styles.pickerTextSelected : null]}>
                    {selectedCustomerId ? customerName : 'Select a registered customer...'}
                  </Text>
                  {selectedCustomerId ? (
                    <Text style={styles.workerSpecialty}>{customerEmail}{customerPhone ? ` · ${customerPhone}` : ''}</Text>
                  ) : null}
                </View>
                <ChevronDown size={16} color={TEXT_MUTED} />
              </TouchableOpacity>
              {errors.customerName && <Text style={styles.errorText}>{errors.customerName}</Text>}
              {showCustomerPicker && (
                <View style={styles.pickerOptions}>
                  <View style={styles.customerSearchWrap}>
                    <TextInput
                      style={styles.customerSearchInput}
                      value={customerSearch}
                      onChangeText={setCustomerSearch}
                      placeholder="Search by name, email or phone..."
                      placeholderTextColor={TEXT_MUTED}
                      autoCapitalize="none"
                      testID="input-customer-search"
                    />
                  </View>
                  {customersLoading ? (
                    <View style={styles.workerLoadingWrap}>
                      <ActivityIndicator size="small" color={RED} />
                      <Text style={styles.workerLoadingText}>Loading customers...</Text>
                    </View>
                  ) : customersError ? (
                    <View style={styles.workerLoadingWrap}>
                      <AlertTriangle size={16} color={AMBER} />
                      <Text style={styles.workerErrorText}>{customersError}</Text>
                      <TouchableOpacity
                        style={styles.retryBtn}
                        onPress={() => {
                          setCustomersLoading(true);
                          setCustomersError(null);
                          const fetchAgain = async () => {
                            try {
                              const result = await trpcClient.admin.getCustomers.query({ adminUserId: user?.id ?? '' });
                              setCustomers(result.filter((c: Customer) => c.status === 'active'));
                            } catch {
                              setCustomersError('Could not load customers.');
                            } finally {
                              setCustomersLoading(false);
                            }
                          };
                          void fetchAgain();
                        }}
                      >
                        <Text style={styles.retryBtnText}>Retry</Text>
                      </TouchableOpacity>
                    </View>
                  ) : filteredCustomers.length === 0 ? (
                    <View style={styles.workerLoadingWrap}>
                      <Text style={styles.workerLoadingText}>{customerSearch ? 'No customers match your search.' : 'No registered customers found.'}</Text>
                    </View>
                  ) : (
                    filteredCustomers.map((c) => (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.pickerOption, selectedCustomerId === c.id && styles.pickerOptionActive]}
                        onPress={() => selectCustomer(c)}
                      >
                        <View style={styles.workerOptionRow}>
                          <View style={[styles.workerAvatar, { backgroundColor: TEAL_DIM }]}>
                            <Text style={[styles.workerAvatarText, { color: TEAL }]}>{c.name.charAt(0)}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.pickerOptionText, selectedCustomerId === c.id && styles.pickerOptionTextActive]}>
                              {c.name}
                            </Text>
                            <Text style={styles.pickerOptionSub}>{c.email}{c.phone ? ` · ${c.phone}` : ''}</Text>
                          </View>
                          {selectedCustomerId === c.id && <CheckCircle size={16} color={TEAL} />}
                        </View>
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              )}
            </View>

            {!selectedCustomerId && false && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Full Name <Text style={styles.required}>*</Text></Text>
                  <View style={[styles.inputWrap, errors.customerName ? styles.inputError : null]}>
                    <User size={16} color={TEXT_MUTED} />
                    <TextInput
                      style={styles.input}
                      value={customerName}
                      onChangeText={setCustomerName}
                      placeholder="e.g. John Smith"
                      placeholderTextColor={TEXT_MUTED}
                      testID="input-customer-name"
                    />
                  </View>
                  {errors.customerName && <Text style={styles.errorText}>{errors.customerName}</Text>}
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Email</Text>
                  <View style={styles.inputWrap}>
                    <Mail size={16} color={TEXT_MUTED} />
                    <TextInput
                      style={styles.input}
                      value={customerEmail}
                      onChangeText={setCustomerEmail}
                      placeholder="customer@email.com"
                      placeholderTextColor={TEXT_MUTED}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      testID="input-customer-email"
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Phone <Text style={styles.required}>*</Text></Text>
                  <View style={[styles.inputWrap, errors.customerPhone ? styles.inputError : null]}>
                    <Phone size={16} color={TEXT_MUTED} />
                    <TextInput
                      style={styles.input}
                      value={customerPhone}
                      onChangeText={setCustomerPhone}
                      placeholder="+44 7700 900000"
                      placeholderTextColor={TEXT_MUTED}
                      keyboardType="phone-pad"
                      testID="input-customer-phone"
                    />
                  </View>
                  {errors.customerPhone && <Text style={styles.errorText}>{errors.customerPhone}</Text>}
                </View>
              </>
            )}
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Wrench size={16} color={RED} />
              <Text style={styles.sectionTitle}>Job Information</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Service Type <Text style={styles.required}>*</Text></Text>
              <TouchableOpacity
                style={[styles.pickerBtn, errors.service ? styles.inputError : null]}
                onPress={() => setShowServicePicker(!showServicePicker)}
                testID="picker-service"
              >
                <Wrench size={16} color={TEXT_MUTED} />
                <Text style={[styles.pickerText, selectedService ? styles.pickerTextSelected : null]}>
                  {selectedService || 'Select a service...'}
                </Text>
                <ChevronDown size={16} color={TEXT_MUTED} />
              </TouchableOpacity>
              {errors.service && <Text style={styles.errorText}>{errors.service}</Text>}
              {showServicePicker && (
                <View style={styles.pickerOptions}>
                  {services.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.pickerOption, selectedService === s.title && styles.pickerOptionActive]}
                      onPress={() => { setSelectedService(s.title); setShowServicePicker(false); }}
                    >
                      <Text style={[styles.pickerOptionText, selectedService === s.title && styles.pickerOptionTextActive]}>
                        {s.title}
                      </Text>
                      <Text style={styles.pickerOptionSub}>{s.description}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Description <Text style={styles.required}>*</Text></Text>
              <View style={[styles.inputWrap, styles.textAreaWrap, errors.description ? styles.inputError : null]}>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Describe the job in detail..."
                  placeholderTextColor={TEXT_MUTED}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  testID="input-description"
                />
              </View>
              {errors.description && <Text style={styles.errorText}>{errors.description}</Text>}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Priority</Text>
              <View style={styles.priorityRow}>
                {PRIORITIES.map((p) => (
                  <TouchableOpacity
                    key={p.key}
                    style={[styles.priorityChip, priority === p.key && { backgroundColor: p.bg, borderColor: p.color }]}
                    onPress={() => setPriority(p.key)}
                  >
                    {p.key === 'emergency' && <AlertTriangle size={13} color={priority === p.key ? p.color : TEXT_MUTED} />}
                    <Text style={[styles.priorityText, priority === p.key && { color: p.color }]}>
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Calendar size={16} color={RED} />
              <Text style={styles.sectionTitle}>Schedule & Location</Text>
            </View>

            <View style={styles.rowInputs}>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.label}>Date <Text style={styles.required}>*</Text></Text>
                <View style={[styles.inputWrap, errors.date ? styles.inputError : null]}>
                  <Calendar size={16} color={TEXT_MUTED} />
                  <TextInput
                    style={styles.input}
                    value={date}
                    onChangeText={setDate}
                    placeholder="2026-03-10"
                    placeholderTextColor={TEXT_MUTED}
                    testID="input-date"
                  />
                </View>
                {errors.date && <Text style={styles.errorText}>{errors.date}</Text>}
              </View>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.label}>Time <Text style={styles.required}>*</Text></Text>
                <View style={[styles.inputWrap, errors.time ? styles.inputError : null]}>
                  <Clock size={16} color={TEXT_MUTED} />
                  <TextInput
                    style={styles.input}
                    value={time}
                    onChangeText={setTime}
                    placeholder="09:00 AM"
                    placeholderTextColor={TEXT_MUTED}
                    testID="input-time"
                  />
                </View>
                {errors.time && <Text style={styles.errorText}>{errors.time}</Text>}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Address <Text style={styles.required}>*</Text></Text>
              <View style={[styles.inputWrap, errors.address ? styles.inputError : null]}>
                <MapPin size={16} color={TEXT_MUTED} />
                <TextInput
                  style={styles.input}
                  value={address}
                  onChangeText={setAddress}
                  placeholder="42 Victoria Road, London SW1"
                  placeholderTextColor={TEXT_MUTED}
                  testID="input-address"
                />
              </View>
              {errors.address && <Text style={styles.errorText}>{errors.address}</Text>}
            </View>

            <View style={styles.rowInputs}>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.label}>Est. Duration <Text style={styles.required}>*</Text></Text>
                <View style={[styles.inputWrap, errors.estimatedDuration ? styles.inputError : null]}>
                  <Timer size={16} color={TEXT_MUTED} />
                  <TextInput
                    style={styles.input}
                    value={estimatedDuration}
                    onChangeText={setEstimatedDuration}
                    placeholder="2 hours"
                    placeholderTextColor={TEXT_MUTED}
                    testID="input-duration"
                  />
                </View>
                {errors.estimatedDuration && <Text style={styles.errorText}>{errors.estimatedDuration}</Text>}
              </View>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.label}>Quoted Price (£)</Text>
                <View style={styles.inputWrap}>
                  <Text style={{ fontSize: 16, color: TEXT_DIM, fontWeight: '700' as const }}>£</Text>
                  <TextInput
                    style={styles.input}
                    value={quotedPrice}
                    onChangeText={setQuotedPrice}
                    placeholder="185.00"
                    placeholderTextColor={TEXT_MUTED}
                    keyboardType="decimal-pad"
                    testID="input-price"
                  />
                </View>
              </View>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <UserCheck size={16} color={RED} />
              <Text style={styles.sectionTitle}>Assign Tradesperson</Text>
            </View>

            <TouchableOpacity
              style={[styles.pickerBtn, errors.worker ? styles.inputError : null]}
              onPress={() => setShowWorkerPicker(!showWorkerPicker)}
              testID="picker-worker"
            >
              <UserCheck size={16} color={TEXT_MUTED} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.pickerText, selectedWorker ? styles.pickerTextSelected : null]}>
                  {selectedWorker?.name || 'Select a tradesperson...'}
                </Text>
                {selectedWorker && (
                  <Text style={styles.workerSpecialty}>{selectedWorker.specialty ? `${selectedWorker.specialty} · ` : ''}{selectedWorker.email}</Text>
                )}
              </View>
              <ChevronDown size={16} color={TEXT_MUTED} />
            </TouchableOpacity>
            {errors.worker && <Text style={styles.errorText}>{errors.worker}</Text>}
            {showWorkerPicker && (
              <View style={styles.pickerOptions}>
                {workersLoading ? (
                  <View style={styles.workerLoadingWrap}>
                    <ActivityIndicator size="small" color={RED} />
                    <Text style={styles.workerLoadingText}>Loading tradespersons...</Text>
                  </View>
                ) : workersError ? (
                  <View style={styles.workerLoadingWrap}>
                    <AlertTriangle size={16} color={AMBER} />
                    <Text style={styles.workerErrorText}>{workersError}</Text>
                    <TouchableOpacity
                      style={styles.retryBtn}
                      onPress={() => {
                        setWorkersLoading(true);
                        setWorkersError(null);
                        const fetchAgain = async () => {
                          try {
                            const result = await trpcClient.admin.getWorkers.query({ adminUserId: user?.id ?? '' });
                            setWorkers(result.filter((w: Worker) => w.status === 'active'));
                          } catch {
                            setWorkersError('Could not load tradespersons.');
                          } finally {
                            setWorkersLoading(false);
                          }
                        };
                        void fetchAgain();
                      }}
                    >
                      <Text style={styles.retryBtnText}>Retry</Text>
                    </TouchableOpacity>
                  </View>
                ) : workers.length === 0 ? (
                  <View style={styles.workerLoadingWrap}>
                    <Text style={styles.workerLoadingText}>No active tradespersons found in the system.</Text>
                  </View>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10, borderBottomWidth: 1, borderBottomColor: SURFACE_3 }}>
                      {['all', ...Array.from(new Set(workers.map(w => w.specialty).filter(Boolean)))].map((spec) => (
                        <TouchableOpacity
                          key={spec}
                          style={[{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: workerSpecialtyFilter === spec ? RED_DIM : SURFACE_3 }]}
                          onPress={() => setWorkerSpecialtyFilter(spec as string)}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '600' as const, color: workerSpecialtyFilter === spec ? RED : TEXT_DIM }}>
                            {spec === 'all' ? 'All' : spec}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {workers.filter(w => workerSpecialtyFilter === 'all' || w.specialty === workerSpecialtyFilter).map((w) => (
                    <TouchableOpacity
                      key={w.id}
                      style={[styles.pickerOption, selectedWorkerId === w.id && styles.pickerOptionActive]}
                      onPress={() => { setSelectedWorkerId(w.id); setShowWorkerPicker(false); }}
                    >
                      <View style={styles.workerOptionRow}>
                        <View style={styles.workerAvatar}>
                          <Text style={styles.workerAvatarText}>{w.name.charAt(0)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.pickerOptionText, selectedWorkerId === w.id && styles.pickerOptionTextActive]}>
                            {w.name}
                          </Text>
                          <Text style={styles.pickerOptionSub}>{w.specialty ? `${w.specialty} · ` : ''}{w.email} {w.phone ? `· ${w.phone}` : ''}  </Text>
                        </View>
                        <View style={[styles.statusDot, { backgroundColor: SUCCESS }]} />
                      </View>
                    </TouchableOpacity>
                    ))}
                  </>
                )}
              </View>
            )}
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Building2 size={16} color={RED} />
              <Text style={styles.sectionTitle}>Property Details</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Property Type</Text>
              <TouchableOpacity
                style={styles.pickerBtn}
                onPress={() => setShowPropertyTypePicker(!showPropertyTypePicker)}
                testID="picker-property-type"
              >
                <Building2 size={16} color={TEXT_MUTED} />
                <Text style={[styles.pickerText, styles.pickerTextSelected]}>
                  {PROPERTY_TYPES.find((p) => p.key === propertyType)?.label}
                </Text>
                <ChevronDown size={16} color={TEXT_MUTED} />
              </TouchableOpacity>
              {showPropertyTypePicker && (
                <View style={styles.pickerOptions}>
                  {PROPERTY_TYPES.map((p) => (
                    <TouchableOpacity
                      key={p.key}
                      style={[styles.pickerOption, propertyType === p.key && styles.pickerOptionActive]}
                      onPress={() => { setPropertyType(p.key); setShowPropertyTypePicker(false); }}
                    >
                      <Text style={[styles.pickerOptionText, propertyType === p.key && styles.pickerOptionTextActive]}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Property Name</Text>
              <View style={styles.inputWrap}>
                <Building2 size={16} color={TEXT_MUTED} />
                <TextInput
                  style={styles.input}
                  value={propertyName}
                  onChangeText={setPropertyName}
                  placeholder="e.g. Victoria Terrace House"
                  placeholderTextColor={TEXT_MUTED}
                  testID="input-property-name"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Access Notes</Text>
              <View style={[styles.inputWrap, styles.textAreaWrap]}>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={accessNotes}
                  onChangeText={setAccessNotes}
                  placeholder="Gate codes, parking info, special instructions..."
                  placeholderTextColor={TEXT_MUTED}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  testID="input-access-notes"
                />
              </View>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <ImageIcon size={16} color={RED} />
              <Text style={styles.sectionTitle}>Property Photos</Text>
            </View>

            <View style={styles.jobImagesGrid}>
              {jobImages.map((img, index) => (
                <View key={index} style={styles.jobImageWrap}>
                  <Image source={{ uri: img }} style={styles.jobImageThumb} resizeMode="cover" />
                  <TouchableOpacity
                    style={styles.jobImageRemove}
                    onPress={() => setJobImages((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <X size={14} color="#FFF" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={styles.addImageBtn}
              onPress={() => {
                showImagePickerOptions((img: PickedImage) => {
                  setJobImages((prev) => [...prev, img.base64]);
                  console.log('[AdminCreateJob] Property image added, size:', Math.round(img.base64.length / 1024), 'KB');
                });
              }}
              testID="add-job-image-btn"
            >
              <Camera size={18} color={TEAL} />
              <Text style={styles.addImageText}>{jobImages.length > 0 ? 'Add Another Photo' : 'Upload Property Photo'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <FileText size={16} color={RED} />
              <Text style={styles.sectionTitle}>Work Instructions</Text>
            </View>

            {workInstructions.map((instruction, index) => (
              <View key={index} style={styles.instructionRow}>
                <View style={styles.instructionNum}>
                  <Text style={styles.instructionNumText}>{index + 1}</Text>
                </View>
                <View style={[styles.inputWrap, { flex: 1 }]}>
                  <TextInput
                    style={styles.input}
                    value={instruction}
                    onChangeText={(val) => updateInstruction(index, val)}
                    placeholder={`Step ${index + 1}...`}
                    placeholderTextColor={TEXT_MUTED}
                    testID={`input-instruction-${index}`}
                  />
                </View>
                {workInstructions.length > 1 && (
                  <TouchableOpacity style={styles.removeInstructionBtn} onPress={() => removeInstruction(index)}>
                    <X size={16} color={RED} />
                  </TouchableOpacity>
                )}
              </View>
            ))}

            <TouchableOpacity style={styles.addInstructionBtn} onPress={addInstruction} testID="add-instruction-btn">
              <Plus size={16} color={TEAL} />
              <Text style={styles.addInstructionText}>Add Step</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <StickyNote size={16} color={RED} />
              <Text style={styles.sectionTitle}>Additional Notes</Text>
            </View>
            <View style={[styles.inputWrap, styles.textAreaWrap]}>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={notes}
                onChangeText={setNotes}
                placeholder="Any additional information about the job..."
                placeholderTextColor={TEXT_MUTED}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                testID="input-notes"
              />
            </View>
          </View>

          <View style={styles.summaryBlock}>
            <Text style={styles.summaryTitle}>Job Summary</Text>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Service</Text>
              <Text style={styles.summaryValue}>{selectedService || '—'}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Customer</Text>
              <Text style={styles.summaryValue}>{customerName || '—'}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Assigned to</Text>
              <Text style={styles.summaryValue}>{selectedWorker?.name || '—'}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Schedule</Text>
              <Text style={styles.summaryValue}>{date && time ? `${date} · ${time}` : '—'}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Priority</Text>
              <View style={[styles.summaryPriority, { backgroundColor: PRIORITIES.find((p) => p.key === priority)?.bg }]}>
                <Text style={[styles.summaryPriorityText, { color: PRIORITIES.find((p) => p.key === priority)?.color }]}>
                  {priority.toUpperCase()}
                </Text>
              </View>
            </View>
            {quotedPrice ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Quote</Text>
                <Text style={[styles.summaryValue, { color: SUCCESS }]}>£{quotedPrice}</Text>
              </View>
            ) : null}
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={isSubmitting}
            activeOpacity={0.8}
            testID="submit-job-btn"
          >
            {isSubmitting ? (
              <Text style={styles.submitBtnText}>Creating Job...</Text>
            ) : (
              <>
                <CheckCircle size={20} color="#FFF" />
                <Text style={styles.submitBtnText}>Create Job & Assign</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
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
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_2,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: SURFACE_2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: TEXT,
  },
  headerSub: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  sectionBlock: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: TEXT,
    letterSpacing: 0.3,
  },
  inputGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEXT_DIM,
    marginBottom: 6,
  },
  required: {
    color: RED,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: SURFACE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputError: {
    borderColor: RED,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: TEXT,
    padding: 0,
  },
  textAreaWrap: {
    alignItems: 'flex-start',
    paddingVertical: 12,
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top' as const,
  },
  errorText: {
    fontSize: 12,
    color: RED,
    marginTop: 4,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: SURFACE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  pickerText: {
    flex: 1,
    fontSize: 15,
    color: TEXT_MUTED,
  },
  pickerTextSelected: {
    color: TEXT,
  },
  pickerOptions: {
    marginTop: 6,
    backgroundColor: SURFACE_2,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: BORDER,
  },
  pickerOption: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_3,
  },
  pickerOptionActive: {
    backgroundColor: RED_DIM,
  },
  pickerOptionText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: TEXT,
  },
  pickerOptionTextActive: {
    color: RED,
  },
  pickerOptionSub: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 2,
  },
  workerSpecialty: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 2,
  },
  workerOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  workerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: RED_DIM,
    justifyContent: 'center',
    alignItems: 'center',
  },
  workerAvatarText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: RED,
  },
  workerLoadingWrap: {
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  workerLoadingText: {
    fontSize: 13,
    color: TEXT_DIM,
    textAlign: 'center' as const,
  },
  workerErrorText: {
    fontSize: 13,
    color: AMBER,
    textAlign: 'center' as const,
  },
  retryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: RED_DIM,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: RED,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 10,
  },
  priorityChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
  },
  priorityText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: TEXT_DIM,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 12,
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  instructionNum: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: SURFACE_2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  instructionNumText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: TEXT_DIM,
  },
  removeInstructionBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: RED_DIM,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addInstructionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: TEAL_DIM,
    borderWidth: 1,
    borderColor: 'rgba(26, 188, 156, 0.3)',
    borderStyle: 'dashed',
  },
  addInstructionText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEAL,
  },
  summaryBlock: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: BORDER,
  },
  summaryTitle: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_2,
  },
  summaryLabel: {
    fontSize: 13,
    color: TEXT_DIM,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEXT,
    maxWidth: '60%',
    textAlign: 'right' as const,
  },
  summaryPriority: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  summaryPriorityText: {
    fontSize: 11,
    fontWeight: '800' as const,
    letterSpacing: 0.5,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: RED,
    paddingVertical: 18,
    borderRadius: 16,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: '#FFF',
  },
  successOverlay: {
    flex: 1,
    backgroundColor: DARK,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  successContent: {
    alignItems: 'center',
  },
  successIconWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(46, 204, 113, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  successTitle: {
    fontSize: 26,
    fontWeight: '800' as const,
    color: TEXT,
    marginBottom: 10,
  },
  successSub: {
    fontSize: 15,
    color: TEXT_DIM,
    textAlign: 'center',
    lineHeight: 22,
  },
  jobIdBadge: {
    backgroundColor: SURFACE,
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TEAL,
  },
  jobIdLabel: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: TEXT_DIM,
    marginBottom: 4,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
  },
  jobIdValue: {
    fontSize: 24,
    fontWeight: '800' as const,
    color: TEAL,
    letterSpacing: 2,
  },
  jobImagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  jobImageWrap: {
    position: 'relative' as const,
    width: 100,
    height: 100,
    borderRadius: 12,
    overflow: 'hidden',
  },
  jobImageThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    backgroundColor: SURFACE_2,
  },
  jobImageRemove: {
    position: 'absolute' as const,
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  addImageBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: TEAL_DIM,
    borderWidth: 1,
    borderColor: 'rgba(26, 188, 156, 0.3)',
    borderStyle: 'dashed' as const,
  },
  addImageText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: TEAL,
  },
  customerSearchWrap: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_3,
  },
  customerSearchInput: {
    fontSize: 14,
    color: TEXT,
    backgroundColor: SURFACE,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: BORDER,
  },
  manualEntryBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: SURFACE_3,
  },
  manualEntryText: {
    fontSize: 13,
    color: TEXT_DIM,
    fontWeight: '500' as const,
  },
});
