import { UserRole } from './auth';

export interface Department {
  id: string;
  code: string;
  name: string;
  description: string;
  headDoctorName?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  hospitalId?: string;
}

export type ServiceCategoryCode =
  | 'consultation'
  | 'laboratory'
  | 'procedure'
  | 'registration'
  | 'radiology'
  | 'other';

export interface ServiceCategory {
  id: string;
  code: ServiceCategoryCode;
  name: string;
  description: string;
  isActive: boolean;
}

export interface BillableService {
  id: string;
  serviceCode: string;
  categoryId: string;
  categoryCode: ServiceCategoryCode;
  name: string;
  description: string;
  unitLabel: string; // e.g. "per consultation", "per test", "per visit"
  requiresOrder: boolean;
  isActive: boolean;
  currentPrice: number;
  currencyCode: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  hospitalId?: string;
}

export type PriceStatus = 'Draft' | 'Scheduled' | 'Active' | 'Superseded' | 'Archived';

export interface ServicePriceVersion {
  id: string;
  serviceId: string;
  serviceCode: string;
  serviceName: string;
  priceAmount: number;
  currencyCode: string;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo?: string | null;
  status: PriceStatus;
  createdBy: string;
  approvedBy?: string;
  changeReason: string;
  createdAt: string;
  hospitalId?: string;
}

export interface StaffProfile {
  id: string;
  userId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  designation: string;
  departmentId?: string;
  departmentName: string;
  role: UserRole;
  email: string;
  phone: string;
  professionalRegistrationNumber?: string;
  joiningDate: string;
  employmentStatus: 'FULL_TIME' | 'PART_TIME' | 'VISITING' | 'CONTRACT' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
  hospitalId?: string;
}

export interface DoctorProfile {
  id: string;
  userId: string;
  staffProfileId?: string;
  doctorCode: string;
  name: string;
  specialization: string;
  department: string;
  room: string;
  phone: string;
  registrationNumber: string;
  consultationDurationMinutes: number;
  isAcceptingPatients: boolean;
  status: 'Available' | 'In Consultation' | 'Busy' | 'Off Duty';
  consultationServiceId?: string;
  createdAt: string;
  hospitalId?: string;
}

export type LoginEventType =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILURE'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'ACCOUNT_LOCKED'
  | 'SESSION_REVOKED';

export interface LoginEvent {
  id: string;
  sessionId?: string;
  userId?: string;
  identifierSubmitted: string;
  eventType: LoginEventType;
  occurredAt: string;
  ipAddress?: string;
  userAgent?: string;
  deviceOs?: string;
  browser?: string;
  deviceType?: string;
  locationNetwork?: string;
  failureReasonCode?: string;
  role?: string;
  userName?: string;
  hospitalId?: string;
}

export type SessionStatus = 'ACTIVE' | 'LOGGED_OUT' | 'REVOKED' | 'EXPIRED';

export interface AuthSessionRecord {
  id: string;
  userId: string;
  hospitalId: string;
  userName: string;
  username: string;
  role: string;
  ipAddress: string;
  userAgent: string;
  deviceOs: string;
  browser: string;
  deviceType: string;
  locationNetwork: string;
  status: SessionStatus;
  loginTime: string;
  logoutTime: string | null;
  lastActivityAt: string;
  expiresAt: string;
  revokedBy?: string | null;
  durationSeconds?: number;
  lastActivitySecondsAgo?: number;
  isCurrentSession?: boolean;
}

export interface ActiveSessionsSummary {
  activeSessions: number;
  uniqueUsers: number;
  devices: number;
}

export type LoginHistoryRecordStatus = SessionStatus | 'FAILED' | 'LOCKED';

export interface LoginHistoryRecord {
  id: string;
  recordType: 'SESSION' | 'LOGIN_FAILURE' | 'ACCOUNT_LOCKED';
  userId: string;
  hospitalId: string;
  userName: string;
  username: string;
  role: string;
  ipAddress: string;
  userAgent: string;
  deviceOs: string;
  browser: string;
  deviceType: string;
  locationNetwork: string;
  status: LoginHistoryRecordStatus;
  loginTime: string;
  logoutTime: string | null;
  lastActivityAt: string;
  expiresAt: string | null;
  revokedBy: string | null;
  durationSeconds: number | null;
  lastActivitySecondsAgo: number | null;
  isCurrentSession: boolean;
  failureReason: string | null;
}

export interface HospitalSettings {
  hospitalId?: string;
  hospitalName: string;
  hospitalTagline: string;
  registrationNumber: string;
  accreditation: string; // e.g. NABH, JCI
  contactEmail: string;
  contactPhone: string;
  emergencyPhone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  timezone: string;
  currencyCode: string; // INR, USD, EUR
  currencySymbol: string;
  invoicePrefix: string;
  taxNumber: string; // GSTIN / Tax ID
  consultationGracePeriodDays: number;
  autoLockoutAttempts: number;
  sessionTimeoutMinutes: number;
  updatedBy: string;
  updatedAt: string;
}

export interface CustomRole {
  id: string;
  name: string;
  displayName: string;
  description: string;
  isSystemRole: boolean;
  isActive: boolean;
  permissions: string[];
  userCount?: number;
  createdAt: string;
  hospitalId?: string;
}

export type LabTestCategory =
  | 'Blood'
  | 'Imaging / Scan'
  | 'Urine'
  | 'Cardiac'
  | 'Hormonal'
  | 'Microbiology';

export interface LabTestParameterTemplate {
  name: string;
  value: string;
  unit: string;
  refRange: string;
  status: 'Normal' | 'High' | 'Low' | 'Abnormal' | 'Critical';
}

export interface ManagedLabTest {
  id: string;
  testCode: string;
  name: string;
  category: LabTestCategory | string;
  sampleType: string;
  price: number;
  currencyCode: string;
  turnaroundTime?: string;
  description?: string;
  isActive: boolean;
  defaultParameters?: LabTestParameterTemplate[];
  hospitalId?: string;
  createdAt: string;
  updatedAt: string;
}
