import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  RefreshControl,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  FileText,
  Receipt,
  CreditCard,
  Plus,
  Edit3,
  Trash2,
  CheckCircle,
  X,
  ChevronDown,
  PoundSterling,
  User,
  Search,
  Briefcase,
} from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { trpc, trpcClient } from '@/lib/trpc';

const DARK = '#0F0F1A';
const SURFACE = '#1A1A2E';
const SURFACE_2 = '#242440';
const SURFACE_3 = '#2E2E4A';
const RED = '#E74C3C';
const RED_DIM = 'rgba(231, 76, 60, 0.15)';
const TEAL = '#1ABC9C';
const AMBER = '#F39C12';
const AMBER_DIM = 'rgba(243, 156, 18, 0.15)';
const BLUE = '#3498DB';
const BLUE_DIM = 'rgba(52, 152, 219, 0.15)';
const TEXT = '#F1F1F1';
const TEXT_DIM = '#8B8BA3';
const SUCCESS = '#2ECC71';
const SUCCESS_DIM = 'rgba(46, 204, 113, 0.15)';

type FinanceTab = 'quotes' | 'invoices' | 'payments';
type QuoteStatus = 'pending' | 'approved' | 'rejected';
type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue';
type PaymentStatus = 'completed' | 'refunded' | 'pending';

const quoteStatusConfig: Record<string, { color: string; bg: string }> = {
  pending: { color: AMBER, bg: AMBER_DIM },
  approved: { color: SUCCESS, bg: SUCCESS_DIM },
  rejected: { color: RED, bg: RED_DIM },
};

const invoiceStatusConfig: Record<string, { color: string; bg: string }> = {
  draft: { color: TEXT_DIM, bg: SURFACE_2 },
  sent: { color: BLUE, bg: BLUE_DIM },
  paid: { color: SUCCESS, bg: SUCCESS_DIM },
  overdue: { color: RED, bg: RED_DIM },
};

const paymentStatusConfig: Record<string, { color: string; bg: string }> = {
  completed: { color: SUCCESS, bg: SUCCESS_DIM },
  refunded: { color: RED, bg: RED_DIM },
  pending: { color: AMBER, bg: AMBER_DIM },
};

type ModalType = 'createQuote' | 'editQuote' | 'createInvoice' | 'editInvoice' | 'createPayment' | 'statusPicker' | null;

interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
}

interface JobOption {
  id: string;
  displayId?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  service?: string;
  status?: string;
}

interface FormData {
  jobId: string;
  customerId: string;
  customerName: string;
  amount: string;
  description: string;
  dueDate: string;
  invoiceId: string;
  method: string;
  notes: string;
  quoteId: string;
  depositPercent: string;
  sendToCustomer: boolean;
}

const emptyForm: FormData = {
  jobId: '',
  customerId: '',
  customerName: '',
  amount: '',
  description: '',
  dueDate: '',
  invoiceId: '',
  method: '',
  notes: '',
  quoteId: '',
  depositPercent: '30',
  sendToCustomer: true,
};

