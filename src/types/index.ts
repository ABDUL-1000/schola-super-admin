export type SubscriptionTier = 'STANDARD' | 'CBT_PRO' | 'AI_ELITE';

export type BillingModel =
  | 'PER_STUDENT_TERM'
  | 'FLAT_FEE_TERM'
  | 'CUSTOM_CONTRACT';

export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'GRACE_PERIOD'
  | 'EXPIRED'
  | 'LOCKED'
  | 'SUSPENDED';

export type PaymentMethod =
  | 'OFFLINE_BANK_TRANSFER'
  | 'PAYSTACK'
  | 'FLUTTERWAVE'
  | 'MANUAL_CASH'
  | 'MANUAL_WIRE';

export type TransactionStatus = 'PENDING' | 'SUCCESSFUL' | 'REJECTED';

export interface ComputedBilling {
  schoolId: string;
  schoolName: string;
  tier: SubscriptionTier;
  billingModel: BillingModel;
  activeStudentCount: number;
  effectiveFloor: number;
  billableStudentCount: number;
  appliedRate: number;
  isCustomRateApplied: boolean;
  currency: 'NGN';
  totalAmount: number;
  gracePeriodDays: number;
  calculatedAt: string;
  breakdown: {
    rawStudentCount: number;
    floorAdjustedStudents: number;
    rateFormula: string;
    summaryNotes: string;
  };
}

export type OnboardingStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface OnboardingQueueItem {
  id: string;
  schoolName: string;
  fullname: string;
  slug: string;
  email: string;
  phone: string;
  address: string | null;
  state: string | null;
  city: string | null;
  country: string | null;
  schoolType: string | null;
  schoolCategory: string[] | null;
  curriculumType: string | null;
  proposedStudentPopulation: number;
  studentCount: number;
  staffCount: number;
  branchCount: number;
  subscriptionTier: SubscriptionTier;
  billingModel: BillingModel;
  createdAt: string;
  onboardingStatus: OnboardingStatus;
  rejectionReason: string | null;
  /** Email confirmed with the signup OTP — required before approval. */
  isVerified?: boolean;
  logo?: string | null;
  setup?: { profile: boolean; branches: boolean; academic: boolean };
}

export interface TenantSchool {
  id: string;
  schoolName: string;
  slug: string;
  fullname: string;
  email: string;
  phone: string;
  state: string | null;
  city: string | null;
  logo: string | null;
  schoolType: string | null;
  subscriptionTier: SubscriptionTier;
  billingModel: BillingModel;
  customStudentRate: number | null;
  customFlatTermRate: number | null;
  customStudentFloor: number | null;
  subscriptionStatus: SubscriptionStatus;
  onboardingStatus?: OnboardingStatus;
  approvedById?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  isLocked: boolean;
  lockReason: string | null;
  /** SUSPENDED when the Schola team has suspended the whole school. */
  accountStatus?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  subscriptionExpiresAt: string | null;
  gracePeriodEndsAt: string | null;
  activeStudentCount: number;
  activeStaffCount: number;
  branchCount: number;
  computedBilling: ComputedBilling;
  createdAt: string;
  /** What the school can use right now: its trial, the paid tier, or the free plan. */
  plan?: EffectivePlan;
  /** The plan the school pays for (null: none chosen yet). */
  planId?: string | null;
  /** Free-plan limits agreed for this school (empty = standard 100 students / 10 staff). */
  planLimits?: { students?: number; staff?: number } | null;
  /** The term the school is in now (or the one today falls in), with its dates. */
  currentTerm?: { id: string; name: string; session: string; startDate: string; endDate: string } | null;
  institutionType?: InstitutionType;
}

export type PlanState = 'TRIAL' | 'PAID' | 'FREE';

export interface EffectivePlan {
  state: PlanState;
  tier: SubscriptionTier;
  label: string;
  endsAt: string | null;
  daysLeft: number | null;
  limits: { students: number | null; staff: number | null; branches: number | null; cbtExams: number | null };
  features: Record<string, boolean>;
}

export interface PlatformPricingConfig {
  version: number;
  standardRatePerStudent: number;
  cbtProRatePerStudent: number;
  aiEliteRatePerStudent: number;
  minimumStudentFloor: number;
  /** Schools are billed for at most this many students a term (0 = no cap). */
  maximumBilledStudents: number;
  defaultGracePeriodDays: number;
  isActive?: boolean;
  updatedAt?: string;
}

