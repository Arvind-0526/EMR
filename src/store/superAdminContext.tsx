import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  HospitalInstance,
  HospitalProvisioningPayload,
  SuperAdminAuditLog,
} from '../types/superAdmin';
import { useAuth } from './authContext';
import { useAdmin } from './adminContext';
import * as api from '../services/api';
import { DEFAULT_HOSPITAL_DEPARTMENTS } from '../data/defaultDepartments';

interface ActionResult {
  success: boolean;
  error?: string;
}

interface SuperAdminContextType {
  hospitals: HospitalInstance[];
  auditLogs: SuperAdminAuditLog[];
  isLoadingHospitals: boolean;
  selectedHospitalId: string | null;
  setSelectedHospitalId: (id: string | null) => void;
  selectedHospital: HospitalInstance | undefined;

  // Actions
  refreshHospitalsFromBackend: () => Promise<HospitalInstance[]>;
  provisionHospital: (
    payload: HospitalProvisioningPayload
  ) => Promise<{ success: boolean; error?: string; hospital?: HospitalInstance }>;
  suspendHospital: (hospitalId: string, reason?: string) => Promise<ActionResult>;
  activateHospital: (hospitalId: string) => Promise<ActionResult>;
  deactivateHospital: (hospitalId: string) => Promise<ActionResult>;
  deleteHospital: (hospitalId: string) => Promise<ActionResult>;
  resetHospitalAdminPassword: (hospitalId: string, newPassword: string) => Promise<ActionResult>;
  updateHospitalDetails: (hospitalId: string, updates: Partial<HospitalInstance>) => Promise<ActionResult>;
  checkHospitalStatusForLogin: (usernameOrEmail: string) => { allowed: boolean; hospitalName?: string; status?: string };
  factoryResetPlatform: () => void;
  addSuperAdminAudit: (
    action: SuperAdminAuditLog['action'],
    hospitalId: string,
    hospitalName: string,
    details: string,
    status?: 'SUCCESS' | 'FAILED'
  ) => void;
}

const SuperAdminContext = createContext<SuperAdminContextType | undefined>(undefined);

const STORAGE_KEY_SUPER_HOSPITALS = 'pulse_emr_super_admin_hospitals_v5';
const STORAGE_KEY_SUPER_LOGS = 'pulse_emr_super_admin_logs_v5';
export const STORAGE_KEY_DELETED_HOSPITALS = 'pulse_emr_deleted_hospitals_v5';
export const STORAGE_KEY_DELETED_USERNAMES = 'pulse_emr_deleted_usernames_v5';

export const getDeletedHospitalIds = (): Set<string> => {
  if (api.API_BASE_URL) return new Set<string>();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_HOSPITALS);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch (e) {}
  return new Set<string>();
};

export const getDeletedUsernames = (): Set<string> => {
  if (api.API_BASE_URL) return new Set<string>();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_USERNAMES);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr.map((s: string) => s.toLowerCase()));
    }
  } catch (e) {}
  return new Set<string>();
};

const INITIAL_HOSPITALS: HospitalInstance[] = [];
const INITIAL_SUPER_LOGS: SuperAdminAuditLog[] = [];

