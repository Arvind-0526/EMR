import { UserRole } from './emr';
export type { UserRole };

export type Permission =
  | 'PATIENT_VIEW'
  | 'PATIENT_CREATE'
  | 'PATIENT_EDIT'
  | 'QUEUE_VIEW'
  | 'APPOINTMENT_CREATE'
  | 'TRIAGE_VIEW'
  | 'TRIAGE_CREATE'
  | 'VITALS_EDIT'
  | 'CONSULTATION_VIEW'
  | 'CONSULTATION_EDIT'
  | 'DIAGNOSIS_CREATE'
  | 'PRESCRIPTION_CREATE'
  | 'LAB_ORDER_CREATE'
  | 'FOLLOWUP_CREATE'
  | 'DISCHARGE_CREATE'
  | 'PHARMACY_VIEW'
  | 'PHARMACY_PROCESS'
  | 'LAB_VIEW'
  | 'LAB_RESULT_CREATE'
  // Granular Administrative Permissions (NexeraWe EMR Phase 1)
  | 'users.view'
  | 'users.create'
  | 'users.update'
  | 'users.deactivate'
  | 'users.roles'
  | 'roles.manage'
  | 'staff.view'
  | 'staff.manage'
  | 'departments.manage'
  | 'doctors.manage'
  | 'services.view'
  | 'services.manage'
  | 'pricing.view'
  | 'pricing.publish'
  | 'pricing.change'
  | 'audit.read'
  | 'login_history.view'
  | 'reports.view'
  | 'settings.manage'
  // Legacy alias constants
  | 'USER_CREATE'
  | 'USER_EDIT'
  | 'USER_DELETE'
  | 'USER_DEACTIVATE'
  | 'REPORT_VIEW'
  | 'SETTINGS_MANAGE'
  | 'AUDIT_VIEW';

export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface AppUser {
  id: string;
  name: string;
  username: string;
  email: string;
  password?: string;
  role: UserRole;
  department: string;
  employeeId: string;
  status: UserStatus;
  avatar?: string;
  phone?: string;
  specialization?: string;
  room?: string;
  licenseNumber?: string;
  shift?: string;
  permissions: Permission[];
  createdAt: string;
  lastLogin?: string;
  failedLoginAttempts?: number;
  lockedUntil?: number;
  hospitalId?: string;
}

export const ALL_ADMIN_PERMISSIONS: Permission[] = [
  'PATIENT_VIEW',
  'PATIENT_CREATE',
  'PATIENT_EDIT',
  'QUEUE_VIEW',
  'APPOINTMENT_CREATE',
  'TRIAGE_VIEW',
  'TRIAGE_CREATE',
  'VITALS_EDIT',
  'CONSULTATION_VIEW',
  'CONSULTATION_EDIT',
  'DIAGNOSIS_CREATE',
  'PRESCRIPTION_CREATE',
  'LAB_ORDER_CREATE',
  'FOLLOWUP_CREATE',
  'DISCHARGE_CREATE',
  'PHARMACY_VIEW',
  'PHARMACY_PROCESS',
  'LAB_VIEW',
  'LAB_RESULT_CREATE',
  'users.view',
  'users.create',
  'users.update',
  'users.deactivate',
  'users.roles',
  'roles.manage',
  'staff.view',
  'staff.manage',
  'departments.manage',
  'doctors.manage',
  'services.view',
  'services.manage',
  'pricing.view',
  'pricing.publish',
  'pricing.change',
  'audit.read',
  'login_history.view',
  'reports.view',
  'settings.manage',
  'USER_CREATE',
  'USER_EDIT',
  'USER_DELETE',
  'USER_DEACTIVATE',
  'REPORT_VIEW',
  'SETTINGS_MANAGE',
  'AUDIT_VIEW',
];

// Super Admin scoped permissions: Platform governance only (NO clinical/patient data access)
export const SUPER_ADMIN_PERMISSIONS: Permission[] = [
  'users.view',
  'users.create',
  'users.update',
  'users.deactivate',
  'users.roles',
  'roles.manage',
  'audit.read',
  'login_history.view',
  'reports.view',
  'settings.manage',
  'USER_CREATE',
  'USER_EDIT',
  'USER_DEACTIVATE',
  'REPORT_VIEW',
  'AUDIT_VIEW',
];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  'Super Admin': SUPER_ADMIN_PERMISSIONS,
  'Front Desk': [
    'PATIENT_VIEW',
    'PATIENT_CREATE',
    'PATIENT_EDIT',
    'QUEUE_VIEW',
    'APPOINTMENT_CREATE',
    'services.view',
    'pricing.view',
  ],
  'Nurse': [
    'PATIENT_VIEW',
    'QUEUE_VIEW',
    'TRIAGE_VIEW',
    'TRIAGE_CREATE',
    'VITALS_EDIT',
    'services.view',
    'pricing.view',
  ],
  'Doctor': [
    'PATIENT_VIEW',
    'QUEUE_VIEW',
    'CONSULTATION_VIEW',
    'CONSULTATION_EDIT',
    'DIAGNOSIS_CREATE',
    'PRESCRIPTION_CREATE',
    'LAB_ORDER_CREATE',
    'FOLLOWUP_CREATE',
    'DISCHARGE_CREATE',
    'services.view',
    'pricing.view',
  ],
  'Pharmacy': [
    'PATIENT_VIEW',
    'PHARMACY_VIEW',
    'PHARMACY_PROCESS',
    'services.view',
  ],
  'Laboratory': [
    'PATIENT_VIEW',
    'LAB_VIEW',
    'LAB_RESULT_CREATE',
    'services.view',
  ],
  'Business Manager': ALL_ADMIN_PERMISSIONS,
  'Admin': ALL_ADMIN_PERMISSIONS,
};

export const ROLE_DEFAULT_ROUTES: Record<UserRole, string> = {
  'Super Admin': '/super-admin/dashboard',
  'Admin': '/admin/dashboard',
  'Business Manager': '/admin/dashboard',
  'Front Desk': '/front-desk/dashboard',
  'Nurse': '/nurse/dashboard',
  'Doctor': '/doctor/dashboard',
  'Pharmacy': '/pharmacy/dashboard',
  'Laboratory': '/laboratory/dashboard',
};

export const MAX_BUSINESS_MANAGERS = 2;

export const HOSPITAL_STAFF_ROLES: UserRole[] = [
  'Front Desk',
  'Nurse',
  'Doctor',
  'Pharmacy',
  'Laboratory',
];

export const ADMIN_STAFF_ROLES: UserRole[] = ['Admin', 'Business Manager'];

export const isAdminPortalRole = (role?: UserRole | string | null): boolean =>
  role === 'Admin' || role === 'Business Manager';

export const getRoleDisplayLabel = (role?: UserRole | string | null): string => {
  if (role === 'Admin') return 'Business Admin';
  return role || 'Staff';
};
