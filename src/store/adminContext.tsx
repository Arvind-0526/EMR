import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import {
  Department,
  ServiceCategory,
  BillableService,
  ServicePriceVersion,
  StaffProfile,
  DoctorProfile,
  LoginEvent,
  HospitalSettings,
  CustomRole,
  ManagedLabTest,
} from '../types/admin';
import { useAuth } from './authContext';
import { useEMR } from './emrContext';
import * as api from '../services/api';
import {
  buildDefaultDepartmentsForHospital,
  mergeMissingDefaultDepartments,
} from '../data/defaultDepartments';
import { LAB_TESTS_CATALOG } from '../data/labTests';

const buildDefaultLabTestsForHospital = (
  hospitalId: string,
  currencyCode = 'INR'
): ManagedLabTest[] => {
  const today = new Date().toISOString().slice(0, 10);
  return LAB_TESTS_CATALOG.map((item) => ({
    id: `labcat-${hospitalId}-${item.testCode}`,
    testCode: item.testCode,
    name: item.name,
    category: item.category,
    sampleType: item.sampleRequired,
    price: item.defaultPrice,
    currencyCode,
    turnaroundTime: item.turnaroundTime,
    description: item.description,
    isActive: true,
    defaultParameters: item.defaultParameters,
    hospitalId,
    createdAt: today,
    updatedAt: today,
  }));
};

interface AdminContextType {
  // Departments
  departments: Department[];
  addDepartment: (dept: Omit<Department, 'id' | 'createdAt' | 'updatedAt'>) => Department;
  updateDepartment: (id: string, updates: Partial<Department>) => void;
  toggleDepartmentStatus: (id: string) => void;
  seedDefaultDepartmentsForHospital: (hospitalId: string) => void;

  // Services & Categories
  categories: ServiceCategory[];
  services: BillableService[];
  addService: (
    service: Omit<BillableService, 'id' | 'createdAt' | 'updatedAt' | 'currentPrice'>,
    initialPrice: number,
    changeReason: string
  ) => BillableService;
  updateService: (id: string, updates: Partial<BillableService>) => void;
  toggleServiceStatus: (id: string) => void;

  // Dedicated Lab & Diagnostics Catalogue
  labTests: ManagedLabTest[];
  addLabTest: (
    test: Omit<ManagedLabTest, 'id' | 'createdAt' | 'updatedAt' | 'hospitalId' | 'currencyCode'>
  ) => ManagedLabTest;
  updateLabTest: (id: string, updates: Partial<ManagedLabTest>) => void;
  deleteLabTest: (id: string) => void;
  toggleLabTestStatus: (id: string) => void;
  seedDefaultLabTestsForHospital: (hospitalId: string) => void;

  // Pricing Engine
  priceVersions: ServicePriceVersion[];
  publishPriceVersion: (
    serviceId: string,
    newPrice: number,
    effectiveFrom: string,
    changeReason: string,
    effectiveTo?: string | null
  ) => { success: boolean; error?: string; version?: ServicePriceVersion };
  getPriceHistoryForService: (serviceId: string) => ServicePriceVersion[];

  // Staff Profiles
  staffProfiles: StaffProfile[];
  addStaffProfile: (profile: Omit<StaffProfile, 'id' | 'createdAt' | 'updatedAt'>) => StaffProfile;
  updateStaffProfile: (id: string, updates: Partial<StaffProfile>) => void;

  // Doctors
  doctorProfiles: DoctorProfile[];
  addDoctorProfile: (profile: Omit<DoctorProfile, 'id' | 'createdAt'>) => DoctorProfile;
  updateDoctorProfile: (id: string, updates: Partial<DoctorProfile>) => void;

  // Roles & Permissions
  roles: CustomRole[];
  createCustomRole: (role: Omit<CustomRole, 'id' | 'createdAt'>) => CustomRole;
  updateRolePermissions: (roleId: string, permissions: string[]) => void;

  // Login Events
  loginEvents: LoginEvent[];
  recordLoginEvent: (
    identifier: string,
    eventType: LoginEvent['eventType'],
    options?: { userId?: string; userName?: string; role?: string; failureReason?: string; hospitalId?: string }
  ) => void;

  // Hospital Settings
  settings: HospitalSettings;
  updateSettings: (newSettings: Partial<HospitalSettings>) => void;

