import axios from 'axios';
import {
  AdminUser,
  AiDefaults,
  AiLimits,
  AiUsageOverview,
  DeletionPreview,
  DemoRequest,
  DemoRequestStatus,
  OnboardingQueueItem,
  OverviewMetrics,
  PlatformPricingConfig,
  SubscriptionTransaction,
  TenantSchool,
} from '@/types';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api/v1/super-admin';

/** Domain schools' portals live under (slug.<domain>). */
export const APP_DOMAIN: string = import.meta.env.VITE_APP_DOMAIN || 'schola.com.ng';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Auth token storage keys
const TOKEN_KEY = 'schola_super_admin_token';
const USER_KEY = 'schola_super_admin_user';

export const getStoredToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
};

export const setStoredAuth = (token: string, user: AdminUser) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

export const getStoredUser = (): AdminUser | null => {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const clearStoredAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

// Request interceptor to attach bearer token
apiClient.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      clearStoredAuth();
      if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
        window.dispatchEvent(new Event('auth-logout'));
      }
    }
    return Promise.reject(error);
  },
);

/** When the stored token expires (ms since epoch), or null. */
const tokenExpiry = (token: string | null): number | null => {
  try {
    const part = token?.split('.')[1];
    if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
};

/**
 * Sign out the moment the session token expires, even if the admin is idle:
 * checks every 30 seconds and when the tab is focused. Returns a cleanup function.
 */
export function watchSessionExpiry(): () => void {
  const check = () => {
    const token = getStoredToken();
    const exp = tokenExpiry(token);
    if (token && exp !== null && Date.now() >= exp) {
      clearStoredAuth();
      window.dispatchEvent(new Event('auth-logout'));
    }
  };
  check();
  const timer = window.setInterval(check, 30_000);
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', check);
    document.removeEventListener('visibilitychange', check);
  };
}

export interface ActivityEntry {
  id: string;
  at: string;
  actorType: 'SCHOOL' | 'STAFF' | 'STUDENT' | 'GUARDIAN' | 'ADMIN' | 'UNKNOWN';
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  viaAdmin: string | null;
  action: string;
  category: string;
  method: string;
  path: string;
  status: number;
  success: boolean;
  details: Partial<Record<string, string | number | boolean>> | null;
  ip: string | null;
  userAgent: string | null;
  school?: { id: string; schoolName: string } | null;
}
export interface ActivityPage {
  logs: ActivityEntry[];
  categories: string[];
  total: number;
  page: number;
  pages: number;
  keepDays: number;
}

