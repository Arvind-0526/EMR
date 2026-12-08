export type HospitalInstanceStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

export interface HospitalInstance {
  id: string; // e.g. 'HOSP-001'
  hospitalCode: string; // e.g. 'NEX-BLR-01'
  status: HospitalInstanceStatus;
  createdAt: string;
  updatedAt: string;

  // 1. Administrator Credentials
  adminName: string;
  adminUsername: string;
  adminEmail: string;
  adminPassword?: string;
  adminPhone: string;

  // 2. Hospital Legal Entity & Accreditation details
  hospitalName: string;
  hospitalTagline: string;
  registrationNumber: string;
  taxNumber: string; // GSTIN / Tax ID
  accreditations: string[]; // e.g. ['NABH Accredited', 'JCI Certified', 'ISO 9001:2015']

  // 3. Physical Location & Contact information
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  contactPhone: string;
  emergencyPhone: string;
  officialEmail: string;

  // 4. Operational & Billing Defaults
  currencyCode: string; // e.g. 'INR', 'USD', 'EUR'
  currencySymbol: string; // '₹', '$', '€'
  timezone: string;
  invoicePrefix: string;
  consultationGracePeriodDays: number;

  // Metadata & Metrics
  activeDepartmentsCount: number;
  activeStaffCount: number;
  lastActive: string;
}

export interface HospitalProvisioningPayload {
  // 1. Administrator Credentials
  adminName: string;
  adminUsername: string;
  adminEmail: string;
  adminPassword: string;
  adminPhone: string;

  // 2. Hospital Legal Entity & Accreditation details
  hospitalName: string;
  hospitalTagline: string;
  registrationNumber: string;
  taxNumber: string;
  accreditations: string[];

  // 3. Physical Location & Contact information
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  contactPhone: string;
  emergencyPhone: string;
  officialEmail: string;

  // 4. Operational & Billing Defaults
  currencyCode: string;
  currencySymbol: string;
  timezone: string;
  invoicePrefix: string;
  consultationGracePeriodDays: number;
}

export interface SuperAdminAuditLog {
  id: string;
  timestamp: string;
  actor: string;
  action:
    | 'PROVISION_HOSPITAL'
    | 'SUSPEND_HOSPITAL'
    | 'ACTIVATE_HOSPITAL'
    | 'DEACTIVATE_HOSPITAL'
    | 'DELETE_HOSPITAL'
    | 'RESET_ADMIN_PASSWORD'
    | 'UPDATE_HOSPITAL_DETAILS'
    | 'SUPER_ADMIN_LOGIN'
    | 'SUPER_ADMIN_LOGOUT';
  hospitalId: string;
  hospitalName: string;
  details: string;
  status: 'SUCCESS' | 'FAILED';
}
