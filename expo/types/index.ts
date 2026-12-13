export type UserRole = 'customer' | 'worker' | 'admin';

export type JobStatus = 'pending' | 'confirmed' | 'in_progress' | 'waiting_parts' | 'completed' | 'cancelled' | 'rejected' | 'paused';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatar?: string;
}

export interface Review {
  id: string;
  jobId: string;
  customerId: string;
  customerName?: string;
  workerId: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
}

export interface QuoteRequest {
  id: string;
  customerId: string;
  customerName: string;
  service: string;
  description: string;
  address?: string;
  preferredDate?: string;
  status: string;
  createdAt: string;
}

export interface Service {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: string;
}

export interface Booking {
  id: string;
  customerId: string;
  customerName: string;
  service: string;
  description: string;
  status: JobStatus;
  date: string;
  time: string;
  address: string;
  workerId?: string;
  workerName?: string;
  priority: 'normal' | 'urgent' | 'emergency';
}

export interface PropertyDetails {
  type: 'residential' | 'commercial' | 'retail' | 'office' | 'warehouse';
  name?: string;
  floors?: number;
  accessCode?: string;
  parkingInfo?: string;
}

export interface CustomerContact {
  name: string;
  phone: string;
  email?: string;
  altPhone?: string;
  preferredContact?: 'phone' | 'email' | 'text';
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  event: string;
  actor: string;
  note?: string;
}

export interface EvidenceItem {
  id: string;
  type: 'before_photo' | 'after_photo' | 'video' | 'receipt';
  uri: string;
  caption?: string;
  timestamp: string;
}

export interface Job extends Booking {
  customerPhone: string;
  estimatedDuration: string;
  notes?: string;
  propertyDetails?: PropertyDetails;
  customerContact?: CustomerContact;
  accessNotes?: string;
  images?: string[];
  workInstructions?: string[];
  timeline?: TimelineEvent[];
  evidence?: EvidenceItem[];
  completionNotes?: string;
  latitude?: number;
  longitude?: number;
  jobImages?: string[];
  adminCompleted?: boolean;
}

export type DisputeStatus = 'open' | 'under_review' | 'resolved';

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorName?: string;
  targetType: 'user' | 'job' | 'quote' | 'invoice' | 'payment' | 'dispute';
  targetId: string;
  actionType: string;
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  createdAt: string;
}

export interface Dispute {
  id: string;
  jobId: string;
  openedByUserId: string;
  openedByName?: string;
  status: DisputeStatus;
  adminNotes?: string;
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface AdminStats {
  totalUsers: number;
  totalCustomers: number;
  totalWorkers: number;
  activeJobs: number;
  completedJobs: number;
  openDisputes: number;
}