export default function AdminFinancePage() {
  const { user } = useAuth();
  const adminUserId = user?.id ?? '';
  const [activeTab, setActiveTab] = useState<FinanceTab>('quotes');
  const [modalType, setModalType] = useState<ModalType>(null);
  const [formData, setFormData] = useState<FormData>(emptyForm);
  const [editId, setEditId] = useState<string>('');
  const [statusPickerTarget, setStatusPickerTarget] = useState<{ type: string; id: string; currentStatus: string } | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customersLoading, setCustomersLoading] = useState<boolean>(true);
  const [showCustomerPicker, setShowCustomerPicker] = useState<boolean>(false);
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [showJobPicker, setShowJobPicker] = useState<boolean>(false);
  const [jobDisplayId, setJobDisplayId] = useState<string>('');

  const utils = trpc.useUtils();

  const quotesQuery = trpc.finance.getQuotes.useQuery(
    { adminUserId },
    { enabled: !!adminUserId }
  );
  const invoicesQuery = trpc.finance.getInvoices.useQuery(
    { adminUserId },
    { enabled: !!adminUserId }
  );
  const paymentsQuery = trpc.finance.getPayments.useQuery(
    { adminUserId },
    { enabled: !!adminUserId }
  );

  const createQuoteMut = trpc.finance.createQuote.useMutation({
    onSuccess: () => {
      utils.finance.getQuotes.invalidate();
      closeModal();
      console.log('Quote created successfully');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const updateQuoteMut = trpc.finance.updateQuote.useMutation({
    onSuccess: () => {
      utils.finance.getQuotes.invalidate();
      closeModal();
      console.log('Quote updated successfully');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const updateQuoteStatusMut = trpc.finance.updateQuoteStatus.useMutation({
    onSuccess: () => {
      utils.finance.getQuotes.invalidate();
      setStatusPickerTarget(null);
      setModalType(null);
      console.log('Quote status updated');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const deleteQuoteMut = trpc.finance.deleteQuote.useMutation({
    onSuccess: () => {
      utils.finance.getQuotes.invalidate();
      console.log('Quote deleted');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const createInvoiceMut = trpc.finance.createInvoice.useMutation({
    onSuccess: () => {
      utils.finance.getInvoices.invalidate();
      closeModal();
      console.log('Invoice created successfully');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const updateInvoiceMut = trpc.finance.updateInvoice.useMutation({
    onSuccess: () => {
      utils.finance.getInvoices.invalidate();
      closeModal();
      console.log('Invoice updated successfully');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const updateInvoiceStatusMut = trpc.finance.updateInvoiceStatus.useMutation({
    onSuccess: () => {
      utils.finance.getInvoices.invalidate();
      setStatusPickerTarget(null);
      setModalType(null);
      console.log('Invoice status updated');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const deleteInvoiceMut = trpc.finance.deleteInvoice.useMutation({
    onSuccess: () => {
      utils.finance.getInvoices.invalidate();
      console.log('Invoice deleted');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const createPaymentMut = trpc.finance.createPayment.useMutation({
    onSuccess: () => {
      utils.finance.getPayments.invalidate();
      closeModal();
      console.log('Payment created successfully');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const updatePaymentStatusMut = trpc.finance.updatePaymentStatus.useMutation({
    onSuccess: () => {
      utils.finance.getPayments.invalidate();
      setStatusPickerTarget(null);
      setModalType(null);
      console.log('Payment status updated');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const deletePaymentMut = trpc.finance.deletePayment.useMutation({
    onSuccess: () => {
      utils.finance.getPayments.invalidate();
      console.log('Payment deleted');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  useEffect(() => {
    if (!adminUserId) return;
    const fetchCustomers = async () => {
      try {
        setCustomersLoading(true);
        const result = await trpcClient.admin.getCustomers.query({ adminUserId });
        const active = result.filter((c: Customer) => c.status === 'active');
        setCustomers(active);
      } catch { /* keep previous list */ }
      finally { setCustomersLoading(false); }
    };
    void fetchCustomers();
  }, [adminUserId]);

  const filteredCustomers = customers.filter((c) => {
    if (!customerSearch.trim()) return true;
    const search = customerSearch.toLowerCase();
    return c.name.toLowerCase().includes(search) || c.email.toLowerCase().includes(search) || c.phone.toLowerCase().includes(search);
  });

  const allJobsQuery = trpc.jobs.getAllJobs.useQuery(
    { adminUserId },
    { enabled: !!adminUserId }
  );

  const customerJobs: JobOption[] = React.useMemo(() => {
    const list = (allJobsQuery.data as any[] | undefined) ?? [];
    if (!formData.customerId) return [];
    const cid = formData.customerId;
    const cemail = customers.find((c) => c.id === cid)?.email?.toLowerCase();
    return list
      .filter((j: any) => {
        const jc = j?.customerId ?? j?.customer_id;
        if (jc && jc === cid) return true;
        const je = (j?.customerEmail ?? j?.customer_email ?? '').toLowerCase();
        if (cemail && je && je === cemail) return true;
        return false;
      })
      .map((j: any) => ({
        id: j.id ?? j.jobId,
        displayId: j.displayId ?? j.display_id ?? j.job_code,
        customerId: j.customerId ?? j.customer_id,
        customerName: j.customerName ?? j.customer_name,
        customerEmail: j.customerEmail ?? j.customer_email,
        service: j.service ?? j.serviceName ?? j.service_name,
        status: j.status,
      }));
  }, [allJobsQuery.data, formData.customerId, customers]);

  const selectJob = useCallback((job: JobOption) => {
    setFormData((prev) => ({ ...prev, jobId: job.id }));
    setJobDisplayId(job.displayId ?? job.id);
    setShowJobPicker(false);
  }, []);

  const selectCustomer = useCallback((customer: Customer) => {
    const anyCustomer = customer as unknown as Record<string, unknown>;
    const resolvedId =
      (typeof anyCustomer.user_id === 'string' && (anyCustomer.user_id as string)) ||
      (typeof anyCustomer.userId === 'string' && (anyCustomer.userId as string)) ||
      (typeof anyCustomer.auth_user_id === 'string' && (anyCustomer.auth_user_id as string)) ||
      customer.id;
    setFormData((prev) => ({
      ...prev,
      customerId: resolvedId,
      customerName: customer.name,
      // Clear previously-selected job when customer changes
      jobId: '',
    }));
    setJobDisplayId('');
    setShowCustomerPicker(false);
    setCustomerSearch('');
  }, []);

  const closeModal = useCallback(() => {
    setModalType(null);
    setFormData(emptyForm);
    setEditId('');
    setStatusPickerTarget(null);
    setShowCustomerPicker(false);
    setCustomerSearch('');
    setShowJobPicker(false);
    setJobDisplayId('');
  }, []);

  const handleCreateQuote = useCallback(() => {
    if (!formData.customerId) {
      Alert.alert('Missing Customer', 'Please select a registered customer from the picker so the quote appears in their portal.');
      return;
    }
    if (!formData.jobId.trim() || !formData.customerName.trim() || !formData.amount.trim()) {
      Alert.alert('Missing Fields', 'Please select a job and enter an amount.');
      return;
    }
    createQuoteMut.mutate({
      adminUserId,
      jobId: formData.jobId.trim(),
      customerId: formData.customerId,
      customerName: formData.customerName.trim(),
      amount: formData.amount.trim(),
      depositPercent: formData.depositPercent.trim() || '30',
      description: formData.description.trim() || undefined,
      sendToCustomer: formData.sendToCustomer,
    });
  }, [formData, adminUserId, createQuoteMut]);

  const handleUpdateQuote = useCallback(() => {
    updateQuoteMut.mutate({
      adminUserId,
      quoteId: editId,
      amount: formData.amount.trim() || undefined,
      description: formData.description.trim() || undefined,
      customerName: formData.customerName.trim() || undefined,
      customerId: formData.customerId || undefined,
    });
  }, [formData, editId, adminUserId, updateQuoteMut]);

  const handleCreateInvoice = useCallback(() => {
    if (!formData.customerId) {
      Alert.alert('Missing Customer', 'Please select a registered customer from the picker so the invoice appears in their portal.');
      return;
    }
    if (!formData.jobId.trim() || !formData.customerName.trim() || !formData.amount.trim()) {
      Alert.alert('Missing Fields', 'Please select a job and enter an amount.');
      return;
    }
    createInvoiceMut.mutate({
      adminUserId,
      jobId: formData.jobId.trim(),
      customerId: formData.customerId || undefined,
      customerName: formData.customerName.trim(),
      amount: formData.amount.trim(),
      quoteId: formData.quoteId.trim() || undefined,
      dueDate: formData.dueDate.trim() || undefined,
      description: formData.description.trim() || undefined,
    });
  }, [formData, adminUserId, createInvoiceMut]);

  const handleUpdateInvoice = useCallback(() => {
    updateInvoiceMut.mutate({
      adminUserId,
      invoiceId: editId,
      amount: formData.amount.trim() || undefined,
      description: formData.description.trim() || undefined,
      customerName: formData.customerName.trim() || undefined,
      customerId: formData.customerId || undefined,
      dueDate: formData.dueDate.trim() || undefined,
    });
  }, [formData, editId, adminUserId, updateInvoiceMut]);

  const handleCreatePayment = useCallback(() => {
    if (!formData.invoiceId.trim() || !formData.customerName.trim() || !formData.amount.trim() || !formData.method.trim()) {
      Alert.alert('Missing Fields', 'Please fill in Invoice ID, Customer Name, Amount, and Method.');
      return;
    }
    createPaymentMut.mutate({
      adminUserId,
      invoiceId: formData.invoiceId.trim(),
      customerId: formData.customerId || undefined,
      customerName: formData.customerName.trim(),
      amount: formData.amount.trim(),
      method: formData.method.trim(),
      notes: formData.notes.trim() || undefined,
    });
  }, [formData, adminUserId, createPaymentMut]);

  const confirmDelete = useCallback((type: string, id: string, name: string) => {
    Alert.alert(
      'Confirm Delete',
      `Delete ${type} for ${name}? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (type === 'quote') deleteQuoteMut.mutate({ adminUserId, quoteId: id });
            else if (type === 'invoice') deleteInvoiceMut.mutate({ adminUserId, invoiceId: id });
            else if (type === 'payment') deletePaymentMut.mutate({ adminUserId, paymentId: id });
          },
        },
      ]
    );
  }, [adminUserId, deleteQuoteMut, deleteInvoiceMut, deletePaymentMut]);

  const openStatusPicker = useCallback((type: string, id: string, currentStatus: string) => {
    setStatusPickerTarget({ type, id, currentStatus });
    setModalType('statusPicker');
  }, []);

  const handleStatusChange = useCallback((newStatus: string) => {
    if (!statusPickerTarget) return;
    const { type, id } = statusPickerTarget;
    if (type === 'quote') {
      updateQuoteStatusMut.mutate({ adminUserId, quoteId: id, status: newStatus as QuoteStatus });
    } else if (type === 'invoice') {
      updateInvoiceStatusMut.mutate({ adminUserId, invoiceId: id, status: newStatus as InvoiceStatus });
    } else if (type === 'payment') {
      updatePaymentStatusMut.mutate({ adminUserId, paymentId: id, status: newStatus as PaymentStatus });
    }
  }, [statusPickerTarget, adminUserId, updateQuoteStatusMut, updateInvoiceStatusMut, updatePaymentStatusMut]);

  const onRefresh = useCallback(() => {
    if (activeTab === 'quotes') quotesQuery.refetch();
    else if (activeTab === 'invoices') invoicesQuery.refetch();
    else paymentsQuery.refetch();
  }, [activeTab, quotesQuery, invoicesQuery, paymentsQuery]);

  const isLoading = quotesQuery.isLoading || invoicesQuery.isLoading || paymentsQuery.isLoading;
  const isRefreshing = quotesQuery.isRefetching || invoicesQuery.isRefetching || paymentsQuery.isRefetching;

  const tabs: { key: FinanceTab; label: string; icon: typeof FileText }[] = [
    { key: 'quotes', label: 'Quotes', icon: FileText },
    { key: 'invoices', label: 'Invoices', icon: Receipt },
    { key: 'payments', label: 'Payments', icon: CreditCard },
  ];

  const getStatusOptions = (): string[] => {
    if (!statusPickerTarget) return [];
    if (statusPickerTarget.type === 'quote') return ['pending', 'approved', 'rejected'];
    if (statusPickerTarget.type === 'invoice') return ['draft', 'sent', 'paid', 'overdue'];
    if (statusPickerTarget.type === 'payment') return ['pending', 'completed', 'refunded'];
    return [];
  };

  const getStatusConfig = (type: string, status: string) => {
    if (type === 'quote') return quoteStatusConfig[status] ?? { color: TEXT_DIM, bg: SURFACE_2 };
    if (type === 'invoice') return invoiceStatusConfig[status] ?? { color: TEXT_DIM, bg: SURFACE_2 };
    return paymentStatusConfig[status] ?? { color: TEXT_DIM, bg: SURFACE_2 };
  };

  const isMutating = createQuoteMut.isPending || updateQuoteMut.isPending || createInvoiceMut.isPending
    || updateInvoiceMut.isPending || createPaymentMut.isPending;

  const renderFormModal = () => {
    if (!modalType || modalType === 'statusPicker') return null;

    const isCreate = modalType.startsWith('create');
    let title = '';
    let onSubmit = () => {};

    switch (modalType) {
      case 'createQuote':
        title = 'New Quote';
        onSubmit = handleCreateQuote;
        break;
      case 'editQuote':
        title = 'Edit Quote';
        onSubmit = handleUpdateQuote;
        break;
      case 'createInvoice':
        title = 'New Invoice';
        onSubmit = handleCreateInvoice;
        break;
      case 'editInvoice':
        title = 'Edit Invoice';
        onSubmit = handleUpdateInvoice;
        break;
      case 'createPayment':
        title = 'Record Payment';
        onSubmit = handleCreatePayment;
        break;
    }

    const showJobId = modalType === 'createQuote' || modalType === 'createInvoice';
    const showInvoiceId = modalType === 'createPayment';
    const showQuoteId = modalType === 'createInvoice';
    const showMethod = modalType === 'createPayment';
    const showDueDate = modalType === 'createInvoice' || modalType === 'editInvoice';
    const showNotes = modalType === 'createPayment';
    const showDeposit = modalType === 'createQuote';
    const showSendToCustomer = modalType === 'createQuote';

    return (
      <Modal visible transparent animationType="slide" onRequestClose={closeModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{title}</Text>
              <TouchableOpacity onPress={closeModal} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <X size={22} color={TEXT_DIM} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {showJobId && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Select Job *</Text>
                  <TouchableOpacity
                    style={[styles.pickerBtn, !formData.jobId && isCreate ? styles.pickerBtnError : null]}
                    onPress={() => {
                      if (!formData.customerId) {
                        Alert.alert('Pick a customer first', 'Select a registered customer above before choosing a job.');
                        return;
                      }
                      setShowJobPicker(!showJobPicker);
                    }}
                  >
                    <Briefcase size={16} color={TEXT_DIM} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.pickerText, formData.jobId ? styles.pickerTextSelected : null]}>
                        {formData.jobId
                          ? (jobDisplayId || formData.jobId)
                          : (formData.customerId ? 'Select a job for this customer...' : 'Pick a customer first')}
                      </Text>
                      {formData.jobId && jobDisplayId && jobDisplayId !== formData.jobId ? (
                        <Text style={styles.pickerSub}>{formData.jobId}</Text>
                      ) : null}
                    </View>
                    <ChevronDown size={16} color={TEXT_DIM} />
                  </TouchableOpacity>
                  {showJobPicker && (
                    <View style={styles.pickerOptions}>
                      {allJobsQuery.isLoading ? (
                        <View style={styles.pickerLoading}>
                          <ActivityIndicator size="small" color={TEAL} />
                          <Text style={styles.pickerLoadingText}>Loading jobs...</Text>
                        </View>
                      ) : customerJobs.length === 0 ? (
                        <View style={styles.pickerLoading}>
                          <Text style={styles.pickerLoadingText}>No jobs found for this customer.</Text>
                        </View>
                      ) : (
                        <ScrollView style={styles.pickerScroll} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
                          {customerJobs.map((j) => (
                            <TouchableOpacity
                              key={j.id}
                              style={[styles.pickerOption, formData.jobId === j.id && styles.pickerOptionActive]}
                              onPress={() => selectJob(j)}
                            >
                              <View style={styles.pickerOptionAvatar}>
                                <Briefcase size={14} color={TEAL} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.pickerOptionText, formData.jobId === j.id && styles.pickerOptionTextActive]}>
                                  {j.displayId || j.id}
                                </Text>
                                <Text style={styles.pickerOptionSub}>
                                  {(j.service ?? '—')}{j.status ? ' · ' + j.status : ''}
                                </Text>
                              </View>
                              {formData.jobId === j.id && <CheckCircle size={16} color={TEAL} />}
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      )}
                    </View>
                  )}
                </View>
              )}

              {showInvoiceId && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Invoice ID *</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.invoiceId}
                    onChangeText={(v) => setFormData((prev) => ({ ...prev, invoiceId: v }))}
                    placeholder="e.g. inv_123"
                    placeholderTextColor={TEXT_DIM}
                  />
                </View>
              )}

              {showQuoteId && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Quote ID (optional)</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.quoteId}
                    onChangeText={(v) => setFormData((prev) => ({ ...prev, quoteId: v }))}
                    placeholder="Link to quote"
                    placeholderTextColor={TEXT_DIM}
                  />
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Select Customer {isCreate ? '*' : ''}</Text>
                <TouchableOpacity
                  style={[styles.pickerBtn, !formData.customerId && isCreate ? styles.pickerBtnError : null]}
                  onPress={() => setShowCustomerPicker(!showCustomerPicker)}
                >
                  <User size={16} color={TEXT_DIM} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.pickerText, formData.customerId ? styles.pickerTextSelected : null]}>
                      {formData.customerId ? formData.customerName : 'Select a registered customer...'}
                    </Text>
                    {formData.customerId ? (
                      <Text style={styles.pickerSub}>
                        {(() => {
                          const selected = customers.find((c) => c.id === formData.customerId);
                          return selected ? `${selected.email}${selected.phone ? ' · ' + selected.phone : ''}` : '';
                        })()}
                      </Text>
                    ) : null}
                  </View>
                  <ChevronDown size={16} color={TEXT_DIM} />
                </TouchableOpacity>
                {showCustomerPicker && (
                  <View style={styles.pickerOptions}>
                    <View style={styles.customerSearchWrap}>
                      <Search size={14} color={TEXT_DIM} />
                      <TextInput
                        style={styles.customerSearchInput}
                        value={customerSearch}
                        onChangeText={setCustomerSearch}
                        placeholder="Search by name, email or phone..."
                        placeholderTextColor={TEXT_DIM}
                        autoCapitalize="none"
                      />
                    </View>
                    {customersLoading ? (
                      <View style={styles.pickerLoading}>
                        <ActivityIndicator size="small" color={TEAL} />
                        <Text style={styles.pickerLoadingText}>Loading customers...</Text>
                      </View>
                    ) : filteredCustomers.length === 0 ? (
                      <View style={styles.pickerLoading}>
                        <Text style={styles.pickerLoadingText}>
                          {customerSearch ? 'No customers match your search.' : 'No registered customers found.'}
                        </Text>
                      </View>
                    ) : (
                      <ScrollView style={styles.pickerScroll} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
                        {filteredCustomers.map((c) => (
                          <TouchableOpacity
                            key={c.id}
                            style={[styles.pickerOption, formData.customerId === c.id && styles.pickerOptionActive]}
                            onPress={() => selectCustomer(c)}
                          >
                            <View style={styles.pickerOptionAvatar}>
                              <Text style={styles.pickerOptionAvatarText}>{c.name.charAt(0)}</Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.pickerOptionText, formData.customerId === c.id && styles.pickerOptionTextActive]}>
                                {c.name}
                              </Text>
                              <Text style={styles.pickerOptionSub}>{c.email}{c.phone ? ' · ' + c.phone : ''}</Text>
                            </View>
                            {formData.customerId === c.id && <CheckCircle size={16} color={TEAL} />}
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    )}
                  </View>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Amount (£) {isCreate ? '*' : ''}</Text>
                <TextInput
                  style={styles.input}
                  value={formData.amount}
                  onChangeText={(v) => setFormData((prev) => ({ ...prev, amount: v }))}
                  placeholder="0.00"
                  placeholderTextColor={TEXT_DIM}
                  keyboardType="decimal-pad"
                />
              </View>

              {showMethod && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Payment Method *</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.method}
                    onChangeText={(v) => setFormData((prev) => ({ ...prev, method: v }))}
                    placeholder="e.g. Bank Transfer, Card"
                    placeholderTextColor={TEXT_DIM}
                  />
                </View>
              )}

              {showDueDate && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Due Date</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.dueDate}
                    onChangeText={(v) => setFormData((prev) => ({ ...prev, dueDate: v }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={TEXT_DIM}
                  />
                </View>
              )}

              {showDeposit && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Deposit % (default 30%)</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.depositPercent}
                    onChangeText={(v) => setFormData((prev) => ({ ...prev, depositPercent: v }))}
                    placeholder="30"
                    placeholderTextColor={TEXT_DIM}
                    keyboardType="decimal-pad"
                  />
                </View>
              )}

              {showSendToCustomer && (
                <TouchableOpacity
                  style={styles.toggleRow}
                  onPress={() => setFormData((prev) => ({ ...prev, sendToCustomer: !prev.sendToCustomer }))}
                  activeOpacity={0.7}
                >
                  <View style={[
                    styles.toggleBox,
                    formData.sendToCustomer && styles.toggleBoxActive,
                  ]}>
                    {formData.sendToCustomer && <CheckCircle size={14} color={TEXT} />}
                  </View>
                  <Text style={styles.toggleLabel}>Send quote to customer for payment</Text>
                </TouchableOpacity>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{showNotes ? 'Notes' : 'Description'}</Text>
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  value={showNotes ? formData.notes : formData.description}
                  onChangeText={(v) =>
                    setFormData((prev) => showNotes ? { ...prev, notes: v } : { ...prev, description: v })
                  }
                  placeholder={showNotes ? 'Payment notes...' : 'Description...'}
                  placeholderTextColor={TEXT_DIM}
                  multiline
                  numberOfLines={3}
                />
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[styles.submitBtn, isMutating && styles.submitBtnDisabled]}
              onPress={onSubmit}
              disabled={isMutating}
            >
              {isMutating ? (
                <ActivityIndicator size="small" color={TEXT} />
              ) : (
                <Text style={styles.submitBtnText}>{isCreate ? 'Create' : 'Save Changes'}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  const renderStatusPickerModal = () => {
    if (modalType !== 'statusPicker' || !statusPickerTarget) return null;
    const options = getStatusOptions();
    const isUpdating = updateQuoteStatusMut.isPending || updateInvoiceStatusMut.isPending || updatePaymentStatusMut.isPending;

    return (
      <Modal visible transparent animationType="fade" onRequestClose={closeModal}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={closeModal}>
          <View style={styles.statusPickerContent}>
            <Text style={styles.statusPickerTitle}>Change Status</Text>
            {options.map((status) => {
              const config = getStatusConfig(statusPickerTarget.type, status);
              const isActive = status === statusPickerTarget.currentStatus;
              return (
                <TouchableOpacity
                  key={status}
                  style={[styles.statusOption, isActive && styles.statusOptionActive]}
                  onPress={() => {
                    if (!isActive) handleStatusChange(status);
                  }}
                  disabled={isUpdating || isActive}
                >
                  <View style={[styles.statusDot, { backgroundColor: config.color }]} />
                  <Text style={[styles.statusOptionText, { color: isActive ? config.color : TEXT }]}>
                    {(status ?? '').charAt(0).toUpperCase() + (status ?? '').slice(1).replace('_', ' ')}
                  </Text>
                  {isActive && <CheckCircle size={16} color={config.color} />}
                </TouchableOpacity>
              );
            })}
            {isUpdating && <ActivityIndicator size="small" color={TEAL} style={{ marginTop: 12 }} />}
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  const renderQuoteCard = (q: { id: string; jobId: string; customerName: string; amount: string; status: string; description?: string | null; createdAt: string }) => {
    const status = q.status ?? 'pending';
    const config = quoteStatusConfig[status] ?? { color: TEXT_DIM, bg: SURFACE_2 };
    const createdDate = (q.createdAt ?? '').split('T')[0] ?? '';
    const amountNum = parseFloat(q.amount ?? '0') || 0;
    return (
      <View key={q.id} style={styles.card}>
        <View style={styles.cardHeader}>
          <TouchableOpacity
            style={[styles.statusPill, { backgroundColor: config.bg }]}
            onPress={() => openStatusPicker('quote', q.id, status)}
          >
            <Text style={[styles.statusPillText, { color: config.color }]}>{status}</Text>
            <ChevronDown size={10} color={config.color} />
          </TouchableOpacity>
          <Text style={styles.cardAmount}>£{amountNum.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</Text>
        </View>
        <Text style={styles.cardCustomer}>{q.customerName ?? ''}</Text>
        {q.description ? <Text style={styles.cardDescription}>{q.description}</Text> : null}
        <View style={styles.cardMeta}>
          <Text style={styles.cardMetaText}>Job: {q.jobId ?? '-'}</Text>
          <Text style={styles.cardMetaText}>{createdDate}</Text>
        </View>
        <View style={styles.cardActions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              setEditId(q.id);
              setFormData({
                ...emptyForm,
                customerId: (q as any).customerId ?? (q as any).customer_id ?? '',
                customerName: q.customerName ?? '',
                amount: q.amount ?? '',
                description: q.description ?? '',
              });
              setModalType('editQuote');
            }}
          >
            <Edit3 size={14} color={BLUE} />
            <Text style={[styles.actionBtnText, { color: BLUE }]}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => confirmDelete('quote', q.id, q.customerName ?? 'this quote')}
          >
            <Trash2 size={14} color={RED} />
            <Text style={[styles.actionBtnText, { color: RED }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderInvoiceCard = (inv: { id: string; jobId: string; customerName: string; amount: string; status: string; dueDate?: string | null; description?: string | null; createdAt: string }) => {
    const status = inv.status ?? 'draft';
    const config = invoiceStatusConfig[status] ?? { color: TEXT_DIM, bg: SURFACE_2 };
    const createdDate = (inv.createdAt ?? '').split('T')[0] ?? '';
    const dueDateStr = inv.dueDate ? (inv.dueDate.split('T')[0] ?? '') : '';
    const amountNum = parseFloat(inv.amount ?? '0') || 0;
    const invId = inv.id ?? '';
    return (
      <View key={inv.id} style={styles.card}>
        <View style={styles.cardHeader}>
          <TouchableOpacity
            style={[styles.statusPill, { backgroundColor: config.bg }]}
            onPress={() => openStatusPicker('invoice', inv.id, status)}
          >
            <Text style={[styles.statusPillText, { color: config.color }]}>{status}</Text>
            <ChevronDown size={10} color={config.color} />
          </TouchableOpacity>
          <Text style={styles.cardAmount}>£{amountNum.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</Text>
        </View>
        <Text style={styles.cardCustomer}>{inv.customerName ?? ''}</Text>
        {inv.description ? <Text style={styles.cardDescription}>{inv.description}</Text> : null}
        <View style={styles.cardMeta}>
          <Text style={styles.cardMetaText}>Invoice: {invId.substring(0, 16)}</Text>
          <Text style={styles.cardMetaText}>{createdDate}</Text>
        </View>
        {!!dueDateStr && (
          <Text style={styles.dueDateText}>Due: {dueDateStr}</Text>
        )}
        <View style={styles.cardActions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              setEditId(inv.id);
              setFormData({
                ...emptyForm,
                customerId: (inv as any).customerId ?? (inv as any).customer_id ?? '',
                customerName: inv.customerName ?? '',
                amount: inv.amount ?? '',
                description: inv.description ?? '',
                dueDate: dueDateStr,
              });
              setModalType('editInvoice');
            }}
          >
            <Edit3 size={14} color={BLUE} />
            <Text style={[styles.actionBtnText, { color: BLUE }]}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => confirmDelete('invoice', inv.id, inv.customerName ?? 'this invoice')}
          >
            <Trash2 size={14} color={RED} />
            <Text style={[styles.actionBtnText, { color: RED }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderPaymentCard = (pay: { id: string; invoiceId: string; customerName: string; amount: string; method: string; status: string; notes?: string | null; createdAt: string }) => {
    const status = pay.status ?? 'completed';
    const config = paymentStatusConfig[status] ?? { color: SUCCESS, bg: SUCCESS_DIM };
    const createdDate = (pay.createdAt ?? '').split('T')[0] ?? '';
    const amountNum = parseFloat(pay.amount ?? '0') || 0;
    return (
      <View key={pay.id} style={styles.card}>
        <View style={styles.cardHeader}>
          <TouchableOpacity
            style={[styles.statusPill, { backgroundColor: config.bg }]}
            onPress={() => openStatusPicker('payment', pay.id, status)}
          >
            <CheckCircle size={12} color={config.color} />
            <Text style={[styles.statusPillText, { color: config.color }]}>{status}</Text>
            <ChevronDown size={10} color={config.color} />
          </TouchableOpacity>
          <Text style={styles.cardAmount}>£{amountNum.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</Text>
        </View>
        <Text style={styles.cardCustomer}>{pay.customerName ?? ''}</Text>
        {pay.notes ? <Text style={styles.cardDescription}>{pay.notes}</Text> : null}
        <View style={styles.cardMeta}>
          <Text style={styles.cardMetaText}>{pay.method ?? '-'}</Text>
          <Text style={styles.cardMetaText}>{createdDate}</Text>
        </View>
        <View style={styles.cardActions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => confirmDelete('payment', pay.id, pay.customerName ?? 'this payment')}
          >
            <Trash2 size={14} color={RED} />
            <Text style={[styles.actionBtnText, { color: RED }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const getAddLabel = () => {
    if (activeTab === 'quotes') return 'New Quote';
    if (activeTab === 'invoices') return 'New Invoice';
    return 'Record Payment';
  };

  const handleAdd = () => {
    setFormData(emptyForm);
    setEditId('');
    if (activeTab === 'quotes') setModalType('createQuote');
    else if (activeTab === 'invoices') setModalType('createInvoice');
    else setModalType('createPayment');
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <PoundSterling size={22} color={TEAL} />
            <Text style={styles.headerTitle}>Finance</Text>
          </View>
          <TouchableOpacity style={styles.addBtnHeader} onPress={handleAdd}>
            <Plus size={16} color={TEXT} />
            <Text style={styles.addBtnHeaderText}>{getAddLabel()}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <View style={styles.tabBar}>
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, isActive && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <TabIcon size={16} color={isActive ? RED : TEXT_DIM} />
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={TEAL} />
          <Text style={styles.loadingText}>Loading finance data...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={TEAL} />}
        >
          {activeTab === 'quotes' && (
            <>
              {(quotesQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyState}>
                  <FileText size={40} color={TEXT_DIM} />
                  <Text style={styles.emptyText}>No quotes yet</Text>
                  <Text style={styles.emptySubtext}>Create your first quote above</Text>
                </View>
              ) : (
                (quotesQuery.data ?? []).map(renderQuoteCard)
              )}
            </>
          )}

          {activeTab === 'invoices' && (
            <>
              {(invoicesQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyState}>
                  <Receipt size={40} color={TEXT_DIM} />
                  <Text style={styles.emptyText}>No invoices yet</Text>
                  <Text style={styles.emptySubtext}>Create your first invoice above</Text>
                </View>
              ) : (
                (invoicesQuery.data ?? []).map(renderInvoiceCard)
              )}
            </>
          )}

          {activeTab === 'payments' && (
            <>
              {(paymentsQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyState}>
                  <CreditCard size={40} color={TEXT_DIM} />
                  <Text style={styles.emptyText}>No payments yet</Text>
                  <Text style={styles.emptySubtext}>Record your first payment above</Text>
                </View>
              ) : (
                (paymentsQuery.data ?? []).map(renderPaymentCard)
              )}
            </>
          )}
        </ScrollView>
      )}

      {renderFormModal()}
      {renderStatusPickerModal()}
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
  addBtnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: RED,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnHeaderText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: TEXT,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: SURFACE,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_2,
    paddingHorizontal: 16,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: RED,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: TEXT_DIM,
  },
  tabTextActive: {
    color: TEXT,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: TEXT_DIM,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 60,
    gap: 8,
  },
  emptyText: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: TEXT,
    marginTop: 8,
  },
  emptySubtext: {
    fontSize: 13,
    color: TEXT_DIM,
  },
  card: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700' as const,
    textTransform: 'capitalize' as const,
  },
  cardAmount: {
    fontSize: 18,
    fontWeight: '800' as const,
    color: TEXT,
  },
  cardCustomer: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: TEXT,
    marginBottom: 4,
  },
  cardDescription: {
    fontSize: 13,
    color: TEXT_DIM,
    marginBottom: 6,
  },
  cardMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cardMetaText: {
    fontSize: 12,
    color: TEXT_DIM,
  },
  dueDateText: {
    fontSize: 12,
    color: AMBER,
    marginTop: 4,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: SURFACE_2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: SURFACE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: TEXT,
  },
  modalScroll: {
    maxHeight: 400,
  },
  fieldGroup: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: TEXT_DIM,
    marginBottom: 6,
  },
  input: {
    backgroundColor: SURFACE_2,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: TEXT,
    borderWidth: 1,
    borderColor: SURFACE_3,
  },
  inputMultiline: {
    minHeight: 70,
    textAlignVertical: 'top' as const,
  },
  submitBtn: {
    backgroundColor: RED,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: TEXT,
  },
  statusPickerContent: {
    backgroundColor: SURFACE,
    borderRadius: 20,
    padding: 20,
    marginHorizontal: 30,
    marginTop: 'auto' as const,
    marginBottom: 'auto' as const,
  },
  statusPickerTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: TEXT,
    marginBottom: 16,
    textAlign: 'center' as const,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 4,
  },
  statusOptionActive: {
    backgroundColor: SURFACE_2,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusOptionText: {
    fontSize: 15,
    fontWeight: '600' as const,
    flex: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
    paddingVertical: 4,
  },
  toggleBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: SURFACE_3,
    backgroundColor: SURFACE_2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toggleBoxActive: {
    backgroundColor: TEAL,
    borderColor: TEAL,
  },
  toggleLabel: {
    fontSize: 14,
    color: TEXT,
    fontWeight: '500' as const,
    flex: 1,
  },
  pickerBtn: {
    backgroundColor: SURFACE_2,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: SURFACE_3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
  },
  pickerBtnError: {
    borderColor: RED,
  },
  pickerText: {
    fontSize: 15,
    color: TEXT_DIM,
    flex: 1,
  },
  pickerTextSelected: {
    color: TEXT,
    fontWeight: '600' as const,
  },
  pickerSub: {
    fontSize: 11,
    color: TEXT_DIM,
    marginTop: 2,
  },
  pickerOptions: {
    backgroundColor: SURFACE_2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SURFACE_3,
    marginTop: 6,
    overflow: 'hidden' as const,
  },
  customerSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: SURFACE_3,
  },
  customerSearchInput: {
    flex: 1,
    fontSize: 14,
    color: TEXT,
    paddingVertical: 4,
  },
  pickerScroll: {
    maxHeight: 220,
  },
  pickerLoading: {
    paddingVertical: 20,
    alignItems: 'center',
    gap: 8,
  },
  pickerLoadingText: {
    fontSize: 13,
    color: TEXT_DIM,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  pickerOptionActive: {
    backgroundColor: SURFACE_3,
  },
  pickerOptionAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1ABC9C33',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerOptionAvatarText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: TEAL,
  },
  pickerOptionText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: TEXT,
  },
  pickerOptionTextActive: {
    color: TEAL,
  },
  pickerOptionSub: {
    fontSize: 12,
    color: TEXT_DIM,
    marginTop: 1,
  },
});
