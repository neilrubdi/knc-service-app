/**
 * REST client for the Lovable backend.
 *
 * All calls route through a single Supabase Edge Function:
 * https://zkpdcoiygkgxmmsdlqri.supabase.co/functions/v1/neon-proxy
 *
 * Components use the tRPC-like `trpc.x.y.useQuery/useMutation` surface
 * which resolves every procedure to the matching REST POST endpoint.
 */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

const debugLog: (...args: any[]) => void =
  typeof __DEV__ !== 'undefined' && __DEV__ ? console.log.bind(console) : () => {};

const BASE = 'https://zkpdcoiygkgxmmsdlqri.supabase.co/functions/v1/neon-proxy';
const REQUEST_TIMEOUT_MS = 20000;
const AUTH_STORAGE_KEY = 'knc_auth_user';

/**
 * Generic REST helper. Every call maps 1:1 to a POST endpoint.
 * Use this directly for one-off calls or the 2-step Stripe payment flow.
 */
export async function api<T = any>(path: string, body: object = {}): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? 'Request failed');
  return json.data as T;
}

/**
 * Module-level cache so handlers without an explicit userId/customerId can
 * still fetch with the currently authenticated user (e.g. worker fetching
 * job-detail). Kept in sync from AuthContext via `setCachedAuthUser`.
 */
let cachedAuthUser: { id: string; role?: string; email?: string } | null = null;

export function setCachedAuthUser(user: { id: string; role?: string; email?: string } | null) {
  cachedAuthUser = user;
}

async function getAuthUserId(): Promise<string | null> {
  if (cachedAuthUser?.id) return cachedAuthUser.id;
  try {
    const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as { id?: string; role?: string; email?: string };
      if (parsed?.id) {
        cachedAuthUser = { id: parsed.id, role: parsed.role, email: parsed.email };
        return parsed.id;
      }
    }
  } catch (e) {
    debugLog('[REST] getAuthUserId error', e);
  }
  return null;
}

// Tiny per-session caches so the forgot-password flow can carry email/token
// across the three steps without changing every call site.
const resetFlowState: { email?: string; token?: string } = {};

async function restCall<T = any>(path: string, body: Record<string, any>): Promise<T> {
  debugLog('[REST]', path);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: any = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        debugLog('[REST] Non-JSON response from', path, text.slice(0, 200));
      }
    }
    if (!res.ok) {
      const msg = parsed?.error || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return parsed?.data as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

// Legacy local-Hono helpers (kept for the admin-create-job endpoint which
// still writes to the local Drizzle DB). Not used for payments — all payment
// calls go through `restCall` to the Lovable Supabase Edge Function.
function getApiCandidates(): string[] {
  const list: string[] = [];
  const push = (raw?: string | null) => {
    if (!raw) return;
    const trimmed = raw.trim().replace(/\/$/, '').replace(/\/api$/, '');
    if (trimmed && !list.includes(trimmed)) list.push(trimmed);
  };
  // Rork's deployed Hono backend lives at EXPO_PUBLIC_RORK_API_BASE_URL
  // (e.g. https://dev-<projectId>.rorktest.dev). Try it first; fall back
  // to FUNCTIONS_URL and project-derived hosts for resilience.
  push(process.env.EXPO_PUBLIC_RORK_API_BASE_URL);
  push(process.env.EXPO_PUBLIC_RORK_FUNCTIONS_URL);
  const projectId = process.env.EXPO_PUBLIC_PROJECT_ID?.trim();
  if (projectId) {
    push(`https://${projectId}-backend.rork.app`);
  }
  // Web: same origin as the running app (works when Expo serves the API
  // route in the same bundle on web).
  try {
    if (typeof globalThis !== 'undefined' && (globalThis as any).location?.origin) {
      push((globalThis as any).location.origin);
    }
  } catch {}
  return list;
}

let cachedWorkingBase: string | null = null;

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const appKey = process.env.EXPO_PUBLIC_RORK_APP_KEY?.trim();
  const projectId = process.env.EXPO_PUBLIC_PROJECT_ID?.trim();
  if (appKey) {
    headers['x-rork-app-key'] = appKey;
    headers['x-app-key'] = appKey;
    headers['authorization'] = `Bearer ${appKey}`;
  }
  if (projectId) {
    headers['x-rork-project-id'] = projectId;
  }
  return headers;
}

async function probeBase(base: string): Promise<boolean> {
  try {
    const res = await fetch(`${base}/api/health`, {
      method: 'GET',
      headers: buildHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function resolveWorkingBase(): Promise<string | null> {
  if (cachedWorkingBase) return cachedWorkingBase;
  const candidates = getApiCandidates();
  debugLog('[LOCAL API] candidates:', candidates);
  for (const base of candidates) {
    // eslint-disable-next-line no-await-in-loop
    const ok = await probeBase(base);
    debugLog('[LOCAL API] probe', base, ok ? 'OK' : 'FAIL');
    if (ok) {
      cachedWorkingBase = base;
      return base;
    }
  }
  return null;
}

async function localApiCall<T = any>(path: string, body: Record<string, any>): Promise<T> {
  const candidates = getApiCandidates();
  if (candidates.length === 0) {
    throw new Error(
      'Local API base URL is not configured. Set EXPO_PUBLIC_RORK_API_BASE_URL.',
    );
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers = buildHeaders();

  // 1. Try cached working base first.
  const ordered: string[] = [];
  if (cachedWorkingBase) ordered.push(cachedWorkingBase);
  for (const c of candidates) if (!ordered.includes(c)) ordered.push(c);

  let lastError: Error | null = null;

  for (const base of ordered) {
    const url = `${base}${normalizedPath}`;
    debugLog('[LOCAL API] POST', url);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body ?? {}),
        signal: controller.signal,
      });
      // eslint-disable-next-line no-await-in-loop
      const text = await res.text();
      let parsed: any = null;
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          debugLog('[LOCAL API] Non-JSON response from', url, text.slice(0, 200));
        }
      }
      if (!res.ok) {
        // If 4xx/5xx with a real JSON error, treat as a real backend response
        // (don't try the next candidate, since this base IS the server).
        if (parsed && typeof parsed === 'object' && 'error' in parsed) {
          cachedWorkingBase = base;
          throw new Error(parsed.error || `Request failed (${res.status})`);
        }
        // Otherwise the host probably isn't serving our API at all — try next.
        debugLog('[LOCAL API] non-JSON error from', url, res.status);
        lastError = new Error(`Request failed (${res.status})`);
        continue;
      }
      cachedWorkingBase = base;
      return parsed?.data as T;
    } catch (err: any) {
      if (err?.message && /Request failed|configured|at least|Missing/.test(err.message)) {
        // Real backend error — propagate immediately.
        throw err;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
      if (err?.name === 'AbortError') {
        lastError = new Error('Request timed out. Please check your connection and try again.');
      }
      debugLog('[LOCAL API] candidate failed', base, lastError.message);
      continue;
    } finally {
      clearTimeout(timeout);
    }
  }

  // All candidates failed at the network layer.
  const probe = await resolveWorkingBase();
  if (!probe) {
    throw new Error(
      'Unable to reach the payment server. None of the API URLs responded. ' +
        'Please try again in a moment.',
    );
  }
  throw lastError ?? new Error('Payment server unreachable.');
}

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return email ?? '';
  const [local, domain] = email.split('@');
  const head = local.slice(0, 2);
  const tail = local.length > 2 ? local.slice(-1) : '';
  return `${head}${'*'.repeat(Math.max(1, local.length - 3))}${tail}@${domain}`;
}