export interface OverviewMetrics {
  kpis: {
    totalSchools: number;
    activeSchools: number;
    graceSchools: number;
    lockedSchools: number;
    expiredSchools: number;
    totalActiveStudents: number;
    totalStaff: number;
    realizedGrossRevenue: number;
    pendingOfflineReceiptsCount: number;
    pendingOnboardingApprovalsCount?: number;
  };
  platformPricing: PlatformPricingConfig;
  recentTransactions: {
    id: string;
    schoolId: string;
    schoolName: string;
    amount: number;
    billingModel: BillingModel;
    tier: SubscriptionTier;
    term: string;
    paymentMethod: PaymentMethod;
    reference: string;
    status: TransactionStatus;
    proofUrl: string | null;
    createdAt: string;
  }[];
}

export interface SubscriptionTransaction {
  id: string;
  schoolId: string;
  schoolName?: string;
  school?: {
    id: string;
    schoolName: string;
    email: string;
    logo?: string | null;
    subscriptionTier: SubscriptionTier;
    billingModel: BillingModel;
  };
  amount: number;
  billingModel: BillingModel;
  tier: SubscriptionTier;
  appliedUnitRate: number | null;
  billedStudentCount: number | null;
  term: string;
  academicSession?: string | null;
  paymentMethod: PaymentMethod;
  reference: string;
  proofUrl: string | null;
  bankName: string | null;
  accountNumber: string | null;
  tellerNumber: string | null;
  depositorName: string | null;
  status: TransactionStatus;
  approvedById?: string | null;
  approvedBy?: {
    id: string;
    fullname: string;
    email: string;
  } | null;
  auditorNote: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  fullname: string;
  email: string;
  role: string;
  profileImage?: string | null;
}

export type DemoRequestStatus = 'NEW' | 'CONTACTED' | 'SCHEDULED' | 'COMPLETED' | 'CLOSED';

export interface DemoRequest {
  id: string;
  reference: string;
  fullName: string;
  role: string | null;
  schoolName: string;
  email: string;
  phone: string;
  state: string | null;
  city: string | null;
  studentPopulation: string | null;
  modules: string[];
  preferredDate: string | null;
  preferredTime: string | null;
  notes: string | null;
  source: string | null;
  status: DemoRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DeletionPreview {
  id: string;
  schoolName: string;
  slug: string;
  email: string;
  fileCount: number;
  _count: {
    branches: number;
    staffs: number;
    students: number;
    classes: number;
    feePayments: number;
    subscriptionTransactions: number;
  };
}

// ── AI usage ──
export interface AiLimits {
  enabled: boolean;
  teacherPerSchool: number;
  teacherPerStaff: number;
  tutorPerSchool: number;
  tutorPerStudent: number;
}
export interface AiDefaults extends AiLimits {
  /** Real AI calls a day across every school (0 = no cap). */
  platformDaily: number;
}
export interface AiWindow {
  today: number;
  week: number;
  month: number;
}
export interface AiSchoolUsage {
  id: string;
  schoolName: string;
  slug: string;
  logo: string | null;
  plan: { state: 'TRIAL' | 'PAID' | 'FREE'; label: string; aiIncluded: boolean };
  tutorSwitchedOnBySchool: boolean;
  perStudentSetBySchool: number;
  teacher: AiWindow;
  tutor: AiWindow;
  studentsThisWeek: number;
  tutorTokensMonth: number;
  limits: AiLimits;
  overrides: Partial<AiLimits>;
  custom: boolean;
}
export interface AiUsageOverview {
  ai: { configured: boolean; provider: string; model: string };
  defaults: AiDefaults;
  platform: { usedToday: number; cap: number; days: Array<{ date: string; teacher: number; tutor: number }> };
  totals: { teacherToday: number; tutorToday: number; month: number; tokensMonth: number };
  schools: AiSchoolUsage[];
}

export type InstitutionType = 'BASIC_SECONDARY' | 'UNIVERSITY' | 'POLYTECHNIC' | 'COLLEGE_OF_EDUCATION';
export const INSTITUTION_TYPES: Array<{ value: InstitutionType; label: string }> = [
  { value: 'BASIC_SECONDARY', label: 'Nursery, primary & secondary' },
  { value: 'UNIVERSITY', label: 'University' },
  { value: 'POLYTECHNIC', label: 'Polytechnic' },
  { value: 'COLLEGE_OF_EDUCATION', label: 'College of Education' },
];