export const api = {
  // Auth
  async login(email: string, password: string): Promise<{ admin: AdminUser; accessToken: string }> {
    const res = await apiClient.post('/auth/login', { email, password });
    return res.data.data;
  },

  // 1. Overview KPIs
  async getOverview(): Promise<OverviewMetrics> {
    const res = await apiClient.get('/overview');
    return res.data.data;
  },

  // 2. Tenants
  async getTenants(params?: {
    search?: string;
    status?: string;
    tier?: string;
    billingModel?: string;
    isLocked?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ tenants: TenantSchool[]; pagination: { total: number; page: number; totalPages: number } }> {
    const res = await apiClient.get('/tenants', { params });
    return res.data.data;
  },

  // Single Tenant
  async getTenantById(id: string): Promise<{ school: TenantSchool; computedBilling: any; transactions: SubscriptionTransaction[] }> {
    const res = await apiClient.get(`/tenants/${id}`);
    return res.data.data;
  },

  // 3. Update Tenant Dynamic Settings
  async updateTenant(
    id: string,
    data: {
      subscriptionTier?: string;
      billingModel?: string;
      customStudentRate?: number | null;
      customFlatTermRate?: number | null;
      customStudentFloor?: number | null;
      subscriptionStatus?: string;
      isLocked?: boolean;
      lockReason?: string | null;
      subscriptionExpiresAt?: string | null;
      gracePeriodEndsAt?: string | null;
      planLimits?: { students?: number | null; staff?: number | null } | null;
      institutionType?: string;
      planId?: string | null;
    },
  ): Promise<{ school: TenantSchool; computedBilling: any }> {
    const res = await apiClient.put(`/tenants/${id}`, data);
    return res.data.data;
  },

  // Suspend / reactivate / delete a school
  async suspendTenant(id: string, reason: string): Promise<{ message: string }> {
    const res = await apiClient.post(`/tenants/${id}/suspend`, { reason });
    return { message: res.data.message };
  },

  /** Change the email a school signs in with. */
  async getActivity(params: Record<string, string | number | undefined>): Promise<ActivityPage> {
    const res = await apiClient.get('/activity', { params });
    return res.data.data;
  },

  async changeTenantEmail(id: string, email: string): Promise<{ message: string }> {
    const res = await apiClient.put(`/tenants/${id}/email`, { email });
    return { message: res.data.message };
  },

  async reactivateTenant(id: string): Promise<{ message: string }> {
    const res = await apiClient.post(`/tenants/${id}/reactivate`);
    return { message: res.data.message };
  },

  async getDeletionPreview(id: string): Promise<DeletionPreview> {
    const res = await apiClient.get(`/tenants/${id}/deletion-preview`);
    return res.data.data;
  },

  async deleteTenant(id: string, confirmName: string): Promise<{ message: string }> {
    const res = await apiClient.delete(`/tenants/${id}`, { data: { confirmName }, timeout: 120000 });
    return { message: res.data.message };
  },

  // "Book a demo" requests from the website
  async getDemoRequests(params?: { status?: string; search?: string; limit?: number }): Promise<{
    requests: DemoRequest[];
    counts: Record<DemoRequestStatus, number>;
  }> {
    const res = await apiClient.get('/demo-requests', { params: { limit: 200, ...params } });
    return res.data.data;
  },

  async updateDemoRequest(id: string, status: DemoRequestStatus): Promise<DemoRequest> {
    const res = await apiClient.patch(`/demo-requests/${id}`, { status });
    return res.data.data;
  },

  async deleteDemoRequest(id: string): Promise<void> {
    await apiClient.delete(`/demo-requests/${id}`);
  },

  // 4. Impersonation
  async impersonateTenant(
    id: string,
  ): Promise<{
    accessToken: string;
    isImpersonated: boolean;
    impersonatedBy: any;
    targetSchool: { id: string; schoolName: string; email: string; slug: string };
    redirectUrl: string;
  }> {
    const res = await apiClient.post(`/tenants/${id}/impersonate`);
    return res.data.data;
  },

  // 5. Global Pricing Baseline
  async getPricing(): Promise<PlatformPricingConfig> {
    const res = await apiClient.get('/pricing');
    return res.data.data;
  },

  async updatePricing(data: {
    standardRatePerStudent: number;
    cbtProRatePerStudent: number;
    aiEliteRatePerStudent: number;
    minimumStudentFloor: number;
    maximumBilledStudents: number;
    defaultGracePeriodDays: number;
  }): Promise<PlatformPricingConfig> {
    const res = await apiClient.put('/pricing', data);
    return res.data.data;
  },

  // 6 & 7. Reconciliation & Ledger
  async getTransactions(params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ transactions: SubscriptionTransaction[]; pagination: { total: number; page: number; totalPages: number } }> {
    const res = await apiClient.get('/transactions', { params });
    return res.data.data;
  },

  async verifyTransaction(data: {
    transactionId: string;
    action: 'APPROVE' | 'REJECT';
    auditorNote?: string;
  }): Promise<any> {
    const res = await apiClient.post('/transactions/verify', data);
    return res.data.data;
  },

  async recordManualTransaction(data: {
    schoolId: string;
    amount: number;
    term: string;
    academicSession?: string;
    paymentMethod: string;
    reference?: string;
    bankName?: string;
    accountNumber?: string;
    tellerNumber?: string;
    depositorName?: string;
    auditorNote?: string;
    appliedUnitRate?: number;
    billedStudentCount?: number;
    /** The school's term this pays for; access runs to its last day. */
    termId?: string;
    planId?: string;
  }): Promise<any> {
    const res = await apiClient.post('/transactions/manual', data);
    return res.data.data;
  },

  // Offline Exam Centres and app installs per school
  async getExamCentres(params?: { schoolId?: string; removed?: boolean }): Promise<any> {
    const res = await apiClient.get('/exam-centres', { params: { schoolId: params?.schoolId || undefined, removed: params?.removed ? '1' : undefined } });
    return res.data.data;
  },
  async getAppsPerSchool(): Promise<any> {
    const res = await apiClient.get('/exam-centres/apps');
    return res.data.data;
  },
  async revokeExamCentre(id: string): Promise<{ message: string }> {
    const res = await apiClient.post(`/exam-centres/${id}/revoke`);
    return res.data.data;
  },
  async setExamCentreAccess(schoolId: string, allowed: boolean): Promise<{ message: string }> {
    const res = await apiClient.put(`/exam-centres/schools/${schoolId}`, { allowed });
    return res.data.data;
  },

  // AI usage and limits
  async getAiUsage(): Promise<AiUsageOverview> {
    const res = await apiClient.get('/ai');
    return res.data.data;
  },

  async saveAiDefaults(data: Partial<AiDefaults>): Promise<AiUsageOverview> {
    const res = await apiClient.put('/ai/defaults', data);
    return res.data.data;
  },

  /** `null` puts the school back on the defaults. */
  async saveSchoolAiLimits(schoolId: string, limits: Partial<AiLimits> | null): Promise<AiUsageOverview> {
    const res = await apiClient.put(`/ai/schools/${schoolId}`, { limits });
    return res.data.data;
  },

  // 8. Onboarding Queue
  async getOnboardingQueue(params?: {
    search?: string;
    state?: string;
  }): Promise<{ queue: OnboardingQueueItem[]; count: number }> {
    const res = await apiClient.get('/onboarding/queue', { params });
    return res.data.data;
  },

  // 9. Onboarding Action (Approve / Reject)
  async actionOnboarding(
    id: string,
    data: {
      action: 'APPROVE' | 'REJECT';
      initialPlan?: string;
      customRate?: number;
      trialDays?: number;
      rejectionReason?: string;
    },
  ): Promise<{ message: string; emailSent: boolean; school: any }> {
    const res = await apiClient.post(`/onboarding/${id}/action`, data);
    return { message: res.data.message, emailSent: res.data.data?.emailSent !== false, school: res.data.data };
  },
};

// ── Plans (Free, Basic, Pro, Elite…) and extra modules per school ──
export interface ModuleInfo { key: string; label: string; description: string }
export interface SubscriptionPlan {
  id: string;
  key: string;
  name: string;
  tagline: string | null;
  pricePerStudent: number;
  billedStudentCap: number;
  minimumStudents: number;
  maxStudents: number | null;
  maxStaff: number | null;
  maxBranches: number | null;
  maxCbtExams: number | null;
  modules: string[];
  isPublic: boolean;
  isActive: boolean;
  sortOrder: number;
  schools?: number;
}
/** A module added for one school, or (removed: true) switched off for it. */
export interface ModuleGrant { id?: string; module: string; until: string | null; note: string | null; removed?: boolean }

export const plansApi = {
  async list(): Promise<{ plans: SubscriptionPlan[]; modules: ModuleInfo[] }> {
    return (await apiClient.get('/plans')).data.data;
  },
  async create(data: Partial<SubscriptionPlan>): Promise<{ message: string }> {
    return (await apiClient.post('/plans', data)).data;
  },
  async update(id: string, data: Partial<SubscriptionPlan>): Promise<{ message: string }> {
    return (await apiClient.put(`/plans/${id}`, data)).data;
  },
  async grants(schoolId: string): Promise<{ grants: ModuleGrant[]; modules: ModuleInfo[] }> {
    return (await apiClient.get(`/tenants/${schoolId}/modules`)).data.data;
  },
  async setGrants(schoolId: string, grants: ModuleGrant[]): Promise<{ message: string }> {
    return (await apiClient.put(`/tenants/${schoolId}/modules`, { grants })).data;
  },
  /** The school's sessions and terms with dates (latest first). */
  async calendar(schoolId: string): Promise<{ sessions: SchoolSession[] }> {
    return (await apiClient.get(`/tenants/${schoolId}/calendar`)).data.data;
  },
  /** The school's web address and the old ones still forwarding. */
  async address(schoolId: string): Promise<SchoolAddress> {
    return (await apiClient.get(`/tenants/${schoolId}/address`)).data.data;
  },
  async checkAddress(schoolId: string, slug: string): Promise<{ slug: string; available: boolean; problem: string | null; url: string | null }> {
    return (await apiClient.get(`/tenants/${schoolId}/address/check`, { params: { slug } })).data.data;
  },
  /** Move the school to a new web address; the old one forwards for 6 months. */
  async changeAddress(schoolId: string, slug: string): Promise<{ message: string }> {
    return (await apiClient.put(`/tenants/${schoolId}/address`, { slug })).data;
  },
  /** Give a plan free until the end of one of the school's terms. */
  async freeForTerm(schoolId: string, data: { termId: string; planId: string; note?: string }): Promise<{ message: string }> {
    return (await apiClient.post(`/tenants/${schoolId}/free-term`, data)).data;
  },
};

export interface SchoolAddress {
  slug: string;
  url: string;
  redirects: { slug: string; url: string; expiresAt: string; createdAt: string }[];
}

export interface SchoolTerm {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  state: 'PAST' | 'NOW' | 'UPCOMING';
}
export interface SchoolSession {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  terms: SchoolTerm[];
}