export const SuperAdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    users,
    addUser,
    updateUser,
    deactivateUser,
    activateUser,
    deleteUsersForHospital,
    refreshUsersFromBackend,
  } = useAuth();
  const { updateSettings, seedDefaultDepartmentsForHospital } = useAdmin();

  // Purge legacy v1 super admin cache keys on mount
  useEffect(() => {
    try {
      localStorage.removeItem('pulse_emr_super_admin_hospitals_v1');
      localStorage.removeItem('pulse_emr_super_admin_logs_v1');
      localStorage.removeItem('pulse_emr_deleted_hospitals_v1');
      localStorage.removeItem('pulse_emr_deleted_usernames_v1');
      // In MySQL hosted mode, clear stale browser-only hospital caches so MySQL is the sole source of truth
      if (api.API_BASE_URL) {
        localStorage.removeItem(STORAGE_KEY_SUPER_HOSPITALS);
        localStorage.removeItem(STORAGE_KEY_DELETED_HOSPITALS);
        localStorage.removeItem(STORAGE_KEY_DELETED_USERNAMES);
      }
    } catch (e) {}
  }, []);

  const [hospitals, setHospitals] = useState<HospitalInstance[]>(() => {
    // Hosted MySQL mode: never bootstrap hospitals from browser localStorage
    if (api.API_BASE_URL) {
      return INITIAL_HOSPITALS;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SUPER_HOSPITALS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return INITIAL_HOSPITALS;
  });

  const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLog[]>(() => {
    if (api.API_BASE_URL) {
      return INITIAL_SUPER_LOGS;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SUPER_LOGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return INITIAL_SUPER_LOGS;
  });

  const [isLoadingHospitals, setIsLoadingHospitals] = useState<boolean>(Boolean(api.API_BASE_URL));
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);

  // Fetch authoritative hospital_instances (+ auditLogs for Super Admin) from MySQL
  const refreshHospitalsFromBackend = useCallback(async (): Promise<HospitalInstance[]> => {
    if (!api.API_BASE_URL) {
      return hospitals;
    }
    setIsLoadingHospitals(true);
    try {
      const res = await api.apiGetHospitals();
      if (res && res.success && Array.isArray(res.hospitals)) {
        setHospitals(res.hospitals);
        if (Array.isArray(res.auditLogs)) {
          setAuditLogs(res.auditLogs);
        }
        return res.hospitals;
      }
    } catch (err) {
      console.warn('[MySQL Sync] Failed loading hospital instances:', err);
    } finally {
      setIsLoadingHospitals(false);
    }
    return [];
  }, []);

  // Load from MySQL on mount, when authenticated user changes, and when browser tab regains focus
  useEffect(() => {
    if (!api.API_BASE_URL) return;

    refreshHospitalsFromBackend();

    const handleHospitalsSynced = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && Array.isArray(detail.hospitals)) {
        setHospitals(detail.hospitals);
      }
      if (detail && Array.isArray(detail.auditLogs)) {
        setAuditLogs(detail.auditLogs);
      }
    };

    const handleHospitalHydrated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.hospital) {
        setHospitals((prev) => {
          const exists = prev.some((h) => h.id === detail.hospital.id);
          return exists
            ? prev.map((h) => (h.id === detail.hospital.id ? detail.hospital : h))
            : [...prev, detail.hospital];
        });
      }
    };

    const handleFocus = () => {
      refreshHospitalsFromBackend();
    };

    window.addEventListener('pulse-emr-hospitals-synced', handleHospitalsSynced);
    window.addEventListener('pulse-emr-hospital-hydrated', handleHospitalHydrated);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('pulse-emr-hospitals-synced', handleHospitalsSynced);
      window.removeEventListener('pulse-emr-hospital-hydrated', handleHospitalHydrated);
      window.removeEventListener('focus', handleFocus);
    };
  }, [currentUser?.id, currentUser?.role, refreshHospitalsFromBackend]);

  // Persist to localStorage ONLY in standalone local preview mode (never in MySQL hosted mode)
  useEffect(() => {
    if (api.API_BASE_URL) return;
    try {
      localStorage.setItem(STORAGE_KEY_SUPER_HOSPITALS, JSON.stringify(hospitals));
      localStorage.setItem(STORAGE_KEY_SUPER_LOGS, JSON.stringify(auditLogs));
    } catch (e) {
      console.warn('Failed saving Super Admin state to localStorage', e);
    }
  }, [hospitals, auditLogs]);

  const selectedHospital = hospitals.find((h) => h.id === selectedHospitalId);

  const addAudit = (
    action: SuperAdminAuditLog['action'],
    hospitalId: string,
    hospitalName: string,
    details: string,
    status: 'SUCCESS' | 'FAILED' = 'SUCCESS'
  ) => {
    const entry: SuperAdminAuditLog = {
      id: `slog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      actor: 'Global Super Admin',
      action,
      hospitalId,
      hospitalName,
      details,
      status,
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  // 1. Provision New Hospital (Atomic MySQL persistence when API_BASE_URL is configured)
  const provisionHospital = async (
    payload: HospitalProvisioningPayload
  ): Promise<{ success: boolean; error?: string; hospital?: HospitalInstance }> => {
    // HOSTED MYSQL MODE: Insert directly into MySQL hospital_instances + users + user_roles + hospital_settings
    if (api.API_BASE_URL) {
      const res = await api.apiProvisionHospital(payload);
      if (!res || !res.success || !res.hospital) {
        return {
          success: false,
          error: res?.error || 'Failed to save hospital business in MySQL database.',
        };
      }

      const createdHospital: HospitalInstance = res.hospital;
      setHospitals((prev) => {
        const exists = prev.some((h) => h.id === createdHospital.id);
        return exists
          ? prev.map((h) => (h.id === createdHospital.id ? createdHospital : h))
          : [...prev, createdHospital];
      });

      if (res.auditLog) {
        setAuditLogs((prev) => [res.auditLog, ...prev]);
      }

      // Sync authoritative users list from MySQL (do NOT call addUser() again — prevents duplicates!)
      await refreshUsersFromBackend();

      return { success: true, hospital: createdHospital };
    }

    // STANDALONE LOCAL PREVIEW MODE (no backend API configured)
    const term = payload.adminUsername.trim().toLowerCase();
    const emailTerm = payload.adminEmail.trim().toLowerCase();

    if (
      hospitals.some(
        (h) => h.adminUsername.toLowerCase() === term || h.adminEmail.toLowerCase() === emailTerm
      )
    ) {
      return {
        success: false,
        error: `An administrator account with username "${payload.adminUsername}" or email "${payload.adminEmail}" already exists.`,
      };
    }

    const maxIdNum = hospitals.reduce((max, h) => {
      const num = parseInt((h.id || '').replace(/\D/g, ''), 10) || 0;
      return num > max ? num : max;
    }, 0);
    const nextIndex = maxIdNum + 1;
    const hospitalId = `HOSP-${String(nextIndex).padStart(3, '0')}`;
    const cityPrefix = (payload.city.replace(/[^a-zA-Z]/g, '').slice(0, 3) || 'HSP').toUpperCase();
    const hospitalCode = `${cityPrefix}-${String(nextIndex).padStart(2, '0')}`;
    const now = new Date().toISOString().replace('T', ' ').slice(0, 16);

    try {
      const delUserSet = getDeletedUsernames();
      delUserSet.delete(term);
      delUserSet.delete(emailTerm);
      localStorage.setItem(STORAGE_KEY_DELETED_USERNAMES, JSON.stringify(Array.from(delUserSet)));

      const delHospSet = getDeletedHospitalIds();
      delHospSet.delete(hospitalId);
      localStorage.setItem(STORAGE_KEY_DELETED_HOSPITALS, JSON.stringify(Array.from(delHospSet)));
    } catch (e) {}

    const newInstance: HospitalInstance = {
      id: hospitalId,
      hospitalCode,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,

      adminName: payload.adminName.trim(),
      adminUsername: payload.adminUsername.trim(),
      adminEmail: payload.adminEmail.trim(),
      adminPassword: payload.adminPassword,
      adminPhone: payload.adminPhone.trim(),

      hospitalName: payload.hospitalName.trim(),
      hospitalTagline: payload.hospitalTagline.trim(),
      registrationNumber: payload.registrationNumber.trim(),
      taxNumber: payload.taxNumber.trim(),
      accreditations: payload.accreditations,

      address: payload.address.trim(),
      city: payload.city.trim(),
      state: payload.state.trim(),
      postalCode: payload.postalCode.trim(),
      country: payload.country.trim(),
      contactPhone: payload.contactPhone.trim(),
      emergencyPhone: payload.emergencyPhone.trim(),
      officialEmail: payload.officialEmail.trim(),

      currencyCode: payload.currencyCode,
      currencySymbol: payload.currencySymbol,
      timezone: payload.timezone,
      invoicePrefix: payload.invoicePrefix.trim(),
      consultationGracePeriodDays: Number(payload.consultationGracePeriodDays) || 7,

      activeDepartmentsCount: DEFAULT_HOSPITAL_DEPARTMENTS.length,
      activeStaffCount: 1,
      lastActive: 'Just provisioned',
    };

    const nextHospitals = [...hospitals, newInstance];
    setHospitals(nextHospitals);
    try {
      localStorage.setItem(STORAGE_KEY_SUPER_HOSPITALS, JSON.stringify(nextHospitals));
    } catch (e) {}

    // Pre-populate all standard Hospital Departments for the newly created business
    seedDefaultDepartmentsForHospital(hospitalId);

    await addUser({
      id: `USR-${hospitalId}-ADM`,
      name: payload.adminName.trim(),
      username: payload.adminUsername.trim(),
      email: payload.adminEmail.trim(),
      password: payload.adminPassword,
      role: 'Admin',
      department: 'Executive Operations',
      employeeId: `EMP-${hospitalCode}-001`,
      phone: payload.adminPhone.trim(),
      status: 'ACTIVE',
      hospitalId,
    });

    addAudit(
      'PROVISION_HOSPITAL',
      hospitalId,
      newInstance.hospitalName,
      `Successfully provisioned new hospital instance with administrator ${newInstance.adminUsername} (${newInstance.adminEmail}). Operational defaults: ${newInstance.currencyCode} (${newInstance.currencySymbol}), ${newInstance.city}, ${newInstance.country}.`
    );

    return { success: true, hospital: newInstance };
  };

  // 2. Suspend Hospital
  const suspendHospital = async (
    hospitalId: string,
    reason = 'Administrative review by Global Super Administration'
  ): Promise<ActionResult> => {
    const hosp = hospitals.find((h) => h.id === hospitalId);
    if (!hosp) return { success: false, error: 'Hospital not found.' };

    if (api.API_BASE_URL) {
      const res = await api.apiUpdateHospitalStatus(hospitalId, 'SUSPENDED', reason);
      if (!res || !res.success) {
        return { success: false, error: res?.error || 'Failed to suspend hospital in MySQL.' };
      }
      setHospitals((prev) =>
        prev.map((h) =>
          h.id === hospitalId ? { ...h, status: 'SUSPENDED', updatedAt: new Date().toISOString().slice(0, 16) } : h
        )
      );
      if (res.auditLog) setAuditLogs((prev) => [res.auditLog, ...prev]);
      await refreshUsersFromBackend();
      return { success: true };
    }

    setHospitals((prev) =>
      prev.map((h) =>
        h.id === hospitalId ? { ...h, status: 'SUSPENDED', updatedAt: new Date().toISOString().slice(0, 16) } : h
      )
    );

    users
      .filter((u) => u.hospitalId === hospitalId || u.username.toLowerCase() === hosp.adminUsername.toLowerCase())
      .forEach((u) => deactivateUser(u.id));

    addAudit('SUSPEND_HOSPITAL', hospitalId, hosp.hospitalName, `Hospital instance suspended. Reason: ${reason}`);
    return { success: true };
  };

  // 3. Activate Hospital
  const activateHospital = async (hospitalId: string): Promise<ActionResult> => {
    const hosp = hospitals.find((h) => h.id === hospitalId);
    if (!hosp) return { success: false, error: 'Hospital not found.' };

    if (api.API_BASE_URL) {
      const res = await api.apiUpdateHospitalStatus(hospitalId, 'ACTIVE', 'Reactivated by Global Super Admin');
      if (!res || !res.success) {
        return { success: false, error: res?.error || 'Failed to activate hospital in MySQL.' };
      }
      setHospitals((prev) =>
        prev.map((h) =>
          h.id === hospitalId ? { ...h, status: 'ACTIVE', updatedAt: new Date().toISOString().slice(0, 16) } : h
        )
      );
      if (res.auditLog) setAuditLogs((prev) => [res.auditLog, ...prev]);
      await refreshUsersFromBackend();
      return { success: true };
    }

    setHospitals((prev) =>
      prev.map((h) =>
        h.id === hospitalId ? { ...h, status: 'ACTIVE', updatedAt: new Date().toISOString().slice(0, 16) } : h
      )
    );

    users
      .filter((u) => u.hospitalId === hospitalId || u.username.toLowerCase() === hosp.adminUsername.toLowerCase())
      .forEach((u) => activateUser(u.id));

    addAudit('ACTIVATE_HOSPITAL', hospitalId, hosp.hospitalName, 'Hospital instance reactivated to ACTIVE status.');
    return { success: true };
  };

  // 4. Deactivate Hospital
  const deactivateHospital = async (hospitalId: string): Promise<ActionResult> => {
    const hosp = hospitals.find((h) => h.id === hospitalId);
    if (!hosp) return { success: false, error: 'Hospital not found.' };

    if (api.API_BASE_URL) {
      const res = await api.apiUpdateHospitalStatus(hospitalId, 'DEACTIVATED', 'Deactivated by Global Super Admin');
      if (!res || !res.success) {
        return { success: false, error: res?.error || 'Failed to deactivate hospital in MySQL.' };
      }
      setHospitals((prev) =>
        prev.map((h) =>
          h.id === hospitalId ? { ...h, status: 'DEACTIVATED', updatedAt: new Date().toISOString().slice(0, 16) } : h
        )
      );
      if (res.auditLog) setAuditLogs((prev) => [res.auditLog, ...prev]);
      await refreshUsersFromBackend();
      return { success: true };
    }

    setHospitals((prev) =>
      prev.map((h) =>
        h.id === hospitalId ? { ...h, status: 'DEACTIVATED', updatedAt: new Date().toISOString().slice(0, 16) } : h
      )
    );

    users
      .filter((u) => u.hospitalId === hospitalId || u.username.toLowerCase() === hosp.adminUsername.toLowerCase())
      .forEach((u) => deactivateUser(u.id));

    addAudit('DEACTIVATE_HOSPITAL', hospitalId, hosp.hospitalName, 'Hospital instance permanently marked as DEACTIVATED.');
    return { success: true };
  };

  // 5. Delete Hospital
  const deleteHospital = async (hospitalId: string): Promise<ActionResult> => {
    const hosp = hospitals.find((h) => h.id === hospitalId);
    if (!hosp) return { success: false, error: 'Hospital not found.' };

    if (api.API_BASE_URL) {
      const res = await api.apiDeleteHospital(hospitalId);
      if (!res || !res.success) {
        return { success: false, error: res?.error || 'Failed to delete hospital from MySQL.' };
      }
      setHospitals((prev) => prev.filter((h) => h.id !== hospitalId));
      if (selectedHospitalId === hospitalId) setSelectedHospitalId(null);
      if (res.auditLog) setAuditLogs((prev) => [res.auditLog, ...prev]);
      await refreshUsersFromBackend();
      return { success: true };
    }

    try {
      const delHospSet = getDeletedHospitalIds();
      delHospSet.add(hospitalId);
      if (hosp.hospitalCode) delHospSet.add(hosp.hospitalCode);
      localStorage.setItem(STORAGE_KEY_DELETED_HOSPITALS, JSON.stringify(Array.from(delHospSet)));

      const delUserSet = getDeletedUsernames();
      delUserSet.add(hosp.adminUsername.toLowerCase());
      delUserSet.add(hosp.adminEmail.toLowerCase());
      localStorage.setItem(STORAGE_KEY_DELETED_USERNAMES, JSON.stringify(Array.from(delUserSet)));
    } catch (e) {}

    const updatedHospitals = hospitals.filter((h) => h.id !== hospitalId);
    setHospitals(updatedHospitals);
    try {
      localStorage.setItem(STORAGE_KEY_SUPER_HOSPITALS, JSON.stringify(updatedHospitals));
    } catch (e) {}

    if (selectedHospitalId === hospitalId) setSelectedHospitalId(null);

    await deleteUsersForHospital(hospitalId, hosp.adminUsername, hosp.adminEmail);

    addAudit(
      'DELETE_HOSPITAL',
      hospitalId,
      hosp.hospitalName,
      `Deleted hospital instance ${hosp.hospitalName} (${hospitalId}) and permanently purged administrator account ${hosp.adminUsername}.`
    );
    return { success: true };
  };

  // 6. Reset Admin Password
  const resetHospitalAdminPassword = async (
    hospitalId: string,
    newPassword: string
  ): Promise<ActionResult> => {
    const hosp = hospitals.find((h) => h.id === hospitalId);
    if (!hosp) return { success: false, error: 'Hospital not found.' };

    if (api.API_BASE_URL) {
      const res = await api.apiResetHospitalAdminPassword(hospitalId, newPassword);
      if (!res || !res.success) {
        return { success: false, error: res?.error || 'Failed to reset password in MySQL.' };
      }
      if (res.auditLog) setAuditLogs((prev) => [res.auditLog, ...prev]);
      return { success: true };
    }

    setHospitals((prev) =>
      prev.map((h) =>
        h.id === hospitalId ? { ...h, adminPassword: newPassword, updatedAt: new Date().toISOString().slice(0, 16) } : h
      )
    );

    const targetUser = users.find(
      (u) =>
        u.username.toLowerCase() === hosp.adminUsername.toLowerCase() ||
        u.email.toLowerCase() === hosp.adminEmail.toLowerCase()
    );
    if (targetUser) {
      await updateUser(targetUser.id, { password: newPassword });
    }

    addAudit(
      'RESET_ADMIN_PASSWORD',
      hospitalId,
      hosp.hospitalName,
      `Administrator password reset for ${hosp.adminUsername} (${hosp.adminEmail}).`
    );
    return { success: true };
  };

  // 7. Update Hospital Details & Synchronize to Hospital Settings
  const updateHospitalDetails = async (
    hospitalId: string,
    updates: Partial<HospitalInstance>
  ): Promise<ActionResult> => {
    const hosp = hospitals.find((h) => h.id === hospitalId);
    if (!hosp) return { success: false, error: 'Hospital not found.' };

    if (api.API_BASE_URL) {
      const res = await api.apiUpdateHospitalDetails(hospitalId, updates);
      if (!res || !res.success || !res.hospital) {
        return { success: false, error: res?.error || 'Failed to update hospital details in MySQL.' };
      }
      setHospitals((prev) => prev.map((h) => (h.id === hospitalId ? res.hospital : h)));
      if (res.auditLog) setAuditLogs((prev) => [res.auditLog, ...prev]);
      return { success: true };
    }

    const updated: HospitalInstance = {
      ...hosp,
      ...updates,
      updatedAt: new Date().toISOString().slice(0, 16),
    };

    setHospitals((prev) => prev.map((h) => (h.id === hospitalId ? updated : h)));

    updateSettings({
      hospitalId: updated.id,
      hospitalName: updated.hospitalName,
      hospitalTagline: updated.hospitalTagline,
      registrationNumber: updated.registrationNumber,
      taxNumber: updated.taxNumber,
      accreditation: updated.accreditations.join(', '),
      address: updated.address,
      city: updated.city,
      state: updated.state,
      postalCode: updated.postalCode,
      country: updated.country,
      contactPhone: updated.contactPhone,
      emergencyPhone: updated.emergencyPhone,
      contactEmail: updated.officialEmail,
      currencyCode: updated.currencyCode,
      currencySymbol: updated.currencySymbol,
      timezone: updated.timezone,
      invoicePrefix: updated.invoicePrefix,
      consultationGracePeriodDays: updated.consultationGracePeriodDays,
    });

    addAudit(
      'UPDATE_HOSPITAL_DETAILS',
      hospitalId,
      updated.hospitalName,
      `Updated legal entity, location, and operational parameters for ${updated.hospitalName}.`
    );
    return { success: true };
  };

  // 8. Check Hospital Status For Login
  const checkHospitalStatusForLogin = (
    usernameOrEmail: string
  ): { allowed: boolean; hospitalName?: string; status?: string } => {
    const term = usernameOrEmail.trim().toLowerCase();
    if (term === 'superadmin' || term === 'superadmin@nexerawe.com') {
      return { allowed: true };
    }
    const matchedHosp = hospitals.find(
      (h) => h.adminUsername.toLowerCase() === term || h.adminEmail.toLowerCase() === term
    );
    if (matchedHosp) {
      if (matchedHosp.status === 'SUSPENDED') {
        return { allowed: false, hospitalName: matchedHosp.hospitalName, status: 'SUSPENDED' };
      }
      if (matchedHosp.status === 'DEACTIVATED') {
        return { allowed: false, hospitalName: matchedHosp.hospitalName, status: 'DEACTIVATED' };
      }
    }
    return { allowed: true };
  };

  // 9. Full Factory Reset (local preview helper; in MySQL mode reloads from DB)
  const factoryResetPlatform = () => {
    try {
      const superAdminAccount =
        users.find((u) => u.role === 'Super Admin') ||
        (currentUser?.role === 'Super Admin' ? currentUser : null);
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('pulse_emr_')) {
          localStorage.removeItem(key);
        }
      });
      if (!api.API_BASE_URL) {
        localStorage.setItem(STORAGE_KEY_SUPER_HOSPITALS, JSON.stringify([]));
        localStorage.setItem(STORAGE_KEY_SUPER_LOGS, JSON.stringify([]));
      }
      if (superAdminAccount) {
        localStorage.setItem('pulse_emr_clean_users_v5', JSON.stringify([superAdminAccount]));
        localStorage.setItem('pulse_emr_clean_auth_user_v5', JSON.stringify(superAdminAccount));
        localStorage.setItem('pulse_emr_clean_route_v5', '/super-admin/dashboard');
      }
    } catch (e) {}
    setHospitals([]);
    setAuditLogs([]);
    setSelectedHospitalId(null);
    window.location.reload();
  };

  return (
    <SuperAdminContext.Provider
      value={{
        hospitals,
        auditLogs,
        isLoadingHospitals,
        selectedHospitalId,
        setSelectedHospitalId,
        selectedHospital,
        refreshHospitalsFromBackend,
        provisionHospital,
        suspendHospital,
        activateHospital,
        deactivateHospital,
        deleteHospital,
        resetHospitalAdminPassword,
        updateHospitalDetails,
        checkHospitalStatusForLogin,
        factoryResetPlatform,
        addSuperAdminAudit: addAudit,
      }}
    >
      {children}
    </SuperAdminContext.Provider>
  );
};

export const useSuperAdmin = () => {
  const context = useContext(SuperAdminContext);
  if (!context) {
    throw new Error('useSuperAdmin must be used within a SuperAdminProvider');
  }
  return context;
};