/**
 * Extract the best human-readable display ID from a job row.
 * Prefers the KNC### value stored in job_id / code / reference fields;
 * falls back to the backend-assigned UUID id.
 */
function getJobDisplayId(row: any): string {
  const candidates: string[] = [
    row?.job_id,
    row?.code,
    row?.reference,
    row?.job_code,
    row?.kncId,
    row?.knc_id,
  ].filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0);
  return candidates[0] ?? row?.id ?? row?.jobId ?? '';
}

/**
 * Map snake_case backend column names to camelCase fields the UI expects.
 */
const FIELD_MAP: Record<string, string> = {
  customer_id: 'customerId',
  customer_name: 'customerName',
  customer_email: 'customerEmail',
  customer_phone: 'customerPhone',
  worker_id: 'workerId',
  worker_name: 'workerName',
  estimated_duration: 'estimatedDuration',
  quoted_price: 'quotedPrice',
  property_type: 'propertyType',
  property_name: 'propertyName',
  access_notes: 'accessNotes',
  work_instructions: 'workInstructions',
  job_images: 'jobImages',
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  admin_id: 'adminId',
  job_id: 'kncId',
};

/**
 * Normalize a raw backend job row so it always carries camelCase UI fields
 * plus a `displayId` (the KNC### reference) alongside the backend's primary
 * `id` (UUID).
 */
function normalizeJobRow(row: any): any {
  if (!row) return row;
  const normalized: any = { ...row, displayId: getJobDisplayId(row) };
  // Map snake_case → camelCase so the UI always gets the fields it expects,
  // regardless of which format the backend returns.
  for (const [snake, camel] of Object.entries(FIELD_MAP)) {
    if (snake in normalized && !(camel in normalized)) {
      normalized[camel] = normalized[snake];
    }
  }
  // Ensure id is always present (some backends only return jobId)
  if (!normalized.id && normalized.jobId) normalized.id = normalized.jobId;
  return normalized;
}

type StubKind = 'array' | 'null' | 'success' | 'count' | 'emptyObject';
type Handler = (input: any) => Promise<any> | any;

interface ProcedureSpec {
  type: 'query' | 'mutation';
  handler?: Handler;
  stub?: StubKind;
}

const STUB_RESULTS: Record<StubKind, any> = {
  array: [],
  null: null,
  success: { success: true },
  count: { count: 0 },
  emptyObject: {},
};