  // Synchronize All
  syncWithBackend: () => Promise<void>;
  isSyncing: boolean;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

const STORAGE_KEY_ADMIN = 'pulse_emr_admin_v5';

// System service categories (taxonomy reference)
const INITIAL_CATEGORIES: ServiceCategory[] = [
  { id: 'cat-1', code: 'consultation', name: 'Doctor Consultations', description: 'Outpatient clinical evaluations and specialist reviews', isActive: true },
  { id: 'cat-2', code: 'laboratory', name: 'Diagnostic Pathology', description: 'Clinical laboratory investigations, blood work, and specimen tests', isActive: true },
  { id: 'cat-3', code: 'procedure', name: 'Clinical Procedures', description: 'Dressings, catheterization, minor surgery, and nursing care', isActive: true },
  { id: 'cat-4', code: 'registration', name: 'Patient Registration & Cards', description: 'OPD intake slip, emergency triage cards, and record creation', isActive: true },
  { id: 'cat-5', code: 'radiology', name: 'Radiology & Imaging', description: 'X-Rays, Ultrasounds, and diagnostic imaging scans', isActive: true },
  { id: 'cat-6', code: 'other', name: 'General Services', description: 'Medical certificates, ambulance charges, and hospital overheads', isActive: true },
];

// Brand-new clean slate: 0 departments, 0 services, 0 price versions, 0 staff profiles
const INITIAL_DEPARTMENTS: Department[] = [];

const INITIAL_SERVICES: BillableService[] = [];

const INITIAL_PRICE_VERSIONS: ServicePriceVersion[] = [];

// System RBAC roles definition
const INITIAL_ROLES: CustomRole[] = [
  { id: 'role-1', name: 'Super Admin', displayName: 'Super Administrator', description: 'Full unrestricted platform and clinical governance privileges', isSystemRole: true, isActive: true, permissions: ['*'], createdAt: '2026-01-01' },
  { id: 'role-2', name: 'Admin', displayName: 'Business Admin', description: 'Primary hospital administrator provisioned by Super Admin; manages all hospital staff and up to 2 Business Managers', isSystemRole: true, isActive: true, permissions: ['*'], createdAt: '2026-01-01' },
  { id: 'role-2b', name: 'Business Manager', displayName: 'Business Manager', description: 'Delegated hospital operations manager (max 2 per business) with full administrative and operational privileges below Business Admin', isSystemRole: true, isActive: true, permissions: ['users.*', 'departments.*', 'services.*', 'pricing.*', 'reports.*', 'audit.read', 'settings.manage'], createdAt: '2026-01-01' },
  { id: 'role-3', name: 'Doctor', displayName: 'Consultant Physician', description: 'Clinical consultations, diagnoses, prescriptions, and lab orders', isSystemRole: true, isActive: true, permissions: ['PATIENT_VIEW', 'QUEUE_VIEW', 'CONSULTATION_VIEW', 'CONSULTATION_EDIT', 'DIAGNOSIS_CREATE', 'PRESCRIPTION_CREATE', 'LAB_ORDER_CREATE', 'DISCHARGE_CREATE', 'services.view', 'pricing.view'], createdAt: '2026-01-01' },
  { id: 'role-4', name: 'Nurse', displayName: 'Triage Nurse', description: 'Patient vitals intake, triage routing, and clinical assistance', isSystemRole: true, isActive: true, permissions: ['PATIENT_VIEW', 'QUEUE_VIEW', 'TRIAGE_VIEW', 'TRIAGE_CREATE', 'VITALS_EDIT', 'services.view', 'pricing.view'], createdAt: '2026-01-01' },
  { id: 'role-5', name: 'Front Desk', displayName: 'Reception & Front Desk', description: 'Patient registration, appointment scheduling, and queue coordination', isSystemRole: true, isActive: true, permissions: ['PATIENT_VIEW', 'PATIENT_CREATE', 'PATIENT_EDIT', 'QUEUE_VIEW', 'APPOINTMENT_CREATE', 'services.view', 'pricing.view'], createdAt: '2026-01-01' },
  { id: 'role-6', name: 'Pharmacy', displayName: 'Pharmacist', description: 'Prescription validation, dispensing, and medicine inventory', isSystemRole: true, isActive: true, permissions: ['PATIENT_VIEW', 'PHARMACY_VIEW', 'PHARMACY_PROCESS', 'services.view'], createdAt: '2026-01-01' },
  { id: 'role-7', name: 'Laboratory', displayName: 'Laboratory Technician', description: 'Specimen processing, diagnostic results, and report publishing', isSystemRole: true, isActive: true, permissions: ['PATIENT_VIEW', 'LAB_VIEW', 'LAB_RESULT_CREATE', 'services.view'], createdAt: '2026-01-01' },
  { id: 'role-8', name: 'Billing', displayName: 'Billing Specialist', description: 'Invoicing, tariff calculation, and payments collection', isSystemRole: true, isActive: true, permissions: ['PATIENT_VIEW', 'pricing.view', 'reports.view'], createdAt: '2026-01-01' },
];

// Clean generic default settings (overridden automatically when a provisioned hospital logs in)
const INITIAL_SETTINGS: HospitalSettings = {
  hospitalName: '',
  hospitalTagline: '',
  registrationNumber: '',
  accreditation: '',
  contactEmail: '',
  contactPhone: '',
  emergencyPhone: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  timezone: 'Asia/Kolkata (IST, UTC+05:30)',
  currencyCode: 'INR',
  currencySymbol: '₹',
  invoicePrefix: 'INV-',
  taxNumber: '',
  consultationGracePeriodDays: 7,
  autoLockoutAttempts: 5,
  sessionTimeoutMinutes: 30,
  updatedBy: '',
  updatedAt: '',
};

const INITIAL_STAFF_PROFILES: StaffProfile[] = [];

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const { addAuditLog } = useEMR();

