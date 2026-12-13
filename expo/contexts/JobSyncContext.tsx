import { useState, useCallback, useRef, useEffect } from 'react';
import createContextHook from '@nkzw/create-context-hook';
import { JobStatus, EvidenceItem, Job } from '@/types';
import { CustomerBookingTracking } from '@/mocks/bookings';
import { logger } from '@/utils/logger';

export interface JobUpdate {
  jobId: string;
  status?: JobStatus;
  evidence?: EvidenceItem[];
  completionNotes?: string;
  workerLocation?: { lat: number; lng: number };
  lastUpdatedAt: number;
  timeline?: { id: string; timestamp: string; event: string; actor: string; note?: string; status: 'completed' | 'current' | 'upcoming' }[];
  progressPercent?: number;
  eta?: string;
  lastUpdateLabel?: string;
}

export interface NewJobData {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  service: string;
  description: string;
  address: string;
  date: string;
  time: string;
  priority: 'normal' | 'urgent' | 'emergency';
  workerName: string;
  workerId: string;
  estimatedDuration: string;
  quotedPrice: string;
  propertyType: 'residential' | 'commercial' | 'retail' | 'office' | 'warehouse';
  propertyName?: string;
  accessNotes?: string;
  workInstructions?: string[];
  notes?: string;
}

type JobUpdateListener = (jobId: string, update: JobUpdate) => void;

export const [JobSyncProvider, useJobSync] = createContextHook(() => {
  const [jobUpdates, setJobUpdates] = useState<Record<string, JobUpdate>>({});
  const [createdJobs, setCreatedJobs] = useState<Job[]>([]);
  const [createdBookings, setCreatedBookings] = useState<CustomerBookingTracking[]>([]);
  const listenersRef = useRef<Map<string, Set<JobUpdateListener>>>(new Map());
  const [updateTick, setUpdateTick] = useState<number>(0);

  const publishUpdate = useCallback((jobId: string, partial: Partial<Omit<JobUpdate, 'jobId' | 'lastUpdatedAt'>>) => {
    logger.debug('[JobSync] Publishing update for job:', { jobId });
    setJobUpdates((prev) => {
      const existing = prev[jobId];
      const updated: JobUpdate = {
        ...existing,
        jobId,
        lastUpdatedAt: Date.now(),
        ...partial,
        evidence: partial.evidence ?? existing?.evidence,
        timeline: partial.timeline ?? existing?.timeline,
      };
      return { ...prev, [jobId]: updated };
    });
    setUpdateTick((t) => t + 1);
  }, []);

  const getJobUpdate = useCallback((jobId: string): JobUpdate | undefined => {
    return jobUpdates[jobId];
  }, [jobUpdates]);

  const createJob = useCallback((data: NewJobData) => {
    const id = 'job_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const customerId = 'cust_' + Date.now().toString(36);
    logger.debug('[JobSync] Creating new job:', { id });

    const newJob: Job = {
      id,
      customerId,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      service: data.service,
      description: data.description,
      status: 'pending',
      date: data.date,
      time: data.time,
      address: data.address,
      workerId: data.workerId,
      workerName: data.workerName,
      priority: data.priority,
      estimatedDuration: data.estimatedDuration,
      notes: data.notes,
      propertyDetails: {
        type: data.propertyType,
        name: data.propertyName,
      },
      customerContact: {
        name: data.customerName,
        phone: data.customerPhone,
        email: data.customerEmail,
      },
      accessNotes: data.accessNotes,
      workInstructions: data.workInstructions,
      timeline: [
        { id: 't1', timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '), event: 'Job created by admin', actor: 'Admin' },
        { id: 't2', timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '), event: `Assigned to ${data.workerName}`, actor: 'Admin' },
      ],
      evidence: [],
    };

    const newBooking: CustomerBookingTracking = {
      id,
      customerId,
      customerName: data.customerName,
      service: data.service,
      description: data.description,
      status: 'pending',
      date: data.date,
      time: data.time,
      address: data.address,
      workerId: data.workerId,
      workerName: data.workerName,
      priority: data.priority,
      estimatedDuration: data.estimatedDuration,
      quotedPrice: data.quotedPrice,
      paymentStatus: 'unpaid',
      progressPercent: 5,
      lastUpdate: 'Just now',
      eta: `Scheduled for ${data.date}`,
      timeline: [
        { id: 't1', timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '), event: 'Job created by admin', actor: 'KNC Admin', status: 'completed' },
        { id: 't2', timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '), event: `Worker assigned: ${data.workerName}`, actor: 'KNC Dispatch', status: 'completed' },
        { id: 't3', timestamp: '', event: 'Worker en route', actor: '', status: 'upcoming' },
        { id: 't4', timestamp: '', event: 'Work started', actor: '', status: 'upcoming' },
        { id: 't5', timestamp: '', event: 'Work completed', actor: '', status: 'upcoming' },
      ],
      evidence: [],
    };

    setCreatedJobs((prev) => [newJob, ...prev]);
    setCreatedBookings((prev) => [newBooking, ...prev]);
    setUpdateTick((t) => t + 1);
    return id;
  }, []);

  const subscribe = useCallback((jobId: string, listener: JobUpdateListener) => {
    if (!listenersRef.current.has(jobId)) {
      listenersRef.current.set(jobId, new Set());
    }
    listenersRef.current.get(jobId)!.add(listener);
    return () => {
      listenersRef.current.get(jobId)?.delete(listener);
    };
  }, []);

  useEffect(() => {
    Object.entries(jobUpdates).forEach(([jobId, update]) => {
      const listeners = listenersRef.current.get(jobId);
      if (listeners) {
        listeners.forEach((fn) => fn(jobId, update));
      }
    });
  }, [updateTick, jobUpdates]);

  return {
    jobUpdates,
    publishUpdate,
    getJobUpdate,
    subscribe,
    updateTick,
    createJob,
    createdJobs,
    createdBookings,
  };
});

export function useJobLiveData(jobId: string) {
  const { getJobUpdate, updateTick } = useJobSync();
  const update = getJobUpdate(jobId);
  return update;
}