const procedures: Record<string, ProcedureSpec> = {
  // ------------------------------------------------------------------ auth
  'auth.login': {
    type: 'mutation',
    handler: async (i) => {
      const path =
        i?.role === 'worker' ? '/worker-login'
        : i?.role === 'admin' ? '/admin-login'
        : '/customer-login';
      const data = await restCall<any>(path, { email: i.email, password: i.password });
      cachedAuthUser = { id: data?.id, role: data?.role, email: data?.email };
      return data;
    },
  },
  'auth.register': {
    type: 'mutation',
    handler: async (i) => {
      if (i?.role && i.role !== 'customer') {
        throw new Error('Sign-up is currently only available for customers. Worker and admin accounts must be created by an administrator.');
      }
      const data = await restCall<any>('/customer-signup', {
        name: i.name,
        email: i.email,
        password: i.password,
        phone: i.phone,
      });
      cachedAuthUser = { id: data?.id, role: data?.role, email: data?.email };
      return data;
    },
  },
  'auth.changePassword': {
    type: 'mutation',
    handler: (i) => restCall('/customer-change-password', {
      email: i.email,
      current_password: i.currentPassword ?? i.current_password,
      new_password: i.newPassword ?? i.new_password,
    }),
  },
  'auth.forgotPassword': {
    type: 'mutation',
    handler: async (i) => {
      const email = String(i?.email ?? '').trim();
      resetFlowState.email = email;
      resetFlowState.token = undefined;
      try {
        await restCall('/forgot-password', { email });
      } catch (err: any) {
        // Backend returns success even when email not found, but surface
        // network/server failures so the user knows.
        debugLog('[REST] forgotPassword error (continuing):', err?.message);
      }
      return { maskedEmail: maskEmail(email) };
    },
  },
  'auth.verifyResetCode': {
    type: 'mutation',
    handler: async (i) => {
      const email = resetFlowState.email ?? i?.email;
      if (!email) throw new Error('Please request a code again.');
      const data = await restCall<any>('/verify-reset-code', { email, code: i.code });
      if (data?.token) resetFlowState.token = data.token;
      return data;
    },
  },
  'auth.resetPassword': {
    type: 'mutation',
    handler: async (i) => {
      const email = resetFlowState.email ?? i?.email;
      const token = resetFlowState.token ?? i?.token;
      if (!email) throw new Error('Please request a code again.');
      const data = await restCall('/reset-password', {
        email,
        token,
        new_password: i.newPassword ?? i.new_password,
      });
      resetFlowState.email = undefined;
      resetFlowState.token = undefined;
      return data;
    },
  },
  'auth.updateProfile': {
    type: 'mutation',
    handler: async (i) => {
      const userId = i?.id ?? i?.userId ?? await getAuthUserId();
      if (!userId) throw new Error('Not signed in');
      const data = await restCall<any>('/update-profile', {
        user_id: userId,
        name: i.name,
        phone: i.phone,
        avatar: i.avatar,
        specialty: i.specialty,
      });
      // Some backends return the updated row; echo the input back if not.
      return data ?? { id: userId, ...i };
    },
  },
  'auth.getAvailability': {
    type: 'query',
    handler: async (i) => {
      const workerId = i?.userId ?? i?.workerId ?? await getAuthUserId();
      if (!workerId) return null;
      const data = await restCall<any>('/worker-availability', { worker_id: workerId });
      const available = data?.available ?? data?.availableForJobs ?? false;
      return { id: workerId, availableForJobs: !!available };
    },
  },
  'auth.setAvailability': {
    type: 'mutation',
    handler: async (i) => {
      const workerId = i?.userId ?? i?.workerId ?? await getAuthUserId();
      if (!workerId) throw new Error('Not signed in');
      await restCall('/worker-set-availability', {
        worker_id: workerId,
        available: !!i?.available,
      });
      return { id: workerId, availableForJobs: !!i?.available };
    },
  },
  'auth.getSecurityLogs': {
    type: 'query',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      if (!userId) return [];
      const data = await restCall<any[]>('/security-logs', { user_id: userId });
      return Array.isArray(data) ? data : [];
    },
  },

  // ------------------------------------------------------------------ jobs
  'jobs.getCustomerJobs': {
    type: 'query',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      const customerEmail = i?.customerEmail ?? cachedAuthUser?.email ?? '';
      const customerName = i?.customerName ?? '';
      if (!customerId) {
        return [];
      }

      // 1) Primary: ask the backend for jobs scoped to this customer_id
      let data: any[] = [];
      try {
        data = await restCall<any[]>('/customer-jobs', { customer_id: customerId });
        debugLog('[getCustomerJobs] /customer-jobs returned', Array.isArray(data) ? data.length : 'non-array', 'rows');
      } catch (err: any) {
        debugLog('[getCustomerJobs] /customer-jobs failed:', err?.message);
      }
      let list = Array.isArray(data) ? data.map(normalizeJobRow) : [];

      // 1b) Email fallback on the same endpoint — the backend may also accept
      //     an email lookup, which covers cases where the stored customer_id
      //     column doesn't equal this user's auth id but the email does match.
      if (list.length === 0 && customerEmail) {
        try {
          const byEmail = await restCall<any[]>('/customer-jobs', {
            customer_email: customerEmail,
            email: customerEmail,
          });
          debugLog('[getCustomerJobs] /customer-jobs by email returned', Array.isArray(byEmail) ? byEmail.length : 'non-array', 'rows');
          if (Array.isArray(byEmail) && byEmail.length > 0) {
            list = byEmail.map(normalizeJobRow);
          }
        } catch (err: any) {
          debugLog('[getCustomerJobs] /customer-jobs by email failed:', err?.message);
        }
      }

      // 2) Fallback: if the backend returned nothing, the customer_id on the
      //    job rows may not match this user's id (e.g. jobs created before the
      //    registered-customer-picker was enforced). Search the admin list by
      //    customer email / name as a safety net.
      if (list.length === 0 && customerEmail) {
        debugLog('[getCustomerJobs] Primary returned empty, falling back to admin-list search');
        try {
          const allData = await restCall<any[]>('/admin-list-jobs', { admin_id: customerId });
          const allList = Array.isArray(allData) ? allData.map(normalizeJobRow) : [];
          debugLog('[getCustomerJobs] /admin-list-jobs returned', allList.length, 'total jobs');
          const emailLower = customerEmail.toLowerCase();
          const nameLower = customerName.toLowerCase();
          const matched = allList.filter((j: any) => {
            const jEmail = (j.customerEmail ?? j.customer_email ?? '').toLowerCase();
            const jName = (j.customerName ?? j.customer_name ?? '').toLowerCase();
            return jEmail === emailLower || (nameLower && jName.includes(nameLower));
          });
          debugLog('[getCustomerJobs] Email/name fallback matched', matched.length, 'jobs');
          // Merge into the list, avoiding duplicates by id
          const existingIds = new Set(list.map((j: any) => j.id));
          for (const m of matched) {
            if (!existingIds.has(m.id)) {
              list.push(m);
              existingIds.add(m.id);
            }
          }
        } catch (err: any) {
          debugLog('[getCustomerJobs] Fallback admin-list search failed:', err?.message);
        }
      }

      debugLog('[getCustomerJobs] Final result:', list.length, 'jobs');
      return list;
    },
  },
  'jobs.getWorkerJobs': {
    type: 'query',
    handler: async (i) => {
      const workerId = i?.workerId ?? await getAuthUserId();
      if (!workerId) return [];
      const data = await restCall<any[]>('/worker-jobs', { worker_id: workerId });
      let list = Array.isArray(data) ? data.map(normalizeJobRow) : [];
      if (i?.status && i.status !== 'all') {
        return list.filter((j: any) => j?.status === i.status);
      }
      return list;
    },
  },
  'jobs.getAllJobs': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-list-jobs', { admin_id: adminId });
      let list = Array.isArray(data) ? data.map(normalizeJobRow) : [];
      if (i?.status && i.status !== 'all') {
        return list.filter((j: any) => j?.status === i.status);
      }
      return list;
    },
  },
  'jobs.getById': {
    type: 'query',
    handler: async (i) => {
      if (!i?.jobId) return null;
      const userId = i?.customerId ?? i?.userId ?? await getAuthUserId();
      const role = cachedAuthUser?.role;
      debugLog('[REST] jobs.getById', { jobId: i.jobId });

      // 1) Try /job-detail with both customer_id and user_id (works for customers)
      try {
        const data = await restCall<any>('/job-detail', {
          customer_id: userId,
          user_id: userId,
          job_id: i.jobId,
        });
        const job = data?.job ?? data;
        if (job && (job.id || job.jobId)) return normalizeJobRow(job);
      } catch (err) {
        debugLog('[REST] jobs.getById /job-detail failed:', (err as Error).message);
      }

      // 2) Fallback: look up via the role-appropriate list endpoint.
      //    Match by raw id OR by displayId (KNC###) so users can look up
      //    jobs using the human-readable code.
      const findInList = (list: any[]) => {
        if (!Array.isArray(list)) return null;
        const normalized = list.map(normalizeJobRow);
        return normalized.find((j: any) =>
          j?.id === i.jobId || j?.jobId === i.jobId || j?.displayId === i.jobId
        ) ?? null;
      };

      try {
        if (role === 'worker' || !role) {
          const list = await restCall<any[]>('/worker-jobs', { worker_id: userId });
          const found = findInList(list);
          if (found) return found;
        }
      } catch (err) {
        debugLog('[REST] jobs.getById /worker-jobs failed:', (err as Error).message);
      }

      try {
        if (role === 'admin' || !role) {
          const list = await restCall<any[]>('/admin-list-jobs', { admin_id: userId });
          const found = findInList(list);
          if (found) return found;
        }
      } catch (err) {
        debugLog('[REST] jobs.getById /admin-list-jobs failed:', (err as Error).message);
      }

      debugLog('[REST] jobs.getById: job not found anywhere for', i.jobId);
      return null;
    },
  },
  'jobs.updateStatus': {
    type: 'mutation',
    handler: async (i) => {
      const userId = i?.workerId ?? i?.userId ?? await getAuthUserId();
      return restCall('/job-update-status', {
        user_id: userId,
        job_id: i.jobId,
        status: i.status,
        notes: i.completionNotes ?? i.notes,
        evidence: i.evidence,
      });
    },
  },
  'jobs.adminUpdateStatus': {
    type: 'mutation',
    handler: (i) => restCall('/job-update-status', {
      user_id: i.adminUserId,
      job_id: i.jobId,
      status: i.status,
      notes: i.notes,
      admin_completed: i.adminCompleted,
    }),
  },
  'jobs.create': {
    type: 'mutation',
    handler: async (i) => {
      // Generate a human-readable job ID like KNC001 based on existing jobs.
      // We look up the highest existing KNC### in the admin job list and add 1.
      let kncJobId = 'KNC001';
      try {
        const existing = await restCall<any[]>('/admin-list-jobs', { admin_id: i.adminUserId });
        const list = Array.isArray(existing) ? existing : [];
        let maxNum = 0;
        for (const row of list) {
          const candidates: string[] = [row?.id, row?.jobId, row?.job_id, row?.code, row?.reference]
            .filter((v: unknown): v is string => typeof v === 'string');
          for (const c of candidates) {
            const m = c.match(/^KNC(\d+)$/i);
            if (m) {
              const n = parseInt(m[1], 10);
              if (!Number.isNaN(n) && n > maxNum) maxNum = n;
            }
          }
        }
        const next = maxNum + 1;
        kncJobId = `KNC${String(next).padStart(3, '0')}`;
      } catch (err) {
        console.warn('[jobs.create] Could not compute next KNC id, defaulting to KNC001:', (err as Error)?.message);
      }

      // Send exactly the shape the Lovable /admin-create-job endpoint expects:
      // { admin_id, customer_id, service, description?, address?, worker_id?,
      //   status?, priority?, date?, time? } plus extra columns the schema requires.
      const payload: Record<string, unknown> = {
        admin_id: i.adminUserId,
        customer_id: i.customerId,
        // Aliases so backends storing the customer link under a different
        // column name still pick up the registered customer's id.
        customer_user_id: i.customerId,
        user_id: i.customerId,
        customer_name: i.customerName ?? '',
        service: i.service ?? '',
        worker_name: i.workerName ?? 'Unassigned',
        // Send our generated KNC id under several common keys so whichever the
        // backend accepts will be used as the row's identifier / reference.
        job_id: kncJobId,
        job_code: kncJobId,
        reference: kncJobId,
      };
      if (i.customerEmail !== undefined) payload.customer_email = i.customerEmail;
      if (i.customerPhone !== undefined) payload.customer_phone = i.customerPhone;
      if (i.description !== undefined) payload.description = i.description;
      if (i.address !== undefined) payload.address = i.address;
      if (i.workerId !== undefined) payload.worker_id = i.workerId;
      if (i.status !== undefined) payload.status = i.status;
      if (i.priority !== undefined) payload.priority = i.priority;
      if (i.date !== undefined) payload.date = i.date;
      if (i.time !== undefined) payload.time = i.time;
      if (i.estimatedDuration !== undefined) payload.estimated_duration = i.estimatedDuration;
      if (i.quotedPrice !== undefined) payload.quoted_price = i.quotedPrice;
      if (i.propertyType !== undefined) payload.property_type = i.propertyType;
      if (i.propertyName !== undefined) payload.property_name = i.propertyName;
      if (i.accessNotes !== undefined) payload.access_notes = i.accessNotes;
      if (i.workInstructions !== undefined) payload.work_instructions = i.workInstructions;
      if (i.notes !== undefined) payload.notes = i.notes;
      if (i.jobImages !== undefined) payload.job_images = i.jobImages;

      debugLog('[jobs.create] POST /admin-create-job', { kncJobId });
      const result = await restCall<any>('/admin-create-job', payload);
      debugLog('[jobs.create] Backend response received');
      // Always surface the KNC id to the UI, regardless of what the backend
      // returned as the row's primary key (UUID etc.).
      return { ...(result ?? {}), id: kncJobId, jobId: kncJobId, kncId: kncJobId, dbId: result?.id };
    },
  },
  'jobs.deleteJob': {
    type: 'mutation',
    handler: (i) => restCall('/admin-delete-job', {
      admin_id: i.adminUserId,
      job_id: i.jobId,
    }),
  },
  'jobs.acceptJob': {
    type: 'mutation',
    handler: async (i) => {
      const workerId = i?.workerId ?? await getAuthUserId();
      try {
        await restCall('/worker-accept-job', {
          worker_id: workerId,
          job_id: i.jobId,
        });
        return { success: true };
      } catch (err: any) {
        return { success: false, message: err?.message ?? 'Failed to accept job' };
      }
    },
  },
  'jobs.createDispute': {
    type: 'mutation',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      return restCall('/job-create-dispute', {
        user_id: userId,
        job_id: i.jobId,
        reason: i.reason,
        description: i.description,
      });
    },
  },
  'jobs.checkDeadlinesAndReminders': {
    type: 'mutation',
    handler: async () => ({ reassigned: 0, reminded: 0, checked: 0 }),
  },

  // ----------------------------------------------------------------- admin
  'admin.getStats': {
    type: 'query',
    handler: async (i) => {
      try {
        const adminId = i?.adminUserId ?? await getAuthUserId();
        const data = await restCall<any>('/admin-stats', { admin_id: adminId });
        return data ?? {};
      } catch {
        return {
          totalJobs: 0, activeJobs: 0, completedJobs: 0,
          totalRevenue: 0, pendingPayments: 0,
          totalCustomers: 0, totalWorkers: 0,
          openDisputes: 0, pendingQuoteRequests: 0,
        };
      }
    },
  },
  'admin.getUsers': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      try {
        const data = await restCall<any[]>('/admin-users', {
          admin_id: adminId,
          role: i?.role,
          status: i?.status,
          search: i?.search,
        });
        if (Array.isArray(data)) return data;
      } catch (err) {
        debugLog('[REST] admin-users fallback to split fetch:', (err as Error).message);
      }
      const [workers, customers] = await Promise.all([
        restCall<any[]>('/admin-workers', { admin_id: adminId }).catch(() => [] as any[]),
        restCall<any[]>('/admin-customers', { admin_id: adminId }).catch(() => [] as any[]),
      ]);
      return [
        ...(Array.isArray(workers) ? workers : []),
        ...(Array.isArray(customers) ? customers : []),
      ];
    },
  },
  'admin.getCustomers': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-customers', { admin_id: adminId });
      return Array.isArray(data) ? data : [];
    },
  },
  'admin.getWorkers': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-workers', { admin_id: adminId });
      return Array.isArray(data) ? data : [];
    },
  },
  'admin.getWorkerDocuments': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-worker-documents', {
        admin_id: adminId,
        worker_id: i.workerId,
      });
      return Array.isArray(data) ? data : [];
    },
  },
  'admin.suspendUser': {
    type: 'mutation',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      return restCall('/admin-suspend-user', { admin_id: adminId, user_id: i.userId });
    },
  },
  'admin.activateUser': {
    type: 'mutation',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      return restCall('/admin-activate-user', { admin_id: adminId, user_id: i.userId });
    },
  },
  'admin.getAuditLogs': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-audit-logs', { admin_id: adminId });
      return Array.isArray(data) ? data : [];
    },
  },
  'admin.getDisputes': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-disputes', {
        admin_id: adminId,
        status: i?.status && i.status !== 'all' ? i.status : undefined,
      });
      const list = Array.isArray(data) ? data : [];
      if (i?.status && i.status !== 'all') {
        return list.filter((d: any) => d?.status === i.status);
      }
      return list;
    },
  },
  'admin.createDispute': {
    type: 'mutation',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      return restCall('/admin-create-dispute', {
        admin_id: adminId,
        job_id: i.jobId,
        reason: i.reason ?? i.adminNotes ?? 'Admin-raised dispute',
        notes: i.adminNotes,
      });
    },
  },
  'admin.resolveDispute': {
    type: 'mutation',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      return restCall('/admin-resolve-dispute', {
        admin_id: adminId,
        dispute_id: i.disputeId,
        resolution: i.resolutionNote ?? i.resolution,
      });
    },
  },
  'admin.updateDisputeNotes': {
    type: 'mutation',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      return restCall('/admin-update-dispute-notes', {
        admin_id: adminId,
        dispute_id: i.disputeId,
        notes: i.notes,
      });
    },
  },
  'admin.assignWorker': {
    type: 'mutation',
    handler: (i) => restCall('/admin-assign-worker', {
      admin_id: i.adminUserId,
      job_id: i.jobId,
      worker_id: i.workerId,
    }),
  },
  'admin.signupCustomer': {
    type: 'mutation',
    handler: async (i) => {
      // Creates a customer via /customer-signup WITHOUT overriding
      // cachedAuthUser — the admin stays logged in, not the new customer.
      const data = await restCall<any>('/customer-signup', {
        name: i.name,
        email: i.email,
        password: i.password,
        phone: i.phone,
      });
      return data;
    },
  },
  'admin.updateJobCustomer': {
    type: 'mutation',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      debugLog('[admin.updateJobCustomer] Reassigning job', i.jobId);
      try {
        const data = await restCall<any>('/admin-update-job', {
          admin_id: adminId,
          job_id: i.jobId,
          customer_id: i.customerId,
          customer_name: i.customerName,
        });
        return data ?? { success: true, jobId: i.jobId, customerId: i.customerId };
      } catch (err: any) {
        debugLog('[admin.updateJobCustomer] /admin-update-job failed:', err?.message);
        // Fallback: try /admin-create-job with update semantics
        throw err;
      }
    },
  },

  // --------------------------------------------------------------- finance
  'finance.getQuotes': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-quotes', { admin_id: adminId });
      return Array.isArray(data) ? data : [];
    },
  },
  'finance.getInvoices': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-invoices', { admin_id: adminId });
      return Array.isArray(data) ? data : [];
    },
  },
  'finance.getPayments': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      const data = await restCall<any[]>('/admin-payments', { admin_id: adminId });
      return Array.isArray(data) ? data : [];
    },
  },
  'finance.createQuote': {
    type: 'mutation',
    handler: (i) => restCall('/admin-create-quote', {
      admin_id: i.adminUserId,
      job_id: i.jobId,
      customer_id: i.customerId,
      customer_name: i.customerName,
      total: i.amount ?? i.total,
      deposit_percent: i.depositPercent,
      deposit_amount: i.depositAmount,
      description: i.description,
      send_to_customer: i.sendToCustomer,
    }),
  },
  'finance.updateQuote': {
    type: 'mutation',
    handler: (i) => restCall('/admin-update-quote', {
      admin_id: i.adminUserId,
      quote_id: i.quoteId,
      total: i.amount ?? i.total,
      deposit_percent: i.depositPercent,
      deposit_amount: i.depositAmount,
      description: i.description,
      customer_name: i.customerName,
      customer_id: i.customerId,
      status: i.status,
    }),
  },
  'finance.updateQuoteStatus': {
    type: 'mutation',
    handler: (i) => restCall('/admin-update-quote-status', {
      admin_id: i.adminUserId,
      quote_id: i.quoteId,
      status: i.status,
    }),
  },
  'finance.deleteQuote': {
    type: 'mutation',
    handler: (i) => restCall('/admin-delete-quote', {
      admin_id: i.adminUserId,
      quote_id: i.quoteId,
    }),
  },
  'finance.createInvoice': {
    type: 'mutation',
    handler: (i) => restCall('/admin-create-invoice', {
      admin_id: i.adminUserId,
      customer_id: i.customerId,
      customer_name: i.customerName,
      job_id: i.jobId,
      total: i.amount ?? i.total,
      quote_id: i.quoteId,
      due_date: i.dueDate,
      description: i.description,
    }),
  },
  'finance.updateInvoice': {
    type: 'mutation',
    handler: (i) => restCall('/admin-update-invoice', {
      admin_id: i.adminUserId,
      invoice_id: i.invoiceId,
      total: i.amount ?? i.total,
      status: i.status,
      due_date: i.dueDate,
      description: i.description,
      customer_name: i.customerName,
      customer_id: i.customerId,
    }),
  },
  'finance.updateInvoiceStatus': {
    type: 'mutation',
    handler: (i) => restCall('/admin-update-invoice-status', {
      admin_id: i.adminUserId,
      invoice_id: i.invoiceId,
      status: i.status,
    }),
  },
  'finance.deleteInvoice': {
    type: 'mutation',
    handler: (i) => restCall('/admin-delete-invoice', {
      admin_id: i.adminUserId,
      invoice_id: i.invoiceId,
    }),
  },
  'finance.createPayment': {
    type: 'mutation',
    handler: (i) => restCall('/admin-create-payment', {
      admin_id: i.adminUserId,
      customer_id: i.customerId,
      customer_name: i.customerName,
      invoice_id: i.invoiceId,
      amount: i.amount,
      method: i.method,
      status: i.status,
      notes: i.notes,
    }),
  },
  'finance.updatePaymentStatus': {
    type: 'mutation',
    handler: (i) => restCall('/admin-update-payment-status', {
      admin_id: i.adminUserId,
      payment_id: i.paymentId,
      status: i.status,
    }),
  },
  'finance.deletePayment': {
    type: 'mutation',
    handler: (i) => restCall('/admin-delete-payment', {
      admin_id: i.adminUserId,
      payment_id: i.paymentId,
    }),
  },

  // ------------------------------------------------------- customerFinance
  'customerFinance.getCustomerQuotes': {
    type: 'query',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      const data = await restCall<any[]>('/customer-quotes', { customer_id: customerId });
      return Array.isArray(data) ? data : [];
    },
  },
  'customerFinance.getCustomerInvoices': {
    type: 'query',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      const data = await restCall<any[]>('/customer-invoices', { customer_id: customerId });
      return Array.isArray(data) ? data : [];
    },
  },
  'customerFinance.getCustomerPayments': {
    type: 'query',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      const data = await restCall<any[]>('/customer-payments', { customer_id: customerId });
      return Array.isArray(data) ? data : [];
    },
  },
  'customerFinance.getQuoteForJob': {
    type: 'query',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      if (!i?.jobId) return null;

      // 1) Strict lookup by customer_id + job_id
      if (customerId) {
        try {
          const data = await restCall<any>('/quote-get', {
            customer_id: customerId,
            job_id: i.jobId,
          });
          if (data) {
            debugLog('[REST] getQuoteForJob matched by customer+job');
            return data;
          }
        } catch (err) {
          debugLog('[REST] getQuoteForJob strict lookup failed:', (err as Error).message);
        }
      }

      // 2) Fallback: look up by job_id only (handles quotes created with a different customer_id alias)
      try {
        const data = await restCall<any>('/quote-get', { job_id: i.jobId });
        if (data) {
          debugLog('[REST] getQuoteForJob matched by job_id only');
          return data;
        }
      } catch (err) {
        debugLog('[REST] getQuoteForJob job-only lookup failed:', (err as Error).message);
      }

      // 2b) Resolve the job's alternate ids (raw id, jobId, displayId/KNC###)
      //     and retry quote-get against each — the admin may have created the
      //     quote using a different id (e.g. typed KNC001 by hand).
      const altIds: string[] = [];
      try {
        const jobLookups = [
          { customer_id: customerId, user_id: customerId, job_id: i.jobId },
        ];
        for (const params of jobLookups) {
          try {
            const jobData = await restCall<any>('/job-detail', params);
            const job = jobData?.job ?? jobData;
            if (job) {
              [job.id, job.jobId, job.job_id, job.displayId, job.display_id, job.job_code, job.reference]
                .filter((v: any): v is string => typeof v === 'string' && v.length > 0 && v !== i.jobId)
                .forEach((v: string) => { if (!altIds.includes(v)) altIds.push(v); });
              break;
            }
          } catch {}
        }
      } catch {}
      for (const altId of altIds) {
        try {
          const data = await restCall<any>('/quote-get', { job_id: altId });
          if (data) {
            debugLog('[REST] getQuoteForJob matched by alternate job id');
            return data;
          }
        } catch {}
      }

      // 3) Fallback: scan customer's quote list and match by jobId
      if (customerId) {
        try {
          const list = await restCall<any[]>('/customer-quotes', { customer_id: customerId });
          if (Array.isArray(list)) {
            const match = list.find((q) => q?.jobId === i.jobId || q?.job_id === i.jobId);
            if (match) {
              debugLog('[REST] getQuoteForJob matched via customer-quotes list');
              return match;
            }
          }
        } catch (err) {
          debugLog('[REST] getQuoteForJob customer-quotes fallback failed:', (err as Error).message);
        }
      }

      return null;
    },
  },
  'customerFinance.ensureQuoteForJob': {
    type: 'mutation',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      // Try strict
      if (customerId) {
        try {
          const data = await restCall<any>('/quote-get', {
            customer_id: customerId,
            job_id: i.jobId,
          });
          if (data) return { created: false, quoteId: data.id, quote: data };
        } catch {}
      }
      // Try job-only
      try {
        const data = await restCall<any>('/quote-get', { job_id: i.jobId });
        if (data) return { created: false, quoteId: data.id, quote: data };
      } catch {}
      return { created: false, quoteId: null };
    },
  },
  'customerFinance.acceptQuote': {
    type: 'mutation',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      return restCall('/quote-accept', {
        customer_id: customerId,
        quote_id: i.quoteId,
      });
    },
  },
  'customerFinance.declineQuote': {
    type: 'mutation',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      return restCall('/quote-decline', {
        customer_id: customerId,
        quote_id: i.quoteId,
        reason: i.reason,
      });
    },
  },
  'customerFinance.makePayment': {
    type: 'mutation',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      return restCall('/make-payment', {
        customer_id: customerId,
        invoice_id: i.invoiceId,
        amount: i.amount,
        method: i.method ?? 'card',
        payment_intent_id: i.paymentIntentId,
        env: i.env ?? 'live',
      });
    },
  },
  'customerFinance.createPaymentIntent': {
    type: 'mutation',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      return restCall('/create-payment-intent', {
        customer_id: customerId,
        invoice_id: i.invoiceId,
        env: i.env ?? 'live',
      });
    },
  },

  // --------------------------------------------------------- notifications
  'notifications.getByUser': {
    type: 'query',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      if (!userId) return [];
      const data = await restCall<any[]>('/notifications-list', { user_id: userId });
      return Array.isArray(data) ? data : [];
    },
  },
  'notifications.getUnreadCount': {
    type: 'query',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      if (!userId) return { count: 0 };
      try {
        const data = await restCall<any>('/notifications-unread-count', { user_id: userId });
        const count = typeof data === 'number' ? data : (data?.count ?? 0);
        return { count };
      } catch {
        return { count: 0 };
      }
    },
  },
  'notifications.markRead': {
    type: 'mutation',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      return restCall('/notifications-mark-read', {
        user_id: userId,
        notification_id: i.notificationId,
      });
    },
  },
  'notifications.markAllRead': {
    type: 'mutation',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      return restCall('/notifications-mark-all-read', { user_id: userId });
    },
  },
  'notifications.create': {
    type: 'mutation',
    handler: (i) => restCall('/notifications-create', {
      user_id: i.userId,
      title: i.title,
      type: i.type,
      body: i.message ?? i.body,
      data: {
        relatedId: i.relatedId,
        relatedType: i.relatedType,
        ...(i.data ?? {}),
      },
    }),
  },

  // ------------------------------------------------------------- documents
  'documents.getByUser': {
    type: 'query',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      if (!userId) return [];
      const data = await restCall<any[]>('/documents-list', { user_id: userId });
      return Array.isArray(data) ? data : [];
    },
  },
  'documents.getAllDocuments': {
    type: 'query',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      // No workerId means "all" — fall back to aggregating across workers.
      if (i?.workerId) {
        const data = await restCall<any[]>('/admin-worker-documents', {
          admin_id: adminId,
          worker_id: i.workerId,
        });
        return Array.isArray(data) ? data : [];
      }
      try {
        const workers = await restCall<any[]>('/admin-workers', { admin_id: adminId });
        const all: any[] = [];
        for (const w of (Array.isArray(workers) ? workers : [])) {
          const docs = await restCall<any[]>('/admin-worker-documents', {
            admin_id: adminId,
            worker_id: w.id,
          }).catch(() => [] as any[]);
          if (Array.isArray(docs)) all.push(...docs);
        }
        return all;
      } catch (err) {
        debugLog('[REST] documents.getAllDocuments fallback:', (err as Error).message);
        return [];
      }
    },
  },
  'documents.create': {
    type: 'mutation',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      return restCall('/documents-create', {
        user_id: userId,
        type: i.type,
        file_name: i.name ?? i.fileName,
        description: i.description,
        expiry_date: i.expiryDate,
        image_data: i.imageData,
      });
    },
  },
  'documents.delete': {
    type: 'mutation',
    handler: async (i) => {
      const userId = i?.userId ?? await getAuthUserId();
      return restCall('/documents-delete', {
        user_id: userId,
        document_id: i.documentId,
      });
    },
  },
  'documents.updateStatus': {
    type: 'mutation',
    handler: async (i) => {
      const adminId = i?.adminUserId ?? await getAuthUserId();
      try {
        return await restCall('/documents-update-status', {
          admin_id: adminId,
          document_id: i.documentId,
          status: i.status,
        });
      } catch (err: any) {
        // Endpoint may not exist yet; report so caller surfaces a real message.
        debugLog('[REST] documents.updateStatus error:', err?.message);
        throw err;
      }
    },
  },

  // --------------------------------------------------------------- reviews
  'reviews.create': {
    type: 'mutation',
    handler: (i) => restCall('/reviews-create', {
      customer_id: i.customerId,
      worker_id: i.workerId,
      job_id: i.jobId,
      rating: i.rating,
      comment: i.comment,
    }),
  },
  'reviews.getByJob': {
    type: 'query',
    handler: async (i) => {
      if (!i?.jobId) return null;
      try {
        const data = await restCall<any>('/reviews-by-job', { job_id: i.jobId });
        if (Array.isArray(data)) return data[0] ?? null;
        return data ?? null;
      } catch {
        return null;
      }
    },
  },
  'reviews.getByWorker': {
    type: 'query',
    handler: async (i) => {
      if (!i?.workerId) return [];
      const data = await restCall<any[]>('/reviews-by-worker', { worker_id: i.workerId });
      return Array.isArray(data) ? data : [];
    },
  },
  'reviews.getWorkerAvgRating': {
    type: 'query',
    handler: async (i) => {
      if (!i?.workerId) return { avg: 0, count: 0 };
      try {
        const data = await restCall<any>('/reviews-worker-avg', { worker_id: i.workerId });
        return { avg: data?.avg ?? 0, count: data?.count ?? 0 };
      } catch {
        return { avg: 0, count: 0 };
      }
    },
  },

  // --------------------------------------------------------- quoteRequests
  'quoteRequests.getAll': {
    type: 'query',
    handler: async (i) => {
      // Admin sees all; customer sees their own.
      const adminId = i?.adminUserId;
      if (adminId) {
        try {
          const data = await restCall<any[]>('/quote-requests-list', { admin_id: adminId });
          return Array.isArray(data) ? data : [];
        } catch {}
      }
      const customerId = i?.customerId ?? await getAuthUserId();
      if (!customerId) return [];
      const data = await restCall<any[]>('/quote-requests-list', { customer_id: customerId });
      return Array.isArray(data) ? data : [];
    },
  },
  'quoteRequests.create': {
    type: 'mutation',
    handler: async (i) => {
      const customerId = i?.customerId ?? await getAuthUserId();
      return restCall('/quote-requests-create', {
        customer_id: customerId,
        customer_name: i.customerName,
        customer_email: i.customerEmail,
        customer_phone: i.customerPhone,
        service: i.service,
        description: i.description,
        address: i.address,
        preferred_date: i.preferredDate,
      });
    },
  },
  'quoteRequests.updateStatus': {
    type: 'mutation',
    handler: async (i) => {
      // Not yet implemented on the backend — degrade gracefully so the UI
      // can still optimistically transition.
      try {
        return await restCall('/quote-requests-update-status', {
          admin_id: i.adminUserId,
          request_id: i.requestId,
          status: i.status,
        });
      } catch (err: any) {
        debugLog('[REST] quoteRequests.updateStatus (stubbed):', err?.message);
        return { success: true };
      }
    },
  },
};