  // Load from localStorage or defaults
  const [departments, setDepartments] = useState<Department[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_depts`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_DEPARTMENTS;
  });

  const [categories] = useState<ServiceCategory[]>(INITIAL_CATEGORIES);

  const [services, setServices] = useState<BillableService[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_services`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_SERVICES;
  });

  const [labTests, setLabTests] = useState<ManagedLabTest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_lab_tests`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const [priceVersions, setPriceVersions] = useState<ServicePriceVersion[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_prices`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_PRICE_VERSIONS;
  });

  const [staffProfiles, setStaffProfiles] = useState<StaffProfile[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_staff`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_STAFF_PROFILES;
  });

  const [doctorProfiles, setDoctorProfiles] = useState<DoctorProfile[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_doctors`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const [roles, setRoles] = useState<CustomRole[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_roles`);
      if (saved) {
        const parsed: CustomRole[] = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Ensure Business Manager system role exists even in previously persisted localStorage
          const hasManager = parsed.some((r) => r.name === 'Business Manager');
          const normalized = parsed.map((r) =>
            r.id === 'role-2' && r.name === 'Hospital Admin'
              ? { ...r, name: 'Admin', displayName: 'Business Admin' }
              : r
          );
          if (!hasManager) {
            const bmRole = INITIAL_ROLES.find((r) => r.name === 'Business Manager')!;
            const adminIdx = normalized.findIndex((r) => r.id === 'role-2');
            if (adminIdx >= 0) {
              normalized.splice(adminIdx + 1, 0, bmRole);
            } else {
              normalized.unshift(bmRole);
            }
          }
          return normalized;
        }
      }
    } catch (e) {}
    return INITIAL_ROLES;
  });

  // Purge legacy v1/v4 admin keys on mount
  useEffect(() => {
    try {
      ['v1', 'v4'].forEach((ver) => {
        ['depts', 'services', 'prices', 'staff', 'doctors', 'roles', 'logins', 'settings'].forEach((suffix) => {
          localStorage.removeItem(`pulse_emr_admin_${ver}_${suffix}`);
        });
      });
    } catch (e) {}
  }, []);

  const [loginEvents, setLoginEvents] = useState<LoginEvent[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_ADMIN}_logins`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const getHospitalSettingsKey = (hospId: string) => `${STORAGE_KEY_ADMIN}_settings_${hospId}`;

  const getProvisionedHospitalRecord = (hospId?: string, username?: string, email?: string) => {
    try {
      const hospJson = localStorage.getItem('pulse_emr_super_admin_hospitals_v5');
      if (hospJson) {
        const hospList = JSON.parse(hospJson);
        if (Array.isArray(hospList)) {
          return hospList.find(
            (h: any) =>
              (hospId && h.id === hospId) ||
              (username && h.adminUsername?.toLowerCase() === username.toLowerCase()) ||
              (email && h.adminEmail?.toLowerCase() === email.toLowerCase())
          );
        }
      }
    } catch (e) {}
    return undefined;
  };

  const loadSettingsForHospital = (hospId: string): HospitalSettings => {
    try {
      const scopedSaved = localStorage.getItem(getHospitalSettingsKey(hospId));
      if (scopedSaved) return JSON.parse(scopedSaved);
    } catch (e) {}
    return { ...INITIAL_SETTINGS, hospitalId: hospId };
  };

  const [settings, setSettings] = useState<HospitalSettings>(() => {
    const initialHospId = currentUser?.hospitalId || 'HOSP-001';
    return loadSettingsForHospital(initialHospId);
  });

  const [isSyncing, setIsSyncing] = useState(false);

  // Sync state to localStorage (settings stored strictly per hospitalId)
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_depts`, JSON.stringify(departments));
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_services`, JSON.stringify(services));
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_lab_tests`, JSON.stringify(labTests));
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_prices`, JSON.stringify(priceVersions));
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_staff`, JSON.stringify(staffProfiles));
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_doctors`, JSON.stringify(doctorProfiles));
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_roles`, JSON.stringify(roles));
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_logins`, JSON.stringify(loginEvents));
      const targetHospId = settings.hospitalId || currentUser?.hospitalId;
      if (targetHospId && currentUser?.role !== 'Super Admin') {
        localStorage.setItem(getHospitalSettingsKey(targetHospId), JSON.stringify(settings));
        window.dispatchEvent(
          new CustomEvent('pulse-emr-settings-updated', {
            detail: { hospitalId: targetHospId, settings },
          })
        );
      }
    } catch (e) {
      console.warn('Failed to sync admin store to localStorage', e);
    }
  }, [departments, services, labTests, priceVersions, staffProfiles, doctorProfiles, roles, loginEvents, settings, currentUser]);

  // Helper to apply a hospital_instances record cleanly into HospitalSettings
  const applyHospitalRecordToSettings = (base: HospitalSettings, matchedHosp: any): HospitalSettings => ({
    ...base,
    hospitalId: matchedHosp.id || base.hospitalId,
    hospitalName: matchedHosp.hospitalName || base.hospitalName,
    hospitalTagline: matchedHosp.hospitalTagline || base.hospitalTagline,
    registrationNumber: matchedHosp.registrationNumber || base.registrationNumber,
    taxNumber: matchedHosp.taxNumber || base.taxNumber,
    accreditation: Array.isArray(matchedHosp.accreditations)
      ? matchedHosp.accreditations.join(', ')
      : base.accreditation,
    address: matchedHosp.address || base.address,
    city: matchedHosp.city || base.city,
    state: matchedHosp.state || base.state,
    postalCode: matchedHosp.postalCode || base.postalCode,
    country: matchedHosp.country || base.country,
    contactPhone: matchedHosp.contactPhone || base.contactPhone,
    emergencyPhone: matchedHosp.emergencyPhone || base.emergencyPhone,
    contactEmail: matchedHosp.officialEmail || matchedHosp.adminEmail || base.contactEmail,
    // Always lock currency to Super Admin's provisioned currency
    currencyCode: matchedHosp.currencyCode || base.currencyCode,
    currencySymbol: matchedHosp.currencySymbol || base.currencySymbol,
    timezone: matchedHosp.timezone || base.timezone,
    invoicePrefix: matchedHosp.invoicePrefix || base.invoicePrefix,
    consultationGracePeriodDays: matchedHosp.consultationGracePeriodDays ?? base.consultationGracePeriodDays,
    updatedAt: matchedHosp.updatedAt || base.updatedAt,
  });

  // Synchronize Provisioned Hospital Details from MySQL (or local preview store) to Hospital Settings upon Login
  useEffect(() => {
    if (!currentUser || currentUser.role === 'Super Admin') {
      if (!currentUser) {
        setSettings(INITIAL_SETTINGS);
      }
      return;
    }

    const activeHospId = currentUser.hospitalId || 'HOSP-001';
    const baseSettings = loadSettingsForHospital(activeHospId);

    // Listen for immediate hospital payload from MySQL login response
    const handleHydrated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.hospital) {
        setSettings((prev) => applyHospitalRecordToSettings(prev.hospitalId ? prev : baseSettings, detail.hospital));
      }
    };
    window.addEventListener('pulse-emr-hospital-hydrated', handleHydrated);

    if (api.API_BASE_URL) {
      let cancelled = false;
      (async () => {
        try {
          const docRes = await api.apiGetDoctors(activeHospId);
      if (docRes && docRes.success && Array.isArray(docRes.doctors) && docRes.doctors.length > 0) {
        const backendDocs = docRes.doctors.filter((d: any) =>
          d.hospitalId ? d.hospitalId === activeHospId : activeHospId === 'HOSP-001'
        );
        if (backendDocs.length > 0) {
          setDoctorProfiles((prev) => {
            const next = [...prev];
            backendDocs.forEach((bd: any) => {
              const bdName = String(bd.name || '').trim().toLowerCase();
              const bdCode = String(bd.doctorCode || `DOC-${bd.id}`).trim().toLowerCase();
              const exists = next.some(
                (dp) =>
                  belongsToHospital(dp.hospitalId) &&
                  (dp.name.trim().toLowerCase() === bdName ||
                    dp.doctorCode.trim().toLowerCase() === bdCode)
              );
              if (!exists && bd.name) {
                next.push({
                  id: `doc-${bd.id || Date.now()}`,
                  userId: String(bd.userId || bd.id || bdCode),
                  doctorCode: bd.doctorCode || `DOC-${bd.id}`,
                  name: bd.name,
                  specialization: bd.specialization || 'Consultant Physician',
                  department: bd.department || 'General Medicine',
                  room: bd.room || 'Room 101',
                  phone: bd.phone || '',
                  registrationNumber: bd.registrationNumber || 'REG-SYNCED',
                  consultationDurationMinutes: 15,
                  isAcceptingPatients: bd.status !== 'Off Duty',
                  status: bd.status || 'Available',
                  hospitalId: bd.hospitalId || activeHospId,
                  createdAt: new Date().toISOString().slice(0, 10),
                });
              }
            });
            return next;
          });
        }
      }

      const [hospRes, setRes] = await Promise.all([
            api.apiGetCurrentHospital().catch(() => null),
            api.apiGetHospitalSettings(activeHospId).catch(() => null),
          ]);
          if (cancelled) return;

          let merged: HospitalSettings = { ...baseSettings, hospitalId: activeHospId };
          if (setRes && setRes.success && setRes.settings && Object.keys(setRes.settings).length > 0) {
            merged = { ...merged, ...setRes.settings, hospitalId: activeHospId };
          }
          if (hospRes && hospRes.success && hospRes.hospital) {
            merged = applyHospitalRecordToSettings(merged, hospRes.hospital);
          }
          setSettings(merged);
        } catch {
          if (!cancelled) setSettings(baseSettings);
        }
      })();
      return () => {
        cancelled = true;
        window.removeEventListener('pulse-emr-hospital-hydrated', handleHydrated);
      };
    }

    // Standalone local preview fallback
    const matchedHosp = getProvisionedHospitalRecord(activeHospId, currentUser.username, currentUser.email);
    if (matchedHosp) {
      setSettings(applyHospitalRecordToSettings(baseSettings, matchedHosp));
    } else {
      setSettings(baseSettings);
    }

    return () => {
      window.removeEventListener('pulse-emr-hospital-hydrated', handleHydrated);
    };
  }, [currentUser]);

  // Ensure every hospital business starts with all default Hospital Departments pre-populated
  // (non-destructive: preserves existing departments, edits, Scope & Descriptions, and active/inactive statuses)
  useEffect(() => {
    if (!currentUser || currentUser.role === 'Super Admin') return;
    const activeHospId = currentUser.hospitalId || 'HOSP-001';
    setDepartments((prev) => {
      const { merged, added } = mergeMissingDefaultDepartments(prev, activeHospId);
      return added.length > 0 ? merged : prev;
    });
  }, [currentUser?.id, currentUser?.hospitalId, currentUser?.role]);

  // Ensure every hospital starts with pre-populated default Lab Tests once
  useEffect(() => {
    if (!currentUser || currentUser.role === 'Super Admin') return;
    const activeHospId = currentUser.hospitalId || 'HOSP-001';
    const seededKey = `${STORAGE_KEY_ADMIN}_lab_seeded_${activeHospId}`;
    const alreadySeeded = localStorage.getItem(seededKey) === '1';
    setLabTests((prev) => {
      const hasAny = prev.some((lt) =>
        lt.hospitalId ? lt.hospitalId === activeHospId : activeHospId === 'HOSP-001'
      );
      if (!hasAny && !alreadySeeded) {
        try {
          localStorage.setItem(seededKey, '1');
        } catch (e) {}
        return [...prev, ...buildDefaultLabTestsForHospital(activeHospId, settings.currencyCode || 'INR')];
      }
      return prev;
    });
  }, [currentUser?.id, currentUser?.hospitalId, currentUser?.role, settings.currencyCode]);

  // Sync with PHP Backend (strictly scoped to current hospital)
  const syncWithBackend = async () => {
    if (!currentUser || currentUser.role === 'Super Admin') return;
    const activeHospId = currentUser.hospitalId || 'HOSP-001';
    setIsSyncing(true);
    try {
      const sRes = await api.apiGetServices();
      if (sRes && sRes.success && Array.isArray(sRes.services) && sRes.services.length > 0) {
        const tenantServices: BillableService[] = sRes.services
          .filter((s: any) => (s.hospital_id ? s.hospital_id === activeHospId : activeHospId === 'HOSP-001'))
          .map((s: any) => ({
            id: String(s.id),
            serviceCode: s.service_code,
            categoryId: String(s.category_id),
            categoryCode: s.category_code,
            name: s.name,
            description: s.description || '',
            unitLabel: s.unit_label || 'per service',
            requiresOrder: Boolean(s.requires_order),
            isActive: Boolean(s.is_active),
            currentPrice: Number(s.current_price) || 0,
            currencyCode: settings.currencyCode || s.currency_code || 'INR',
            hospitalId: s.hospital_id || activeHospId,
            createdBy: s.created_by || 'Admin',
            updatedBy: s.updated_by || 'Admin',
            createdAt: s.created_at || new Date().toISOString(),
            updatedAt: s.updated_at || new Date().toISOString(),
          }));
        setServices((prev) => [
          ...prev.filter((item) => (item.hospitalId || 'HOSP-001') !== activeHospId),
          ...tenantServices,
        ]);
      }

      const labRes = await api.apiGetLabTestsCatalog(activeHospId);
      if (labRes && labRes.success && Array.isArray(labRes.labTests) && labRes.labTests.length > 0) {
        const tenantLabTests: ManagedLabTest[] = labRes.labTests.map((lt: any) => ({
          id: String(lt.id),
          testCode: lt.testCode || lt.test_code,
          name: lt.name,
          category: lt.category || 'Blood',
          sampleType: lt.sampleType || lt.sample_type || 'Blood',
          price: Number(lt.price) || 0,
          currencyCode: settings.currencyCode || lt.currencyCode || lt.currency_code || 'INR',
          turnaroundTime: lt.turnaroundTime || lt.turnaround_time || '',
          description: lt.description || '',
          defaultParameters: Array.isArray(lt.defaultParameters) ? lt.defaultParameters : [],
          isActive: Boolean(lt.isActive ?? lt.is_active ?? true),
          hospitalId: lt.hospitalId || lt.hospital_id || activeHospId,
          createdAt: lt.createdAt || lt.created_at || new Date().toISOString().slice(0, 10),
          updatedAt: lt.updatedAt || lt.updated_at || new Date().toISOString().slice(0, 10),
        }));
        try {
          localStorage.setItem(`${STORAGE_KEY_ADMIN}_lab_seeded_${activeHospId}`, '1');
        } catch (e) {}
        setLabTests((prev) => [
          ...prev.filter((item) => (item.hospitalId || 'HOSP-001') !== activeHospId),
          ...tenantLabTests,
        ]);
      }

      const dRes = await api.apiGetDepartments(activeHospId);
      if (dRes && dRes.success && Array.isArray(dRes.departments) && dRes.departments.length > 0) {
        const tenantDepts: Department[] = dRes.departments
          .filter((d: any) => (d.hospital_id ? d.hospital_id === activeHospId : activeHospId === 'HOSP-001'))
          .map((d: any) => ({
            id: String(d.id),
            code: d.code,
            name: d.name,
            description: d.description || '',
            headDoctorName: d.head_doctor_name || '',
            isActive: Boolean(Number(d.is_active ?? 1)),
            hospitalId: d.hospital_id || activeHospId,
            createdAt: d.created_at || new Date().toISOString(),
            updatedAt: d.updated_at || new Date().toISOString(),
          }));
        setDepartments((prev) => [
          ...prev.filter((item) => (item.hospitalId || 'HOSP-001') !== activeHospId),
          ...tenantDepts,
        ]);
      }

      const docRes = await api.apiGetDoctors(activeHospId);
      if (docRes && docRes.success && Array.isArray(docRes.doctors) && docRes.doctors.length > 0) {
        const backendDocs = docRes.doctors.filter((d: any) =>
          d.hospitalId ? d.hospitalId === activeHospId : activeHospId === 'HOSP-001'
        );
        if (backendDocs.length > 0) {
          setDoctorProfiles((prev) => {
            const next = [...prev];
            backendDocs.forEach((bd: any) => {
              const bdName = String(bd.name || '').trim().toLowerCase();
              const bdCode = String(bd.doctorCode || `DOC-${bd.id}`).trim().toLowerCase();
              const exists = next.some(
                (dp) =>
                  belongsToHospital(dp.hospitalId) &&
                  (dp.name.trim().toLowerCase() === bdName ||
                    dp.doctorCode.trim().toLowerCase() === bdCode)
              );
              if (!exists && bd.name) {
                next.push({
                  id: `doc-${bd.id || Date.now()}`,
                  userId: String(bd.userId || bd.id || bdCode),
                  doctorCode: bd.doctorCode || `DOC-${bd.id}`,
                  name: bd.name,
                  specialization: bd.specialization || 'Consultant Physician',
                  department: bd.department || 'General Medicine',
                  room: bd.room || 'Room 101',
                  phone: bd.phone || '',
                  registrationNumber: bd.registrationNumber || 'REG-SYNCED',
                  consultationDurationMinutes: 15,
                  isAcceptingPatients: bd.status !== 'Off Duty',
                  status: bd.status || 'Available',
                  hospitalId: bd.hospitalId || activeHospId,
                  createdAt: new Date().toISOString().slice(0, 10),
                });
              }
            });
            return next;
          });
        }
      }

      const [hospRes, setRes] = await Promise.all([
        api.apiGetCurrentHospital().catch(() => null),
        api.apiGetHospitalSettings(activeHospId),
      ]);
      const matchedHosp =
        (hospRes && hospRes.success && hospRes.hospital) ||
        getProvisionedHospitalRecord(activeHospId, currentUser.username, currentUser.email);

      if (setRes && setRes.success && setRes.settings && Object.keys(setRes.settings).length > 0) {
        const resHospId = setRes.settings.hospitalId || setRes.settings.hospital_id;
        if (!resHospId || resHospId === activeHospId) {
          setSettings((prev) => {
            const base = {
              ...prev,
              ...setRes.settings,
              hospitalId: activeHospId,
            };
            return matchedHosp ? applyHospitalRecordToSettings(base, matchedHosp) : base;
          });
        }
      } else if (matchedHosp) {
        setSettings((prev) => applyHospitalRecordToSettings(prev, matchedHosp));
      }
    } catch (err) {
      console.warn('Backend sync failed, using offline client state', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // 1. Departments operations
  const seedDefaultDepartmentsForHospital = (hospitalId: string) => {
    if (!hospitalId) return;
    setDepartments((prev) => {
      const hasAny = prev.some((d) =>
        d.hospitalId ? d.hospitalId === hospitalId : hospitalId === 'HOSP-001'
      );
      if (!hasAny) {
        return [...prev, ...buildDefaultDepartmentsForHospital(hospitalId)];
      }
      const { merged, added } = mergeMissingDefaultDepartments(prev, hospitalId);
      return added.length > 0 ? merged : prev;
    });
    api.apiSeedDefaultDepartments(hospitalId).catch(() => {});
  };

  const addDepartment = (dept: Omit<Department, 'id' | 'createdAt' | 'updatedAt'>): Department => {
    const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
    const tempId = `dept-${Date.now()}`;
    const newDept: Department = {
      ...dept,
      hospitalId: dept.hospitalId || currentHospitalId,
      id: tempId,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setDepartments((prev) => [...prev, newDept]);
    addAuditLog('Department Created', `Created department ${newDept.name} (${newDept.code})`);
    api
      .apiCreateDepartment(newDept)
      .then((res) => {
        if (res && res.success && res.id) {
          setDepartments((prev) =>
            prev.map((d) => (d.id === tempId ? { ...d, id: String(res.id) } : d))
          );
        }
      })
      .catch(() => {});
    return newDept;
  };

  const belongsToHospital = (itemHospitalId?: string) => {
    const activeHospId = currentUser?.hospitalId || 'HOSP-001';
    return itemHospitalId ? itemHospitalId === activeHospId : activeHospId === 'HOSP-001';
  };

  const updateDepartment = (id: string, updates: Partial<Department>) => {
    const existingDept = departments.find((d) => d.id === id && belongsToHospital(d.hospitalId));
    const currentHospitalId = existingDept?.hospitalId || currentUser?.hospitalId || 'HOSP-001';
    setDepartments((prev) =>
      prev.map((d) =>
        d.id === id && belongsToHospital(d.hospitalId)
          ? { ...d, ...updates, updatedAt: new Date().toISOString().slice(0, 10) }
          : d
      )
    );
    if (existingDept && updates.name && updates.name.trim() && updates.name.trim() !== existingDept.name) {
      const oldName = existingDept.name.trim().toLowerCase();
      const newName = updates.name.trim();
      setDoctorProfiles((prev) =>
        prev.map((dp) =>
          belongsToHospital(dp.hospitalId) && dp.department.trim().toLowerCase() === oldName
            ? { ...dp, department: newName }
            : dp
        )
      );
      setStaffProfiles((prev) =>
        prev.map((sp) =>
          belongsToHospital(sp.hospitalId) && sp.departmentName.trim().toLowerCase() === oldName
            ? { ...sp, departmentName: newName }
            : sp
        )
      );
    }
    addAuditLog('Department Updated', `Updated department settings for ${existingDept?.name || id}`);
    api
      .apiUpdateDepartment({
        id,
        hospitalId: currentHospitalId,
        previousCode: existingDept?.code,
        ...updates,
      })
      .catch(() => {});
  };

  const toggleDepartmentStatus = (id: string) => {
    const dept = departments.find((d) => d.id === id && belongsToHospital(d.hospitalId));
    if (!dept) return;
    const nextState = !dept.isActive;
    updateDepartment(id, { isActive: nextState });
    addAuditLog(
      nextState ? 'Department Activated' : 'Department Deactivated',
      `${dept.name} (${dept.code}) status changed to ${nextState ? 'ACTIVE' : 'INACTIVE'}`
    );
  };

  // 2. Services operations
  const addService = (
    service: Omit<BillableService, 'id' | 'createdAt' | 'updatedAt' | 'currentPrice'>,
    initialPrice: number,
    changeReason: string
  ): BillableService => {
    const id = `srv-${Date.now()}`;
    const now = new Date().toISOString().slice(0, 10);
    const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
    const matchedHosp = getProvisionedHospitalRecord(currentHospitalId, currentUser?.username, currentUser?.email);
    const lockedCurrencyCode = matchedHosp?.currencyCode || settings.currencyCode || service.currencyCode || 'INR';

    const newService: BillableService = {
      ...service,
      currencyCode: lockedCurrencyCode,
      id,
      currentPrice: initialPrice,
      hospitalId: service.hospitalId || currentHospitalId,
      createdAt: now,
      updatedAt: now,
    };

    setServices((prev) => [...prev, newService]);

    // Create initial price version
    const priceVer: ServicePriceVersion = {
      id: `pv-${Date.now()}`,
      serviceId: id,
      serviceCode: service.serviceCode,
      serviceName: service.name,
      priceAmount: initialPrice,
      currencyCode: lockedCurrencyCode,
      effectiveFrom: now,
      status: 'Active',
      createdBy: currentUser?.name || 'Administrator',
      changeReason,
      hospitalId: currentHospitalId,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };

    setPriceVersions((prev) => [priceVer, ...prev]);

    addAuditLog(
      'Service Created',
      `Registered billable service ${newService.name} (${newService.serviceCode}) at ${newService.currencyCode} ${initialPrice}`
    );

    api.apiCreateService({ ...newService, initialPrice, changeReason }).catch(() => {});
    return newService;
  };

  const updateService = (id: string, updates: Partial<BillableService>) => {
    const { currencyCode: _ignoredCurrency, hospitalId: _ignoredHosp, ...safeUpdates } = updates;
    setServices((prev) =>
      prev.map((s) =>
        s.id === id && belongsToHospital(s.hospitalId)
          ? { ...s, ...safeUpdates, updatedAt: new Date().toISOString().slice(0, 10) }
          : s
      )
    );
    addAuditLog('Service Updated', `Updated metadata for service ID ${id}`);
  };

  const toggleServiceStatus = (id: string) => {
    const svc = services.find((s) => s.id === id && belongsToHospital(s.hospitalId));
    if (!svc) return;
    const nextState = !svc.isActive;
    updateService(id, { isActive: nextState });
    addAuditLog(
      nextState ? 'Service Activated' : 'Service Deactivated',
      `${svc.name} (${svc.serviceCode}) marked ${nextState ? 'ACTIVE' : 'INACTIVE'}`
    );
  };

  // 2b. Dedicated Lab Tests CRUD
  const seedDefaultLabTestsForHospital = (hospitalId: string) => {
    if (!hospitalId) return;
    const matchedHosp = getProvisionedHospitalRecord(hospitalId, currentUser?.username, currentUser?.email);
    const lockedCurrencyCode = matchedHosp?.currencyCode || settings.currencyCode || 'INR';
    setLabTests((prev) => {
      const existingCodes = new Set(
        prev
          .filter((lt) => (lt.hospitalId ? lt.hospitalId === hospitalId : hospitalId === 'HOSP-001'))
          .map((lt) => lt.testCode.toLowerCase())
      );
      const defaults = buildDefaultLabTestsForHospital(hospitalId, lockedCurrencyCode).filter(
        (d) => !existingCodes.has(d.testCode.toLowerCase())
      );
      return defaults.length > 0 ? [...prev, ...defaults] : prev;
    });
    try {
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_lab_seeded_${hospitalId}`, '1');
    } catch (e) {}
  };

  const addLabTest = (
    test: Omit<ManagedLabTest, 'id' | 'createdAt' | 'updatedAt' | 'hospitalId' | 'currencyCode'>
  ): ManagedLabTest => {
    const today = new Date().toISOString().slice(0, 10);
    const activeHospId = currentUser?.hospitalId || 'HOSP-001';
    const matchedHosp = getProvisionedHospitalRecord(activeHospId, currentUser?.username, currentUser?.email);
    const lockedCurrencyCode = matchedHosp?.currencyCode || settings.currencyCode || 'INR';
    const tempId = `labcat-${Date.now()}`;
    const cleanCode =
      test.testCode?.trim() ||
      `LAB-${test.name
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase()
        .slice(0, 6)}-${String(labTests.length + 1).padStart(2, '0')}`;

    const newTest: ManagedLabTest = {
      ...test,
      testCode: cleanCode,
      price: Math.max(0, Number(test.price) || 0),
      currencyCode: lockedCurrencyCode,
      hospitalId: activeHospId,
      id: tempId,
      createdAt: today,
      updatedAt: today,
    };

    setLabTests((prev) => [...prev, newTest]);
    try {
      localStorage.setItem(`${STORAGE_KEY_ADMIN}_lab_seeded_${activeHospId}`, '1');
    } catch (e) {}
    addAuditLog(
      'Lab Test Created',
      `Added lab test ${newTest.name} (${newTest.testCode}) [${newTest.category} · ${newTest.sampleType}] at ${lockedCurrencyCode} ${newTest.price}`
    );
    api
      .apiCreateLabTestCatalog(newTest)
      .then((res) => {
        if (res && res.success && res.id) {
          setLabTests((prev) =>
            prev.map((lt) => (lt.id === tempId ? { ...lt, id: String(res.id) } : lt))
          );
        }
      })
      .catch(() => {});
    return newTest;
  };

  const updateLabTest = (id: string, updates: Partial<ManagedLabTest>) => {
    const existing = labTests.find((lt) => lt.id === id && belongsToHospital(lt.hospitalId));
    if (!existing) return;
    const { currencyCode: _ignoredCurr, hospitalId: _ignoredHosp, ...safeUpdates } = updates;
    const nextPrice =
      safeUpdates.price !== undefined ? Math.max(0, Number(safeUpdates.price) || 0) : existing.price;

    setLabTests((prev) =>
      prev.map((lt) =>
        lt.id === id && belongsToHospital(lt.hospitalId)
          ? {
              ...lt,
              ...safeUpdates,
              price: nextPrice,
              updatedAt: new Date().toISOString().slice(0, 10),
            }
          : lt
      )
    );
    addAuditLog(
      'Lab Test Updated',
      `Updated lab test "${safeUpdates.name || existing.name}" (${existing.testCode})`
    );
    api
      .apiUpdateLabTestCatalog({
        id,
        testCode: existing.testCode,
        hospitalId: existing.hospitalId || currentUser?.hospitalId || 'HOSP-001',
        ...safeUpdates,
        price: nextPrice,
      })
      .catch(() => {});
  };

  const deleteLabTest = (id: string) => {
    const existing = labTests.find((lt) => lt.id === id && belongsToHospital(lt.hospitalId));
    if (!existing) return;
    const activeHospId = existing.hospitalId || currentUser?.hospitalId || 'HOSP-001';
    setLabTests((prev) =>
      prev.filter((lt) => !(lt.id === id && belongsToHospital(lt.hospitalId)))
    );
    addAuditLog(
      'Lab Test Deleted',
      `Removed lab test "${existing.name}" (${existing.testCode}) from catalogue`
    );
    api
      .apiDeleteLabTestCatalog({
        id,
        testCode: existing.testCode,
        hospitalId: activeHospId,
      })
      .catch(() => {});
  };

  const toggleLabTestStatus = (id: string) => {
    const existing = labTests.find((lt) => lt.id === id && belongsToHospital(lt.hospitalId));
    if (!existing) return;
    const nextState = !existing.isActive;
    updateLabTest(id, { isActive: nextState });
    addAuditLog(
      nextState ? 'Lab Test Activated' : 'Lab Test Deactivated',
      `Lab test "${existing.name}" marked ${nextState ? 'ACTIVE' : 'INACTIVE'}`
    );
  };

  // 3. Pricing Engine: Versioned Price Publication
  const publishPriceVersion = (
    serviceId: string,
    newPrice: number,
    effectiveFrom: string,
    changeReason: string,
    effectiveTo?: string | null
  ) => {
    const service = services.find((s) => s.id === serviceId && belongsToHospital(s.hospitalId));
    if (!service) {
      return { success: false, error: 'Service not found in catalogue' };
    }

    if (!changeReason || changeReason.trim().length < 5) {
      return { success: false, error: 'Mandatory clinical justification or change reason is required (min 5 characters)' };
    }

    const oldPrice = service.currentPrice;
    const actor = currentUser?.name || 'Master Administrator';

    // 1. Supersede any currently active price versions for this service
    setPriceVersions((prev) =>
      prev.map((pv) => {
        if (pv.serviceId === serviceId && pv.status === 'Active') {
          return {
            ...pv,
            status: 'Superseded',
            effectiveTo: effectiveFrom,
          };
        }
        return pv;
      })
    );

    // 2. Insert new active price version (strictly tagged with hospitalId)
    const activeHospId = currentUser?.hospitalId || service.hospitalId || 'HOSP-001';
    const newVersion: ServicePriceVersion = {
      id: `pv-${Date.now()}`,
      serviceId,
      serviceCode: service.serviceCode,
      serviceName: service.name,
      priceAmount: newPrice,
      currencyCode: service.currencyCode,
      effectiveFrom,
      effectiveTo: effectiveTo || null,
      status: 'Active',
      createdBy: actor,
      changeReason,
      hospitalId: activeHospId,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };

    setPriceVersions((prev) => [newVersion, ...prev]);

    // 3. Update current price on service
    setServices((prev) =>
      prev.map((s) =>
        s.id === serviceId && belongsToHospital(s.hospitalId)
          ? {
              ...s,
              currentPrice: newPrice,
              updatedBy: actor,
              updatedAt: new Date().toISOString().slice(0, 10),
            }
          : s
      )
    );

    // 4. Audit Log
    addAuditLog(
      'Price Published',
      `Published new price for ${service.name} (${service.serviceCode}): Changed from ${service.currencyCode} ${oldPrice} to ${service.currencyCode} ${newPrice}. Reason: ${changeReason}`
    );

    api
      .apiPublishPrice({
        serviceId: service.id,
        priceAmount: newPrice,
        effectiveFrom,
        effectiveTo,
        changeReason,
        createdBy: actor,
        currencyCode: service.currencyCode,
      })
      .catch(() => {});

    return { success: true, version: newVersion };
  };

  const getPriceHistoryForService = (serviceId: string) => {
    return priceVersions.filter((pv) => pv.serviceId === serviceId && belongsToHospital(pv.hospitalId));
  };

  // 4. Staff Profiles operations
  const addStaffProfile = (profile: Omit<StaffProfile, 'id' | 'createdAt' | 'updatedAt'>): StaffProfile => {
    const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
    const newProfile: StaffProfile = {
      ...profile,
      hospitalId: profile.hospitalId || currentHospitalId,
      id: `staff-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setStaffProfiles((prev) => [...prev, newProfile]);
    addAuditLog('Staff Profile Created', `Created staff record for ${newProfile.fullName} (${newProfile.employeeCode})`);
    return newProfile;
  };

  const updateStaffProfile = (id: string, updates: Partial<StaffProfile>) => {
    setStaffProfiles((prev) =>
      prev.map((sp) =>
        sp.id === id && belongsToHospital(sp.hospitalId)
          ? { ...sp, ...updates, updatedAt: new Date().toISOString().slice(0, 10) }
          : sp
      )
    );
    addAuditLog('Staff Profile Updated', `Updated staff details for ID: ${id}`);
  };

  // 5. Doctor Profiles operations
  const addDoctorProfile = (profile: Omit<DoctorProfile, 'id' | 'createdAt'>): DoctorProfile => {
    const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
    const newDoc: DoctorProfile = {
      ...profile,
      hospitalId: profile.hospitalId || currentHospitalId,
      id: `doc-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setDoctorProfiles((prev) => [...prev, newDoc]);
    addAuditLog('Doctor Profile Created', `Added doctor ${newDoc.name} (${newDoc.specialization}) in ${newDoc.department}`);
    return newDoc;
  };

  const updateDoctorProfile = (id: string, updates: Partial<DoctorProfile>) => {
    setDoctorProfiles((prev) =>
      prev.map((dp) => (dp.id === id && belongsToHospital(dp.hospitalId) ? { ...dp, ...updates } : dp))
    );
    addAuditLog('Doctor Profile Updated', `Updated clinical profile for doctor ID: ${id}`);
  };

  // 6. Custom Roles & Permissions (custom roles strictly scoped per hospital)
  const createCustomRole = (role: Omit<CustomRole, 'id' | 'createdAt'>): CustomRole => {
    const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
    const newRole: CustomRole = {
      ...role,
      hospitalId: role.hospitalId || currentHospitalId,
      id: `role-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setRoles((prev) => [...prev, newRole]);
    addAuditLog('Role Created', `Created custom security role: ${newRole.displayName} (${newRole.name})`);
    return newRole;
  };

  const updateRolePermissions = (roleId: string, permissions: string[]) => {
    const activeHospId = currentUser?.hospitalId || 'HOSP-001';
    setRoles((prev) => {
      const existing = prev.find((r) => r.id === roleId);
      if (!existing) return prev;
      if (existing.isSystemRole && !existing.hospitalId) {
        const scopedRoleId = `${existing.id}__${activeHospId}`;
        const hasOverride = prev.some((r) => r.id === scopedRoleId);
        if (hasOverride) {
          return prev.map((r) => (r.id === scopedRoleId ? { ...r, permissions } : r));
        }
        return [
          ...prev,
          { ...existing, id: scopedRoleId, hospitalId: activeHospId, permissions },
        ];
      }
      return prev.map((r) =>
        r.id === roleId && belongsToHospital(r.hospitalId) ? { ...r, permissions } : r
      );
    });
    const r = roles.find((r) => r.id === roleId);
    addAuditLog('Role Permissions Updated', `Updated permission matrix for role ${r?.displayName || roleId}`);
  };

  // 7. Login Events with Multi-Tenant Scoping & Super Admin Exclusion
  const recordLoginEvent = (
    identifier: string,
    eventType: LoginEvent['eventType'],
    options?: { userId?: string; userName?: string; role?: string; failureReason?: string; hospitalId?: string }
  ) => {
    // If Super Admin, never log into hospital loginEvents
    if (options?.role === 'Super Admin' || identifier.toLowerCase() === 'superadmin') {
      return;
    }

    const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
    const hospId = options?.hospitalId || currentHospitalId;

    const newEvent: LoginEvent = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      identifierSubmitted: identifier,
      eventType,
      userId: options?.userId,
      userName: options?.userName || identifier,
      role: options?.role || 'Staff',
      failureReasonCode: options?.failureReason,
      hospitalId: hospId,
      occurredAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      ipAddress: '127.0.0.1 (Workstation)',
      userAgent: navigator.userAgent.slice(0, 75),
    };

    setLoginEvents((prev) => [newEvent, ...prev.slice(0, 199)]);
    api.apiLogLoginEvent(newEvent).catch(() => {});
  };

  // 8. Hospital Settings (Currency locked to Super Admin provisioning for Business Admins; scoped per hospitalId)
  const updateSettings = (newSettings: Partial<HospitalSettings>) => {
    const targetHospId = newSettings.hospitalId || currentUser?.hospitalId || settings.hospitalId || 'HOSP-001';
    const isSuperAdminActor = currentUser?.role === 'Super Admin';
    const matchedHosp = getProvisionedHospitalRecord(targetHospId, currentUser?.username, currentUser?.email);

    if (isSuperAdminActor && newSettings.hospitalId) {
      const existingForHosp = loadSettingsForHospital(targetHospId);
      const updatedForHosp: HospitalSettings = {
        ...existingForHosp,
        ...newSettings,
        hospitalId: targetHospId,
        updatedBy: currentUser?.name || 'Super Admin',
        updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      };
      try {
        localStorage.setItem(getHospitalSettingsKey(targetHospId), JSON.stringify(updatedForHosp));
      } catch (e) {}
      if (settings.hospitalId === targetHospId) {
        setSettings(updatedForHosp);
      }
      return;
    }

    setSettings((prev) => {
      const { currencyCode: _lockedCode, currencySymbol: _lockedSymbol, hospitalId: _lockedHospId, ...allowedUpdates } = newSettings;
      const lockedCode = matchedHosp?.currencyCode || prev.currencyCode || 'INR';
      const lockedSymbol = matchedHosp?.currencySymbol || prev.currencySymbol || '₹';

      const updated: HospitalSettings = {
        ...prev,
        ...allowedUpdates,
        hospitalId: targetHospId,
        currencyCode: lockedCode,
        currencySymbol: lockedSymbol,
        updatedBy: currentUser?.name || 'Administrator',
        updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      };
      try {
        localStorage.setItem(getHospitalSettingsKey(targetHospId), JSON.stringify(updated));
      } catch (e) {}
      api.apiSaveHospitalSettings(updated, currentUser?.name || 'Admin', targetHospId).catch(() => {});
      return updated;
    });
    addAuditLog('Settings Updated', 'Updated hospital operational profile and system configuration defaults');
  };

  // Strict Multi-Tenant Scoping for Admin Views
  const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const isSuperAdmin = !currentUser || currentUser.role === 'Super Admin';

  const scopedDepartments = isSuperAdmin
    ? []
    : departments.filter((d) => {
        if (!d.hospitalId) return currentHospitalId === 'HOSP-001';
        return d.hospitalId === currentHospitalId;
      });

  const scopedServices = isSuperAdmin
    ? []
    : services.filter((s) => {
        if (!s.hospitalId) return currentHospitalId === 'HOSP-001';
        return s.hospitalId === currentHospitalId;
      });

  const scopedLabTests = isSuperAdmin
    ? []
    : labTests.filter((lt) => {
        if (!lt.hospitalId) return currentHospitalId === 'HOSP-001';
        return lt.hospitalId === currentHospitalId;
      });

  const scopedPriceVersions = isSuperAdmin
    ? []
    : priceVersions.filter((p) => {
        if (!p.hospitalId) return currentHospitalId === 'HOSP-001';
        return p.hospitalId === currentHospitalId;
      });

  const scopedStaffProfiles = isSuperAdmin
    ? []
    : staffProfiles.filter((s) => {
        if (!s.hospitalId) return currentHospitalId === 'HOSP-001';
        return s.hospitalId === currentHospitalId;
      });

  const scopedDoctorProfiles = isSuperAdmin
    ? []
    : doctorProfiles.filter((d) => {
        if (!d.hospitalId) return currentHospitalId === 'HOSP-001';
        return d.hospitalId === currentHospitalId;
      });

  const scopedRoles = isSuperAdmin
    ? []
    : (() => {
        const overridesByName = new Map(
          roles
            .filter((r) => r.isSystemRole && r.hospitalId === currentHospitalId)
            .map((r) => [r.name, r])
        );
        return roles
          .filter((r) => {
            if (r.isSystemRole && !r.hospitalId) return true;
            if (r.isSystemRole && r.hospitalId) return false;
            if (!r.hospitalId) return currentHospitalId === 'HOSP-001';
            return r.hospitalId === currentHospitalId;
          })
          .map((r) => (r.isSystemRole && !r.hospitalId ? overridesByName.get(r.name) || r : r));
      })();

  const scopedLoginEvents = isSuperAdmin
    ? []
    : loginEvents.filter((evt) => {
        // STRICT PRIVACY:
        // 1. Never show any Super Admin login/logout events to hospital users
        if (
          evt.role === 'Super Admin' ||
          evt.identifierSubmitted.toLowerCase() === 'superadmin' ||
          (evt.userName && evt.userName.toLowerCase().includes('super'))
        ) {
          return false;
        }
        // 2. Only show events belonging to this specific hospital
        if (evt.hospitalId && evt.hospitalId !== currentHospitalId) {
          return false;
        }
        if (!evt.hospitalId && currentHospitalId !== 'HOSP-001') {
          return false;
        }
        return true;
      });

  return (
    <AdminContext.Provider
      value={{
        departments: scopedDepartments,
        addDepartment,
        updateDepartment,
        toggleDepartmentStatus,
        seedDefaultDepartmentsForHospital,
        categories,
        services: scopedServices,
        addService,
        updateService,
        toggleServiceStatus,
        labTests: scopedLabTests,
        addLabTest,
        updateLabTest,
        deleteLabTest,
        toggleLabTestStatus,
        seedDefaultLabTestsForHospital,
        priceVersions: scopedPriceVersions,
        publishPriceVersion,
        getPriceHistoryForService,
        staffProfiles: scopedStaffProfiles,
        addStaffProfile,
        updateStaffProfile,
        doctorProfiles: scopedDoctorProfiles,
        addDoctorProfile,
        updateDoctorProfile,
        roles: scopedRoles,
        createCustomRole,
        updateRolePermissions,
        loginEvents: scopedLoginEvents,
        recordLoginEvent,
        settings,
        updateSettings,
        syncWithBackend,
        isSyncing,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
};