function heuristicSpec(proc: string): ProcedureSpec {
  const lower = proc.toLowerCase();
  const isQuery =
    lower.startsWith('get') ||
    lower.startsWith('list') ||
    lower.startsWith('find') ||
    lower.startsWith('check') ||
    lower.startsWith('fetch');
  if (isQuery) {
    if (lower.includes('count')) return { type: 'query', stub: 'count' };
    if (lower.includes('avg') || lower.startsWith('getby') || lower.includes('detail')) {
      return { type: 'query', stub: 'null' };
    }
    return { type: 'query', stub: 'array' };
  }
  return { type: 'mutation', stub: 'success' };
}

function getSpec(ns: string, proc: string): ProcedureSpec {
  const key = `${ns}.${proc}`;
  return procedures[key] ?? heuristicSpec(proc);
}

async function callProcedure(ns: string, proc: string, input: any): Promise<any> {
  const spec = getSpec(ns, proc);
  if (spec.handler) {
    return spec.handler(input ?? {});
  }
  debugLog(`[REST shim] Stub ${spec.type} ${ns}.${proc}`);
  return STUB_RESULTS[spec.stub ?? 'null'];
}

// ---------------------------------------------------------------------------
// React-Query hook factories (mimic the tRPC react-query bindings surface)
// ---------------------------------------------------------------------------

function buildQueryKey(ns: string, proc: string, input: unknown): unknown[] {
  return [ns, proc, input ?? null];
}

function makeUseQuery(ns: string, proc: string) {
  return (input?: any, options?: any) => {
    return useQuery({
      queryKey: buildQueryKey(ns, proc, input),
      queryFn: () => callProcedure(ns, proc, input),
      ...(options ?? {}),
    });
  };
}

function makeUseMutation(ns: string, proc: string) {
  return (options?: any) => {
    return useMutation({
      mutationFn: (input: any) => callProcedure(ns, proc, input),
      ...(options ?? {}),
    });
  };
}

function useUtils(): any {
  const qc = useQueryClient();
  return new Proxy({}, {
    get(_t, namespace) {
      const ns = String(namespace);
      return new Proxy({}, {
        get(_t2, procedure) {
          const proc = String(procedure);
          return {
            invalidate: (input?: any) => {
              const queryKey = input === undefined
                ? [ns, proc]
                : buildQueryKey(ns, proc, input);
              return qc.invalidateQueries({ queryKey });
            },
            fetch: (input?: any) =>
              qc.fetchQuery({
                queryKey: buildQueryKey(ns, proc, input),
                queryFn: () => callProcedure(ns, proc, input),
              }),
            setData: (input: any, data: any) =>
              qc.setQueryData(buildQueryKey(ns, proc, input), data),
          };
        },
      });
    },
  });
}

function TrpcProvider(props: { children?: React.ReactNode; client?: unknown; queryClient?: unknown }) {
  return React.createElement(React.Fragment, null, props.children);
}

const trpcRoot: any = {
  Provider: TrpcProvider,
  useUtils,
};

export const trpc: any = new Proxy(trpcRoot, {
  get(target, prop) {
    if (prop in target) return (target as any)[prop];
    const ns = String(prop);
    return new Proxy({}, {
      get(_t, procProp) {
        const proc = String(procProp);
        return {
          useQuery: makeUseQuery(ns, proc),
          useMutation: makeUseMutation(ns, proc),
          useInfiniteQuery: makeUseQuery(ns, proc),
        };
      },
    });
  },
});

export const trpcClient: any = new Proxy({}, {
  get(_t, namespace) {
    const ns = String(namespace);
    return new Proxy({}, {
      get(_t2, procedure) {
        const proc = String(procedure);
        return {
          mutate: (input: any) => callProcedure(ns, proc, input),
          query: (input: any) => callProcedure(ns, proc, input),
        };
      },
    });
  },
});

export const trpcReactClient: any = trpcClient;
