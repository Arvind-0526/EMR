import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  Patient,
  PatientEncounter,
  Doctor,
  UserRole,
  VitalsData,
  AuditLog,
  NotificationItem,
  PrescriptionItem,
  LabOrder,
  FollowUpDetails,
  ReferralDetails,
  DischargeDetails,
  DoctorPrescriptionFavorite,
  PharmacyInventoryItem,
  InventoryImportLog,
  PharmacyMedicineNote,
  PatientStatus,
  AppointmentRecord,
  AppointmentStatus,
  PrintDocType,
  VisitBillingRecord,
  PaymentMethod,
  PaymentTransactionScope,
  VisitPaymentTransaction,
} from '../types/emr';
import { recordPaymentOnBill } from '../utils/consolidatedBilling';
import { INITIAL_PATIENTS, INITIAL_AUDIT_LOGS, INITIAL_NOTIFICATIONS } from '../data/initialData';
import { DOCTORS_DATA } from '../data/doctors';
import * as api from '../services/api';
import { useAuth } from './authContext';
import {
  DEFAULT_HOSPITAL_TIMEZONE,
  formatTime12h,
  getHospitalDateTimeParts,
  getTimezoneShortLabel,
  zonedDateTimeToUtcIso,
  zonedDateTimeToUtcMs,
} from '../utils/timezone';
import {
  applyAppointmentEditWithHistory,
  backfillAppointmentsFromPatients,
  buildAppointmentDueDedupeKey,
  canUserSeeFrontDeskNotifications,
  evaluateDueAppointmentsAndNotifications,
  mapAppointmentStatusToPatientStatus,
  mapPatientStatusToAppointmentStatus,
} from './appointmentSync';
import { deductInventoryForPrescription } from '../utils/prescriptionPricingEngine';
import {
  hasPendingLabOrders,
  isPreConsultationStatus,
  normalizeTimeTo24h,
  resolveDoctorRouteTransition,
  resolveLabUpdateTransition,
  resolvePharmacyDispenseTransition,
} from '../utils/workflowTransitions';

interface EMRContextType {
  patients: Patient[];
  doctors: Doctor[];
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  activeView: string;
  setActiveView: (view: string) => void;
  selectedPatientId: string | null;
  setSelectedPatientId: (id: string | null) => void;
  selectedPatient: Patient | undefined;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  notifications: NotificationItem[];
  appointments: AppointmentRecord[];
  hospitalTimezone: string;
  dueAppointmentAlerts: AppointmentRecord[];
  focusedAppointmentId: string | null;
  setFocusedAppointmentId: (id: string | null) => void;
  dismissAppointmentAlert: (appointmentOrPatientId: string) => void;
  auditLogs: AuditLog[];
  printDoc: { type: PrintDocType; patientId: string } | null;
  setPrintDoc: (doc: { type: PrintDocType; patientId: string } | null) => void;
  backendStatus: 'connected' | 'offline' | 'checking';
  checkBackendStatus: () => Promise<void>;

  // Actions
  registerPatient: (patient: Partial<Patient> & { checkInNow?: boolean; appointmentNotes?: string }) => Patient;
  updatePatientProfile: (patientId: string, updates: Partial<Patient>) => Patient | undefined;
  updatePatientStatus: (patientId: string, status: PatientStatus, note?: string) => void;
  updateAppointment: (
    appointmentId: string,
    updates: {
      appointmentDate?: string;
      appointmentTime?: string;
      timezone?: string;
      doctor?: string;
      department?: string;
      status?: AppointmentStatus;
      priority?: AppointmentRecord['priority'];
      symptoms?: string[];
      notes?: string;
      changeReason?: string;
    }
  ) => AppointmentRecord | undefined;
  updateAppointmentStatus: (appointmentId: string, status: AppointmentStatus, reason?: string) => AppointmentRecord | undefined;
  saveNurseVitals: (patientId: string, vitals: VitalsData, routeToDoctor?: boolean) => void;
  updatePatientHPI: (patientId: string, hpi: string) => void;
  savePatientBilling: (patientId: string, billing: VisitBillingRecord) => void;
  recordPatientPayment: (
    patientId: string,
    billSnapshot: VisitBillingRecord,
    params: {
      scope: PaymentTransactionScope;
      paymentMethod: PaymentMethod;
      amount?: number;
      itemIds?: string[];
      note?: string;
    }
  ) => { updatedBill: VisitBillingRecord; transaction: VisitPaymentTransaction | null } | null;
  checkOutPatient: (patientId: string, options?: { billing?: VisitBillingRecord; reason?: string }) => void;
  findPatientsByPhone: (phone: string) => Patient[];
  findPatientByIdOrNumber: (query: string) => Patient | undefined;
  saveDoctorConsultation: (
    patientId: string,
    data: {
      consultationId?: string;
      doctorId?: string;
      doctor?: string;
      hospitalId?: string;
      draftStatus?: 'DRAFT' | 'SUBMITTED';
      outcomeType?: 'follow_up' | 'referral' | 'discharge';
      chiefComplaint?: string;
      historyOfPresentIllness?: string;
      clinicalExamination?: string;
      diagnoses?: any[];
      doctorNotes?: string;
      treatmentPlan?: string;
      generalAdvice?: string[];
      prescriptions?: PrescriptionItem[];
      labOrders?: LabOrder[];
      followUp?: FollowUpDetails | null;
      referral?: ReferralDetails | null;
      discharge?: DischargeDetails | null;
      pharmacyNote?: PharmacyMedicineNote | null;
    },
    nextRoute?: 'DISCHARGE' | 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'NONE'
  ) => void;
  pharmacyInventory: PharmacyInventoryItem[];
  inventoryImportLogs: InventoryImportLog[];
  syncPharmacyInventoryCsv: (params: {
    filename: string;
    uploadedBy: string;
    snapshotDate: string;
    syncMode?: 'snapshot' | 'merge' | 'add';
    totalRecords: number;
    validRecords: number;
    warningRecords: number;
    rows: Omit<PharmacyInventoryItem, 'id' | 'hospitalId' | 'updatedAt'>[];
  }) => Promise<{ success: boolean; syncedCount: number; logId?: string }>;
  doctorRxFavorites: DoctorPrescriptionFavorite[];
  loadDoctorRxFavorites: (doctorId: string) => DoctorPrescriptionFavorite[];
  saveDoctorRxFavorite: (
    favorite: Omit<DoctorPrescriptionFavorite, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => DoctorPrescriptionFavorite;
  deleteDoctorRxFavorite: (favoriteId: string, doctorId?: string) => void;
  startNewConsultationVisit: (patientId: string, options?: { reason?: string; doctor?: string }) => void;
  getPatientEncounters: (patientId: string) => PatientEncounter[];
  updatePharmacyStatus: (
    patientId: string,
    status: 'Preparing' | 'Ready' | 'Dispensed'
  ) => Promise<{ success: boolean; error?: string }>;
  updateLabOrder: (patientId: string, labOrderId: string, status: 'Sample Collected' | 'Processing' | 'Completed', results?: any[]) => void;
  schedulePatientFollowUp: (patientId: string, followUp: FollowUpDetails) => void;
  dischargePatientSummary: (patientId: string, discharge: DischargeDetails) => void;
  addNotification: (title: string, message: string, type: 'info' | 'success' | 'warning' | 'urgent', linkPatientId?: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  addAuditLog: (action: string, details: string, patientId?: string, patientName?: string) => void;
  resetDemoData: () => void;
  addDoctor: (doc: Doctor) => void;
  updateDoctor: (identifier: string, updates: Partial<Doctor> & { oldName?: string }) => void;

  // Demo Journey Walker
  isDemoJourneyRunning: boolean;
  demoJourneyStep: number;
  startDemoJourney: () => void;
  stopDemoJourney: () => void;
  setDemoJourneyStep: (step: number) => void;
}

let logCounter = 0;
let notifCounter = 0;
let timelineCounter = 0;
const createTimelineId = () => `TL-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${++timelineCounter}`;

const deduplicateById = <T extends { id?: string }>(items: T[]): T[] => {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!item || !item.id) return false;
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
};

const EMRContext = createContext<EMRContextType | undefined>(undefined);

const STORAGE_KEY_PATIENTS = 'pulse_emr_clean_patients_v8';
const STORAGE_KEY_APPOINTMENTS = 'pulse_emr_appointments_v1';
const STORAGE_KEY_DOCTORS = 'pulse_emr_clean_doctors_v5';
const STORAGE_KEY_LOGS = 'pulse_emr_clean_logs_v6';
const STORAGE_KEY_NOTIFS = 'pulse_emr_clean_notifs_v5';
const STORAGE_KEY_NOTIFIED_APPTS = 'pulse_emr_notified_appointments_v1';
const STORAGE_KEY_DISMISSED_APPTS = 'pulse_emr_dismissed_appointments_v1';
const STORAGE_KEY_DOCTOR_RX_FAVORITES = 'pulse_emr_doctor_rx_favorites_v1';
const STORAGE_KEY_PHARMACY_INVENTORY = 'pulse_emr_pharmacy_inventory_v1';
const STORAGE_KEY_INVENTORY_IMPORT_LOGS = 'pulse_emr_inventory_import_logs_v1';
const BROADCAST_CHANNEL_NAME = 'pulse-emr-appointments-sync';

const readHospitalTimezoneFromStorage = (hospitalId: string): string => {
  try {
    const savedSettings = localStorage.getItem(`pulse_emr_admin_v5_settings_${hospitalId}`);
    if (savedSettings) {
      const parsed = JSON.parse(savedSettings);
      if (parsed?.timezone) return String(parsed.timezone);
    }
    const hospJson = localStorage.getItem('pulse_emr_super_admin_hospitals_v5');
    if (hospJson) {
      const list = JSON.parse(hospJson);
      if (Array.isArray(list)) {
        const matched = list.find((h: any) => h.id === hospitalId);
        if (matched?.timezone) return String(matched.timezone);
      }
    }
  } catch {
    // Fallback below
  }
  return DEFAULT_HOSPITAL_TIMEZONE;
};

export const EMRProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    try {
      localStorage.removeItem('pulse_emr_clean_patients_v7');
      localStorage.removeItem('pulse_emr_clean_doctors_v4');
      localStorage.removeItem('pulse_emr_clean_logs_v5');
      localStorage.removeItem('pulse_emr_clean_notifs_v4');
      localStorage.removeItem('pulse_emr_clean_patients_v6');
      localStorage.removeItem('pulse_emr_clean_patients_v4');
      localStorage.removeItem('pulse_emr_fresh_patients_v3');
      localStorage.removeItem('pulse_emr_fresh_doctors_v3');
      localStorage.removeItem('pulse_emr_fresh_logs_v3');
      localStorage.removeItem('pulse_emr_fresh_notifs_v3');
      localStorage.removeItem('pulse_emr_patients_v2');
      localStorage.removeItem('pulse_emr_doctors_v2');
      localStorage.removeItem('pulse_emr_logs_v2');
      localStorage.removeItem('pulse_emr_notifs_v2');
    } catch (e) { }
  }, []);

  const [patients, setPatients] = useState<Patient[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PATIENTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateById(parsed);
      }
    } catch (e) {
      console.error('Failed reading patients from localStorage', e);
    }
    return deduplicateById(INITIAL_PATIENTS);
  });

  const [doctors, setDoctors] = useState<Doctor[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DOCTORS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateById(parsed);
      }
    } catch (e) {
      console.error('Failed reading doctors from localStorage', e);
    }
    return deduplicateById(DOCTORS_DATA);
  });

  const { currentUser, effectiveUser } = useAuth();
  const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const belongsToHospital = (hospId?: string) =>
    hospId ? hospId === currentHospitalId : currentHospitalId === 'HOSP-001';

  const addDoctor = (newDoc: Doctor) => {
    const hospId = newDoc.hospitalId || currentHospitalId;
    const scopedId = newDoc.id
      ? newDoc.id.startsWith(`${hospId}-`)
        ? newDoc.id
        : `${hospId}-${newDoc.id}`
      : `${hospId}-DOC-${Date.now()}`;
    const docWithHosp: Doctor = {
      ...newDoc,
      id: scopedId,
      hospitalId: hospId,
    };
    setDoctors((prev) => {
      const existsInHospital = prev.some((d) => {
        const dHosp = d.hospitalId || 'HOSP-001';
        if (dHosp !== hospId) return false;
        return d.name.toLowerCase() === docWithHosp.name.toLowerCase() || d.id === docWithHosp.id;
      });
      if (existsInHospital) {
        return prev;
      }
      const updated = deduplicateById([...prev, docWithHosp]);
      try {
        localStorage.setItem(STORAGE_KEY_DOCTORS, JSON.stringify(updated));
      } catch (e) { }
      return updated;
    });
    api.apiAddDoctor({ ...docWithHosp, doctorCode: newDoc.id }).catch(() => { });
  };

  const updateDoctor = (identifier: string, updates: Partial<Doctor> & { oldName?: string }) => {
    const { oldName, ...docUpdates } = updates;
    setDoctors((prev) => {
      let matched = false;
      const updated = prev.map((d) => {
        if (!belongsToHospital(d.hospitalId)) return d;
        const isMatch =
          d.id === identifier ||
          d.id === `${currentHospitalId}-${identifier}` ||
          (oldName && d.name.toLowerCase() === oldName.toLowerCase()) ||
          (docUpdates.name && d.name.toLowerCase() === docUpdates.name.toLowerCase());
        if (!isMatch) return d;
        matched = true;
        return { ...d, ...docUpdates };
      });
      if (!matched && docUpdates.name) {
        updated.push({
          id: `${currentHospitalId}-${identifier || `DOC-${Date.now()}`}`,
          name: docUpdates.name,
          department: docUpdates.department || 'General Medicine',
          specialization: docUpdates.specialization || 'Consultant Physician',
          room: docUpdates.room || 'Room 101',
          phone: docUpdates.phone || '',
          status: docUpdates.status || 'Available',
          queueCount: docUpdates.queueCount ?? 0,
          hospitalId: currentHospitalId,
        });
      }
      try {
        localStorage.setItem(STORAGE_KEY_DOCTORS, JSON.stringify(updated));
      } catch (e) { }
      return updated;
    });
    api.apiUpdateDoctor({ id: identifier, oldName, ...docUpdates }).catch(() => { });
  };

  const [currentRole, setCurrentRole] = useState<UserRole>('Front Desk');
  const [activeView, setActiveView] = useState<string>('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [focusedAppointmentId, setFocusedAppointmentId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [printDoc, setPrintDoc] = useState<{ type: 'prescription' | 'labReport' | 'dischargeSummary' | 'tokenSlip' | 'pharmacyNote'; patientId: string } | null>(null);
  const [hospitalTimezone, setHospitalTimezone] = useState<string>(() =>
    readHospitalTimezoneFromStorage(currentHospitalId)
  );

  const [doctorRxFavorites, setDoctorRxFavorites] = useState<DoctorPrescriptionFavorite[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DOCTOR_RX_FAVORITES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateById(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  const [allPharmacyInventory, setAllPharmacyInventory] = useState<PharmacyInventoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PHARMACY_INVENTORY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateById(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  const [allInventoryImportLogs, setAllInventoryImportLogs] = useState<InventoryImportLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_INVENTORY_IMPORT_LOGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateById(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PHARMACY_INVENTORY, JSON.stringify(allPharmacyInventory));
    } catch {
      // Ignore storage write errors
    }
  }, [allPharmacyInventory]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_INVENTORY_IMPORT_LOGS,
        JSON.stringify(allInventoryImportLogs)
      );
    } catch {
      // Ignore storage write errors
    }
  }, [allInventoryImportLogs]);

  useEffect(() => {
    api
      .apiGetPharmacyInventory(currentHospitalId)
      .then((res) => {
        if (res.success && Array.isArray(res.inventory)) {
          setAllPharmacyInventory((prev) => {
            const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
            return deduplicateById([
              ...otherHosp,
              ...res.inventory.map((it: any) => ({ ...it, hospitalId: it.hospitalId || currentHospitalId })),
            ]);
          });
        }
        if (res.success && Array.isArray(res.logs)) {
          setAllInventoryImportLogs((prev) => {
            const otherHosp = prev.filter((log) => !belongsToHospital(log.hospitalId));
            return deduplicateById([
              ...otherHosp,
              ...res.logs.map((l: any) => ({ ...l, hospitalId: l.hospitalId || currentHospitalId })),
            ]);
          });
        }
      })
      .catch(() => { });
  }, [currentHospitalId]);

  const scopedPharmacyInventory = allPharmacyInventory.filter((item) =>
    belongsToHospital(item.hospitalId)
  );
  const scopedInventoryImportLogs = allInventoryImportLogs.filter((log) =>
    belongsToHospital(log.hospitalId)
  );

  const syncPharmacyInventoryCsv = async (params: {
    filename: string;
    uploadedBy: string;
    snapshotDate: string;
    syncMode?: 'snapshot' | 'merge' | 'add';
    totalRecords: number;
    validRecords: number;
    warningRecords: number;
    rows: Omit<PharmacyInventoryItem, 'id' | 'hospitalId' | 'updatedAt'>[];
  }): Promise<{ success: boolean; syncedCount: number; logId?: string }> => {
    const nowIso = new Date().toISOString();
    const localLogId = `INVLOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const syncMode: 'snapshot' | 'merge' | 'add' =
      params.syncMode === 'add' ? 'add' : params.syncMode === 'merge' ? 'merge' : 'snapshot';

    setAllPharmacyInventory((prev) => {
      if (syncMode === 'snapshot') {
        // Full daily snapshot: replace this hospital's inventory with the exact CSV rows & stock values
        const otherHospitalItems = prev.filter((item) => !belongsToHospital(item.hospitalId));
        const existingIdByKey = new Map<string, string>();
        prev.forEach((item) => {
          if (!belongsToHospital(item.hospitalId)) return;
          const k = `${item.medicineCode.trim().toUpperCase()}||${item.batchNumber.trim().toUpperCase()}`;
          existingIdByKey.set(k, item.id);
        });

        const snapshotItems: PharmacyInventoryItem[] = params.rows.map((row) => {
          const key = `${row.medicineCode.trim().toUpperCase()}||${row.batchNumber.trim().toUpperCase()}`;
          return {
            ...row,
            id:
              existingIdByKey.get(key) ||
              `INV-${currentHospitalId}-${row.medicineCode.trim()}-${row.batchNumber.trim()}`,
            hospitalId: currentHospitalId,
            availableStock: Number(row.availableStock),
            updatedAt: nowIso,
          };
        });

        return [...otherHospitalItems, ...snapshotItems];
      }

      // Partial/batch merge ('merge' overwrites exact CSV stock; 'add' increments existing batch stock)
      const next = [...prev];
      const indexByKey = new Map<string, number>();
      next.forEach((item, idx) => {
        if (!belongsToHospital(item.hospitalId)) return;
        const k = `${item.medicineCode.trim().toUpperCase()}||${item.batchNumber.trim().toUpperCase()}`;
        indexByKey.set(k, idx);
      });

      params.rows.forEach((row) => {
        const key = `${row.medicineCode.trim().toUpperCase()}||${row.batchNumber.trim().toUpperCase()}`;
        const existingIdx = indexByKey.get(key);
        const incomingStock = Math.max(0, Number(row.availableStock) || 0);
        const nextStock =
          syncMode === 'add' && existingIdx !== undefined
            ? next[existingIdx].availableStock + incomingStock
            : incomingStock;
        const record: PharmacyInventoryItem = {
          ...row,
          availableStock: nextStock,
          id:
            existingIdx !== undefined
              ? next[existingIdx].id
              : `INV-${currentHospitalId}-${row.medicineCode.trim()}-${row.batchNumber.trim()}`,
          hospitalId: currentHospitalId,
          updatedAt: nowIso,
        };
        if (existingIdx !== undefined) {
          next[existingIdx] = record;
        } else {
          indexByKey.set(key, next.length);
          next.push(record);
        }
      });

      return next;
    });

    const newLog: InventoryImportLog = {
      id: localLogId,
      hospitalId: currentHospitalId,
      uploadedBy: params.uploadedBy,
      uploadedAt: nowIso,
      filename: params.filename,
      snapshotDate: params.snapshotDate,
      totalRecords: params.totalRecords,
      validRecords: params.validRecords,
      warningRecords: params.warningRecords,
    };
    setAllInventoryImportLogs((prev) => [newLog, ...prev]);

    addAuditLog(
      'Pharmacy Stock Import',
      `Synced ${params.validRecords} stock batch(es) (${syncMode === 'snapshot' ? 'exact daily snapshot' : 'batch overwrite'}) from ${params.filename} (snapshot ${params.snapshotDate}).`
    );

    const apiRes = await api
      .apiSyncPharmacyInventory({
        hospitalId: currentHospitalId,
        ...params,
        syncMode,
      })
      .catch(() => ({ success: false }));

    if (apiRes && apiRes.success) {
      const payloadData = apiRes as { inventory?: PharmacyInventoryItem[]; logs?: InventoryImportLog[] };
      if (Array.isArray(payloadData.inventory)) {
        const syncedInv = payloadData.inventory;
        setAllPharmacyInventory((prev) => {
          const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
          return deduplicateById([...otherHosp, ...syncedInv]);
        });
      }
      if (Array.isArray(payloadData.logs)) {
        const syncedLogs = payloadData.logs;
        setAllInventoryImportLogs((prev) => {
          const otherHosp = prev.filter((log) => !belongsToHospital(log.hospitalId));
          return deduplicateById([...otherHosp, ...syncedLogs]);
        });
      }
    }

    return {
      success: true,
      syncedCount: params.rows.length,
      logId: (apiRes as any)?.logId || localLogId,
    };
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DOCTOR_RX_FAVORITES, JSON.stringify(doctorRxFavorites));
    } catch {
      // Ignore storage write errors
    }
  }, [doctorRxFavorites]);

  useEffect(() => {
    const activeDocId = effectiveUser?.id || currentUser?.id;
    if (!activeDocId) return;
    api
      .apiGetDoctorRxFavorites(activeDocId, currentHospitalId)
      .then((res) => {
        if (res.success && Array.isArray(res.favorites)) {
          setDoctorRxFavorites((prev) => {
            const otherDocs = prev.filter(
              (f) => f.doctorId !== activeDocId || (f.hospitalId && f.hospitalId !== currentHospitalId)
            );
            return deduplicateById([...otherDocs, ...res.favorites]);
          });
        }
      })
      .catch(() => { });
  }, [effectiveUser?.id, currentUser?.id, currentHospitalId]);

  const loadDoctorRxFavorites = (doctorId: string): DoctorPrescriptionFavorite[] => {
    return doctorRxFavorites.filter(
      (f) => f.doctorId === doctorId && belongsToHospital(f.hospitalId)
    );
  };

  const saveDoctorRxFavorite = (
    favorite: Omit<DoctorPrescriptionFavorite, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): DoctorPrescriptionFavorite => {
    const nowIso = new Date().toISOString();
    const existing = favorite.id
      ? doctorRxFavorites.find((f) => f.id === favorite.id)
      : undefined;
    const record: DoctorPrescriptionFavorite = {
      id: favorite.id || `RXFAV-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      doctorId: favorite.doctorId,
      doctorName: favorite.doctorName || effectiveUser?.name || currentUser?.name || '',
      hospitalId: favorite.hospitalId || currentHospitalId,
      name: favorite.name.trim(),
      items: favorite.items,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    setDoctorRxFavorites((prev) => {
      const idx = prev.findIndex((f) => f.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [record, ...prev];
    });

    api.apiSaveDoctorRxFavorite(record).catch(() => { });
    return record;
  };

  const deleteDoctorRxFavorite = (favoriteId: string, doctorId?: string) => {
    setDoctorRxFavorites((prev) => prev.filter((f) => f.id !== favoriteId));
    api.apiDeleteDoctorRxFavorite(favoriteId, doctorId).catch(() => { });
  };

  const [appointments, setAppointments] = useState<AppointmentRecord[]>(() => {
    let loaded: AppointmentRecord[] = [];
    try {
      const saved = localStorage.getItem(STORAGE_KEY_APPOINTMENTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) loaded = deduplicateById(parsed);
      }
    } catch (e) {
      console.error('Failed reading appointments from localStorage', e);
    }
    return backfillAppointmentsFromPatients(patients, loaded, readHospitalTimezoneFromStorage(currentHospitalId));
  });

  useEffect(() => {
    setSelectedPatientId(null);
    setFocusedAppointmentId(null);
    setPrintDoc(null);
    setHospitalTimezone(readHospitalTimezoneFromStorage(currentHospitalId));
  }, [currentUser?.id, currentHospitalId]);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LOGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateById(parsed);
      }
    } catch (e) {
      console.error('Failed reading logs from localStorage', e);
    }
    return deduplicateById(INITIAL_AUDIT_LOGS);
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NOTIFS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateById(parsed);
      }
    } catch (e) {
      console.error('Failed reading notifications from localStorage', e);
    }
    return deduplicateById(INITIAL_NOTIFICATIONS);
  });

  // Demo Journey state
  const [isDemoJourneyRunning, setIsDemoJourneyRunning] = useState(false);
  const [demoJourneyStep, setDemoJourneyStep] = useState(0);

  // PHP + MySQL Backend Connection State
  const [backendStatus, setBackendStatus] = useState<'connected' | 'offline' | 'checking'>('checking');

  const checkBackendStatus = async () => {
    try {
      const res = await api.checkBackendHealth();
      if (res && res.success) {
        setBackendStatus('connected');
        let resolvedTz = readHospitalTimezoneFromStorage(currentHospitalId);
        try {
          const setRes = await api.apiGetHospitalSettings(currentHospitalId);
          if (setRes?.success && setRes.settings?.timezone) {
            resolvedTz = String(setRes.settings.timezone);
            setHospitalTimezone(resolvedTz);
          }
        } catch {
          // Non-fatal
        }

        const patRes = await api.apiGetPatients();
        let mergedPatients: Patient[] = patients;
        if (patRes && patRes.success && Array.isArray(patRes.patients) && patRes.patients.length > 0) {
          const normalizedPatients = patRes.patients.map((p: any) => ({
            ...p,
            patientNumber: p.patientNumber || p.patient_number || p.id,
            address: p.address ?? '',
            emergencyContact: p.emergencyContact ?? p.emergency_contact ?? '',
            hospitalId: p.hospitalId || p.hospital_id || currentHospitalId,
          }));
          setPatients((prev) => {
            mergedPatients = deduplicateById([...normalizedPatients, ...prev]);
            return mergedPatients;
          });
        }

        const apptRes = await api.apiGetAppointments(currentHospitalId);
        if (apptRes && apptRes.success && Array.isArray(apptRes.appointments)) {
          setAppointments((prev) =>
            backfillAppointmentsFromPatients(
              mergedPatients,
              deduplicateById([...apptRes.appointments, ...prev]),
              resolvedTz
            )
          );
        }

        const notifRes = await api.apiSyncNotifications(currentHospitalId, currentRole);
        if (notifRes && notifRes.success && Array.isArray(notifRes.notifications)) {
          setNotifications((prev) => {
            const backendNotifs = notifRes.notifications as NotificationItem[];
            const backendByDedupe = new Map<string, NotificationItem>();
            backendNotifs.forEach((bn) => {
              if (bn.dedupeKey) backendByDedupe.set(bn.dedupeKey, bn);
            });
            const filteredLocal = prev.filter(
              (ln) => !ln.dedupeKey || !backendByDedupe.has(ln.dedupeKey)
            );
            return deduplicateById([...backendNotifs, ...filteredLocal]);
          });
        }

        const docRes = await api.apiGetDoctors(currentHospitalId);
        if (docRes && docRes.success && Array.isArray(docRes.doctors) && docRes.doctors.length > 0) {
          const normalizedDocs = docRes.doctors.map((d: any) => ({
            ...d,
            hospitalId: d.hospitalId || d.hospital_id || currentHospitalId,
          }));
          setDoctors((prev) => {
            const merged = deduplicateById([...normalizedDocs, ...prev]);
            try {
              localStorage.setItem(STORAGE_KEY_DOCTORS, JSON.stringify(merged));
            } catch (e) { }
            return merged;
          });
        }
        const logRes = await api.apiGetAuditLogs();
        if (logRes && logRes.success && Array.isArray(logRes.auditLogs) && logRes.auditLogs.length > 0) {
          const normalizedLogs = logRes.auditLogs.map((l: any) => ({
            ...l,
            hospitalId: l.hospitalId || l.hospital_id || currentHospitalId,
          }));
          setAuditLogs((prev) => deduplicateById([...normalizedLogs, ...prev]));
        }
        const invRes = await api.apiGetPharmacyInventory(currentHospitalId);
        if (invRes && invRes.success && Array.isArray(invRes.inventory)) {
          setAllPharmacyInventory((prev) => {
            const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
            return deduplicateById([
              ...otherHosp,
              ...invRes.inventory.map((it: any) => ({
                ...it,
                hospitalId: it.hospitalId || currentHospitalId,
              })),
            ]);
          });
        }
      } else {
        setBackendStatus('offline');
      }
    } catch {
      setBackendStatus('offline');
    }
  };

  useEffect(() => {
    checkBackendStatus();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_DOCTORS && e.newValue) {
        try {
          setDoctors(deduplicateById(JSON.parse(e.newValue)));
        } catch (err) { }
      }
      if (e.key === STORAGE_KEY_PATIENTS && e.newValue) {
        try {
          setPatients(deduplicateById(JSON.parse(e.newValue)));
        } catch (err) { }
      }
      if (e.key === STORAGE_KEY_APPOINTMENTS && e.newValue) {
        try {
          setAppointments(deduplicateById(JSON.parse(e.newValue)));
        } catch (err) { }
      }
      if (e.key === STORAGE_KEY_NOTIFS && e.newValue) {
        try {
          setNotifications(deduplicateById(JSON.parse(e.newValue)));
        } catch (err) { }
      }
      if (e.key === STORAGE_KEY_NOTIFIED_APPTS && e.newValue) {
        try {
          const arr = JSON.parse(e.newValue);
          if (Array.isArray(arr)) setNotifiedApptKeys(arr);
        } catch (err) { }
      }
      if (e.key === STORAGE_KEY_DISMISSED_APPTS && e.newValue) {
        try {
          const arr = JSON.parse(e.newValue);
          if (Array.isArray(arr)) setDismissedApptKeys(arr);
        } catch (err) { }
      }
      if (e.key === STORAGE_KEY_LOGS && e.newValue) {
        try {
          setAuditLogs(deduplicateById(JSON.parse(e.newValue)));
        } catch (err) { }
      }
      if (e.key === STORAGE_KEY_PHARMACY_INVENTORY && e.newValue) {
        try {
          setAllPharmacyInventory(deduplicateById(JSON.parse(e.newValue)));
        } catch (err) { }
      }
      if (e.key?.startsWith('pulse_emr_admin_v5_settings_')) {
        setHospitalTimezone(readHospitalTimezoneFromStorage(currentHospitalId));
      }
    };
    window.addEventListener('storage', handleStorage);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        bc.onmessage = (evt) => {
          const msg = evt.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'APPOINTMENTS_UPDATED' && Array.isArray(msg.appointments)) {
            setAppointments(deduplicateById(msg.appointments));
          } else if (msg.type === 'NOTIFICATIONS_UPDATED' && Array.isArray(msg.notifications)) {
            setNotifications(deduplicateById(msg.notifications));
          }
        };
      } catch {
        bc = null;
      }
    }

    const handleSettingsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.settings?.timezone) {
        setHospitalTimezone(String(detail.settings.timezone));
      }
    };
    const handleHospitalHydrated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.hospital?.timezone) {
        setHospitalTimezone(String(detail.hospital.timezone));
      }
    };
    window.addEventListener('pulse-emr-settings-updated', handleSettingsUpdated);
    window.addEventListener('pulse-emr-hospital-hydrated', handleHospitalHydrated);

    const handleFocus = () => {
      setClockTick(Date.now());
      checkBackendStatus();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setClockTick(Date.now());
        checkBackendStatus();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    const handleExternalAuditLog = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail || !detail.action) return;
      if (detail.role === 'Super Admin' || (detail.user && String(detail.user).toLowerCase().includes('superadmin'))) {
        return;
      }
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const uniqueId = `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${++logCounter}`;
      const newLog: AuditLog = {
        id: uniqueId,
        time: timeStr,
        user: detail.user || 'Staff Member',
        role: detail.role === 'Admin' ? 'Business Admin' : detail.role || 'Staff',
        action: detail.action,
        patientId: detail.patientId,
        patientName: detail.patientName,
        details: detail.details || '',
        hospitalId: detail.hospitalId || 'HOSP-001',
      };
      setAuditLogs((prev) => deduplicateById([newLog, ...prev]));
    };
    window.addEventListener('pulse-emr-audit-log', handleExternalAuditLog);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pulse-emr-settings-updated', handleSettingsUpdated);
      window.removeEventListener('pulse-emr-hospital-hydrated', handleHospitalHydrated);
      window.removeEventListener('pulse-emr-audit-log', handleExternalAuditLog);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Sync state to LocalStorage & BroadcastChannel
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PATIENTS, JSON.stringify(deduplicateById(patients)));
    } catch (e) {
      console.error('Failed writing patients to localStorage', e);
    }
  }, [patients]);

  useEffect(() => {
    const clean = deduplicateById(appointments);
    try {
      localStorage.setItem(STORAGE_KEY_APPOINTMENTS, JSON.stringify(clean));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        ch.postMessage({ type: 'APPOINTMENTS_UPDATED', appointments: clean });
        ch.close();
      }
    } catch (e) {
      console.error('Failed writing appointments to localStorage', e);
    }
  }, [appointments]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(deduplicateById(auditLogs)));
    } catch (e) {
      console.error('Failed writing logs to localStorage', e);
    }
  }, [auditLogs]);

  useEffect(() => {
    try {
      const clean = deduplicateById(notifications);
      localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(clean));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        ch.postMessage({ type: 'NOTIFICATIONS_UPDATED', notifications: clean });
        ch.close();
      }
    } catch (e) {
      console.error('Failed writing notifications to localStorage', e);
    }
  }, [notifications]);

  // Strict Multi-Tenant Isolation & Zero PHI for Super Admin
  const isSuperAdmin = !currentUser || currentUser.role === 'Super Admin';

  const scopedPatients = isSuperAdmin
    ? []
    : patients.filter((p) => belongsToHospital(p.hospitalId));

  const scopedAppointments = isSuperAdmin
    ? []
    : appointments.filter((a) => belongsToHospital(a.hospitalId));

  const scopedDoctors = isSuperAdmin
    ? []
    : doctors.filter((d) => belongsToHospital(d.hospitalId));

  const scopedAuditLogs = isSuperAdmin
    ? []
    : auditLogs.filter((l) => {
      if (
        l.role === 'Super Admin' ||
        (l.user && l.user.toLowerCase().includes('super')) ||
        (l.action && l.action.startsWith('SUPER_ADMIN_'))
      ) {
        return false;
      }
      return belongsToHospital(l.hospitalId);
    });

  const canSeeFrontDeskAlerts = canUserSeeFrontDeskNotifications(currentRole);

  const scopedNotifications = isSuperAdmin
    ? []
    : notifications.filter((n) => {
      if (!belongsToHospital(n.hospitalId)) return false;
      if (n.targetRole === 'Front Desk' && !canSeeFrontDeskAlerts) return false;
      return true;
    });

  const selectedPatient = scopedPatients.find((p) => p.id === selectedPatientId);

  const addAuditLog = (action: string, details: string, patientId?: string, patientName?: string) => {
    if (isSuperAdmin) return;
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const uniqueId = `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${++logCounter}`;
    const normalizedRole =
      currentRole === 'Admin' ? 'Business Admin' : currentRole;
    const newLog: AuditLog = {
      id: uniqueId,
      time: timeStr,
      user:
        currentUser?.name ||
        (currentRole === 'Front Desk'
          ? 'Front Desk Staff'
          : currentRole === 'Nurse'
            ? 'Triage Nurse'
            : currentRole === 'Doctor'
              ? 'Consultant Physician'
              : currentRole === 'Pharmacy'
                ? 'Pharmacist'
                : currentRole === 'Laboratory'
                  ? 'Laboratory Technician'
                  : currentRole === 'Business Manager'
                    ? 'Business Manager'
                    : 'Business Admin'),
      role: normalizedRole,
      action,
      patientId,
      patientName,
      details,
      hospitalId: currentHospitalId,
    };
    setAuditLogs((prev) => deduplicateById([newLog, ...prev]));
  };

  const addNotification = (
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'urgent' = 'info',
    linkPatientId?: string,
    extra?: Partial<NotificationItem>
  ) => {
    if (isSuperAdmin) return;
    const hospParts = getHospitalDateTimeParts(Date.now(), hospitalTimezone);
    const uniqueId = `NOTIF-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${++notifCounter}`;
    const newNotif: NotificationItem = {
      id: uniqueId,
      time: `${hospParts.time12h} ${hospParts.tzLabel}`,
      title,
      message,
      type,
      read: false,
      linkPatientId,
      hospitalId: currentHospitalId,
      targetRole: 'All',
      createdAtMs: Date.now(),
      ...extra,
    };
    setNotifications((prev) => {
      if (newNotif.dedupeKey && prev.some((n) => n.dedupeKey === newNotif.dedupeKey)) {
        return prev;
      }
      return deduplicateById([newNotif, ...prev]);
    });
    api.apiCreateNotification(newNotif).catch(() => { });
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id && belongsToHospital(n.hospitalId) ? { ...n, read: true } : n))
    );
    api.apiMarkNotificationRead(id).catch(() => { });
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) =>
      prev.map((n) => (belongsToHospital(n.hospitalId) ? { ...n, read: true } : n))
    );
    api.apiMarkAllNotificationsRead(currentHospitalId).catch(() => { });
  };

  // Real-time + Synchronized Appointment Reminder Watcher (hospital-timezone aware)
  const [notifiedApptKeys, setNotifiedApptKeys] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NOTIFIED_APPTS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [dismissedApptKeys, setDismissedApptKeys] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DISMISSED_APPTS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [clockTick, setClockTick] = useState<number>(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_NOTIFIED_APPTS, JSON.stringify(notifiedApptKeys));
    } catch {
      // Ignore storage quota errors
    }
  }, [notifiedApptKeys]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DISMISSED_APPTS, JSON.stringify(dismissedApptKeys));
    } catch {
      // Ignore storage quota errors
    }
  }, [dismissedApptKeys]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setClockTick(Date.now());
      if (api.API_BASE_URL) {
        api.apiSyncNotifications(currentHospitalId, currentRole)
          .then((notifRes) => {
            if (notifRes?.success && Array.isArray(notifRes.notifications)) {
              setNotifications((prev) => {
                const backendNotifs = notifRes.notifications as NotificationItem[];
                const backendKeys = new Set(backendNotifs.map((b) => b.dedupeKey).filter(Boolean));
                const retained = prev.filter((p) => !p.dedupeKey || !backendKeys.has(p.dedupeKey));
                return deduplicateById([...backendNotifs, ...retained]);
              });
            }
          })
          .catch(() => { });
      }
    }, 10000);
    return () => window.clearInterval(interval);
  }, [currentHospitalId, currentRole]);

  // Schedule an exact wakeup right when the next upcoming Scheduled appointment hits its target time
  useEffect(() => {
    if (isSuperAdmin || scopedAppointments.length === 0) return;
    const now = Date.now();
    let soonestDelayMs: number | null = null;
    for (const appt of scopedAppointments) {
      if (appt.status !== 'Scheduled') continue;
      const schedMs = zonedDateTimeToUtcMs(
        appt.appointmentDate,
        appt.appointmentTime,
        appt.timezone || hospitalTimezone
      );
      if (schedMs === null) continue;
      const diff = schedMs - now;
      if (diff > 0 && diff <= 120_000 && (soonestDelayMs === null || diff < soonestDelayMs)) {
        soonestDelayMs = diff;
      }
    }
    if (soonestDelayMs === null) return;
    const exactTimer = window.setTimeout(() => {
      setClockTick(Date.now());
    }, soonestDelayMs + 75);
    return () => window.clearTimeout(exactTimer);
  }, [isSuperAdmin, scopedAppointments, hospitalTimezone, clockTick]);

  const dueEvaluation = React.useMemo(() => {
    if (isSuperAdmin) {
      return {
        dueAppointments: [] as AppointmentRecord[],
        newlyDueNotifications: [] as NotificationItem[],
        newNotifiedKeys: [] as string[],
        obsoleteNotificationIds: [] as string[],
      };
    }
    return evaluateDueAppointmentsAndNotifications({
      appointments: scopedAppointments,
      hospitalTimezone,
      nowMs: clockTick,
      notifiedKeys: notifiedApptKeys,
      dismissedKeys: dismissedApptKeys,
      existingNotifications: scopedNotifications,
      hospitalId: currentHospitalId,
    });
  }, [
    isSuperAdmin,
    scopedAppointments,
    hospitalTimezone,
    clockTick,
    notifiedApptKeys,
    dismissedApptKeys,
    scopedNotifications,
    currentHospitalId,
  ]);

  const dueAppointmentAlerts = canSeeFrontDeskAlerts ? dueEvaluation.dueAppointments : [];

  useEffect(() => {
    if (isSuperAdmin) return;
    if (dueEvaluation.newNotifiedKeys.length > 0) {
      setNotifiedApptKeys((prev) =>
        Array.from(new Set([...prev, ...dueEvaluation.newNotifiedKeys]))
      );
    }
    if (dueEvaluation.newlyDueNotifications.length > 0) {
      setNotifications((prev) => {
        const existingDedupeKeys = new Set(prev.map((n) => n.dedupeKey).filter(Boolean));
        const additions = dueEvaluation.newlyDueNotifications.filter(
          (n) => !n.dedupeKey || !existingDedupeKeys.has(n.dedupeKey)
        );
        if (additions.length === 0) return prev;
        additions.forEach((n) => {
          api.apiCreateNotification(n).catch(() => { });
        });
        return deduplicateById([...additions, ...prev]);
      });
    }
    if (dueEvaluation.obsoleteNotificationIds.length > 0) {
      const obsoleteSet = new Set(dueEvaluation.obsoleteNotificationIds);
      setNotifications((prev) =>
        prev.map((n) => (obsoleteSet.has(n.id) ? { ...n, read: true } : n))
      );
    }
  }, [isSuperAdmin, dueEvaluation]);

  const dismissAppointmentAlert = (appointmentOrPatientId: string) => {
    const target = scopedAppointments.find(
      (a) => a.id === appointmentOrPatientId || a.patientId === appointmentOrPatientId
    );
    if (!target) return;
    const key = buildAppointmentDueDedupeKey(target);
    setDismissedApptKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  // Helper to keep linked appointment record status synchronized with clinical progress
  const syncClinicalStatusToAppointments = (
    patientId: string,
    nextPatientStatus: PatientStatus,
    note?: string
  ) => {
    const actor = currentUser?.name || currentRole || 'Clinical Staff';
    setAppointments((prev) =>
      prev.map((appt) => {
        if (appt.patientId !== patientId || !belongsToHospital(appt.hospitalId)) return appt;
        const mapped = mapPatientStatusToAppointmentStatus(nextPatientStatus, appt.status);
        if (!mapped || mapped === appt.status) return appt;
        const updated = applyAppointmentEditWithHistory(
          appt,
          { status: mapped, changeReason: note || `Clinical workflow transitioned to ${nextPatientStatus}` },
          actor
        );
        api.apiUpdateAppointment(appt.id, {
          status: updated.status,
          updatedBy: actor,
          changeReason: note || `Workflow status synced (${nextPatientStatus})`,
        }).catch(() => { });
        return updated;
      })
    );
  };

  // 1. Register Patient / Schedule Appointment (Front Desk)
  const registerPatient = (
    data: Partial<Patient> & { checkInNow?: boolean; appointmentNotes?: string }
  ): Patient => {
    const targetHospId = data.hospitalId || currentHospitalId;
    const existingPatient = data.id
      ? patients.find((p) => p.id === data.id && belongsToHospital(p.hospitalId))
      : undefined;
    const tenantPatients = patients.filter((p) =>
      p.hospitalId ? p.hospitalId === targetHospId : targetHospId === 'HOSP-001'
    );
    const maxTenantNum = tenantPatients.reduce((max, p) => {
      const m = (p.patientNumber || p.id || '').match(/(\d+)$/);
      const num = m ? parseInt(m[1], 10) : 0;
      return num > max ? num : max;
    }, tenantPatients.length);
    const nextNum = maxTenantNum + 1;
    const patientNumber =
      existingPatient?.patientNumber || data.patientNumber || `PID${String(nextNum).padStart(3, '0')}`;
    const patientId = existingPatient?.id || data.id || `${targetHospId}-${patientNumber}`;
    const token = data.token || `A-${String(nextNum).padStart(3, '0')}`;
    const hospNow = getHospitalDateTimeParts(Date.now(), hospitalTimezone);
    const localDateStr = hospNow.dateStr;
    const timeStr = hospNow.time12h;
    const timelineId = createTimelineId();
    const staffActorName = currentUser?.name || 'Front Desk Staff';
    const isAppointment = data.appointmentType === 'Appointment';
    const appointmentDate = isAppointment ? (data.appointmentDate || '') : undefined;
    const appointmentTime = isAppointment ? (data.appointmentTime || '') : undefined;
    const effectiveTz = isAppointment ? (data.appointmentTimezone || hospitalTimezone) : undefined;
    const tzLabel = getTimezoneShortLabel(effectiveTz);
    const initialApptStatus: AppointmentStatus | undefined = isAppointment
      ? data.appointmentStatus || (data.checkInNow ? 'Checked In' : 'Scheduled')
      : undefined;
    const appointmentId = isAppointment
      ? data.appointmentId || `APT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      : undefined;
    const appointmentSummary =
      isAppointment && appointmentDate && appointmentTime
        ? ` Scheduled appointment: ${appointmentDate} at ${formatTime12h(appointmentTime)} (${tzLabel}).`
        : '';

    const preservedEncounters = [...(existingPatient?.encounters || [])];
    if (
      existingPatient?.consultation &&
      (existingPatient.consultation.chiefComplaint ||
        (existingPatient.consultation.diagnoses && existingPatient.consultation.diagnoses.length > 0))
    ) {
      const alreadyArchived = preservedEncounters.some(
        (e) =>
          e.chiefComplaint === existingPatient.consultation?.chiefComplaint &&
          e.createdAt === existingPatient.consultation?.consultedAt
      );
      if (!alreadyArchived) {
        preservedEncounters.push({
          id: `ENC-${existingPatient.id}-${String(preservedEncounters.length + 1).padStart(2, '0')}`,
          patientId: existingPatient.id,
          visitNumber: preservedEncounters.length + 1,
          visitDate: existingPatient.consultation.consultedAt?.split(' ')[0] || localDateStr,
          visitTime: timeStr,
          doctorName: existingPatient.consultation.consultedBy || existingPatient.doctor,
          department: existingPatient.department,
          chiefComplaint: existingPatient.consultation.chiefComplaint,
          historyOfPresentIllness: existingPatient.consultation.historyOfPresentIllness || '',
          nurseTriageHPI: existingPatient.hpi || '',
          clinicalExamination: existingPatient.consultation.clinicalExamination || '',
          vitals: existingPatient.vitals,
          diagnoses: existingPatient.consultation.diagnoses || [],
          doctorNotes: existingPatient.consultation.doctorNotes || '',
          treatmentPlan: existingPatient.consultation.treatmentPlan || '',
          generalAdvice: existingPatient.consultation.generalAdvice || [],
          prescriptions: existingPatient.consultation.prescriptions || [],
          labOrders: existingPatient.consultation.labOrders || [],
          disposition: 'COMPLETED',
          followUp: existingPatient.consultation.followUp || null,
          discharge: existingPatient.consultation.discharge || null,
          createdAt: existingPatient.consultation.consultedAt || `${localDateStr} ${timeStr}`,
        });
      }
    }

    const newTimelineEntry = {
      id: timelineId,
      time: timeStr,
      title: existingPatient
        ? 'Re-visit Intake & Check-In'
        : isAppointment
          ? 'Appointment Scheduled & Registered'
          : 'Patient Intake & Registered',
      description: `Registered with symptoms: ${(data.symptoms || []).join(', ')}. Assigned Token ${token} and routed to ${data.doctor || 'Assigned Doctor'}.${appointmentSummary}`,
      actor: staffActorName,
      role: 'Front Desk' as UserRole,
      stage: 'Front Desk',
    };

    const initialPatientStatus: PatientStatus =
      isAppointment && initialApptStatus === 'Scheduled' ? 'REGISTERED' : 'WAITING_FOR_NURSE';

    const newPatient: Patient = {
      id: patientId,
      patientNumber,
      token,
      name: data.name?.trim() || existingPatient?.name || 'Patient',
      phone: data.phone?.trim() || existingPatient?.phone || '',
      age: Number(data.age) || existingPatient?.age || 0,
      gender: data.gender || existingPatient?.gender || 'Male',
      dob: data.dob || existingPatient?.dob || '',
      address: data.address?.trim() || existingPatient?.address || '',
      emergencyContact: data.emergencyContact?.trim() || existingPatient?.emergencyContact || '',
      bloodGroup: data.bloodGroup || existingPatient?.bloodGroup || 'O+',
      registeredAt: existingPatient?.registeredAt || data.registeredAt || `${localDateStr} ${timeStr}`,
      registeredBy: existingPatient?.registeredBy || data.registeredBy || staffActorName,
      checkedInAt:
        initialPatientStatus === 'WAITING_FOR_NURSE' ? data.checkedInAt || timeStr : undefined,
      status: initialPatientStatus,
      priority: data.priority || 'Normal',
      appointmentType: data.appointmentType || 'Walk-in',
      appointmentId,
      appointmentDate,
      appointmentTime,
      appointmentTimezone: effectiveTz,
      appointmentStatus: initialApptStatus,
      symptoms: data.symptoms && data.symptoms.length > 0 ? data.symptoms : ['General Checkup'],
      hpi: data.hpi || '',
      department: data.department || 'General Medicine',
      doctor: data.doctor || '',
      hospitalId: data.hospitalId || existingPatient?.hospitalId || currentHospitalId,
      pastVisits: data.pastVisits || existingPatient?.pastVisits || [],
      encounters: preservedEncounters.length > 0 ? preservedEncounters : undefined,
      timeline: existingPatient
        ? [...(existingPatient.timeline || []), newTimelineEntry]
        : [newTimelineEntry],
    };

    setPatients((prev) => {
      const filtered = prev.filter((p) => p.id !== newPatient.id);
      return [newPatient, ...filtered];
    });
    setSelectedPatientId(newPatient.id);

    if (isAppointment && appointmentId && appointmentDate && appointmentTime) {
      const apptRecord: AppointmentRecord = {
        id: appointmentId,
        hospitalId: newPatient.hospitalId,
        patientId: newPatient.id,
        patientNumber: newPatient.patientNumber,
        patientName: newPatient.name,
        phone: newPatient.phone,
        department: newPatient.department,
        doctor: newPatient.doctor,
        appointmentDate,
        appointmentTime,
        timezone: effectiveTz || hospitalTimezone,
        scheduledAtUtc:
          zonedDateTimeToUtcIso(appointmentDate, appointmentTime, effectiveTz || hospitalTimezone) ||
          new Date().toISOString(),
        status: initialApptStatus || 'Scheduled',
        priority: newPatient.priority,
        symptoms: newPatient.symptoms,
        notes: data.appointmentNotes || '',
        previousScheduleHistory: [],
        createdAt: new Date().toISOString(),
        createdBy: staffActorName,
      };
      setAppointments((prev) => deduplicateById([apptRecord, ...prev]));
      api.apiCreateAppointment(apptRecord).catch(() => { });
    }

    addAuditLog(
      isAppointment ? 'Scheduled Appointment' : 'Registered Patient',
      `Assigned ID ${patientNumber} / Token ${token}. Routed to ${newPatient.doctor}.${appointmentSummary}`,
      newPatient.id,
      newPatient.name
    );
    addNotification(
      isAppointment ? 'Appointment Scheduled' : 'Patient Registered',
      isAppointment && appointmentDate && appointmentTime
        ? `${newPatient.name} (${patientNumber}) booked for ${appointmentDate} at ${formatTime12h(appointmentTime)} (${tzLabel}) with ${newPatient.doctor}.`
        : `${newPatient.name} (${patientNumber}) is waiting for Nurse Vitals.`,
      'info',
      newPatient.id,
      isAppointment
        ? {
          patientNumber,
          appointmentId,
          appointmentDate,
          appointmentTime,
          appointmentDetails: `${newPatient.doctor} (${newPatient.department})`,
          targetRole: 'Front Desk',
        }
        : undefined
    );

    // Trigger immediate evaluation in case the scheduled slot is right now
    if (isAppointment) {
      setClockTick(Date.now());
    }

    // Sync to PHP + MySQL backend asynchronously
    if (existingPatient) {
      api.apiUpdatePatient(newPatient.id, newPatient).catch(() => { });
    } else {
      api.apiRegisterPatient(newPatient).catch(() => { });
    }

    return newPatient;
  };

  // 1b. Update Existing Patient Demographics / Intake Profile (preserves clinical records & visit state)
  const updatePatientProfile = (patientId: string, updates: Partial<Patient>): Patient | undefined => {
    const existing = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (!existing) return undefined;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const staffActorName = currentUser?.name || 'Front Desk Staff';
    const sanitizedUpdates: Partial<Patient> = {
      ...(updates.name !== undefined ? { name: updates.name.trim() || existing.name } : {}),
      ...(updates.phone !== undefined ? { phone: updates.phone.trim() } : {}),
      ...(updates.age !== undefined ? { age: Number(updates.age) || existing.age } : {}),
      ...(updates.gender !== undefined ? { gender: updates.gender } : {}),
      ...(updates.dob !== undefined ? { dob: updates.dob } : {}),
      ...(updates.address !== undefined ? { address: updates.address.trim() } : {}),
      ...(updates.emergencyContact !== undefined ? { emergencyContact: updates.emergencyContact.trim() } : {}),
      ...(updates.bloodGroup !== undefined ? { bloodGroup: updates.bloodGroup } : {}),
      ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
      ...(updates.department !== undefined ? { department: updates.department } : {}),
      ...(updates.doctor !== undefined ? { doctor: updates.doctor } : {}),
      ...(updates.symptoms !== undefined && updates.symptoms.length > 0 ? { symptoms: updates.symptoms } : {}),
      ...(updates.appointmentType !== undefined ? { appointmentType: updates.appointmentType } : {}),
      ...(updates.appointmentDate !== undefined ? { appointmentDate: updates.appointmentDate } : {}),
      ...(updates.appointmentTime !== undefined ? { appointmentTime: updates.appointmentTime } : {}),
    };

    const isDoctorReassigned =
      updates.doctor !== undefined && updates.doctor !== existing.doctor;
    const isPriorityOnly =
      updates.priority !== undefined &&
      updates.priority !== existing.priority &&
      updates.address === undefined &&
      updates.name === undefined;

    const updatedPatient: Patient = {
      ...existing,
      ...sanitizedUpdates,
      id: existing.id,
      patientNumber: existing.patientNumber,
      token: existing.token,
      hospitalId: existing.hospitalId,
      registeredAt: existing.registeredAt,
      registeredBy: existing.registeredBy,
      timeline: [
        ...(existing.timeline || []),
        {
          id: createTimelineId(),
          time: timeStr,
          title: isDoctorReassigned
            ? 'Doctor Reassigned'
            : isPriorityOnly
              ? 'Triage Priority Updated'
              : 'Patient Profile Updated',
          description: isDoctorReassigned
            ? `Reassigned from ${existing.doctor || 'Unassigned'} to ${updates.doctor || 'Unassigned'}.`
            : isPriorityOnly
              ? `Priority updated from ${existing.priority} to ${updates.priority}.`
              : `Updated patient demographic details.`,
          actor: staffActorName,
          role: currentRole || 'Front Desk',
          stage: currentRole || 'Front Desk',
        },
      ],
    };

    setPatients((prev) =>
      prev.map((p) => (p.id === patientId && belongsToHospital(p.hospitalId) ? updatedPatient : p))
    );

    addAuditLog(
      isDoctorReassigned ? 'Doctor Reassigned' : 'Updated Patient Profile',
      isDoctorReassigned
        ? `Reassigned ${updatedPatient.name} (${updatedPatient.patientNumber || updatedPatient.id}) from ${existing.doctor || 'Unassigned'} to ${updates.doctor || 'Unassigned'}.`
        : `Updated profile for ${updatedPatient.name} (${updatedPatient.patientNumber || updatedPatient.id}).`,
      updatedPatient.id,
      updatedPatient.name
    );

    api.apiUpdatePatient(patientId, sanitizedUpdates).catch(() => { });

    return updatedPatient;
  };

  // 1c. Edit, Reschedule, or Update Appointment Status (preserves audit history & syncs Patient/DB)
  const updateAppointment = (
    appointmentId: string,
    updates: {
      appointmentDate?: string;
      appointmentTime?: string;
      timezone?: string;
      doctor?: string;
      department?: string;
      status?: AppointmentStatus;
      priority?: AppointmentRecord['priority'];
      symptoms?: string[];
      notes?: string;
      changeReason?: string;
    }
  ): AppointmentRecord | undefined => {
    const existing = appointments.find(
      (a) => a.id === appointmentId && belongsToHospital(a.hospitalId)
    );
    if (!existing) return undefined;

    const actor = currentUser?.name || currentRole || 'Front Desk Staff';
    const hospNow = getHospitalDateTimeParts(Date.now(), hospitalTimezone);
    const updatedAppt = applyAppointmentEditWithHistory(existing, updates, actor);
    const oldDedupeKey = buildAppointmentDueDedupeKey(existing);
    const scheduleChanged =
      updatedAppt.appointmentDate !== existing.appointmentDate ||
      updatedAppt.appointmentTime !== existing.appointmentTime;

    setAppointments((prev) =>
      prev.map((a) => (a.id === appointmentId && belongsToHospital(a.hospitalId) ? updatedAppt : a))
    );

    // Clear old notified/dismissed key if rescheduled so the new slot notifies cleanly
    if (scheduleChanged) {
      setNotifiedApptKeys((prev) => prev.filter((k) => k !== oldDedupeKey));
      setDismissedApptKeys((prev) => prev.filter((k) => k !== oldDedupeKey));
    }

    // Sync patient record fields and clinical status
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== updatedAppt.patientId || !belongsToHospital(p.hospitalId)) return p;
        const syncedPatientStatus =
          updates.status !== undefined
            ? mapAppointmentStatusToPatientStatus(updatedAppt.status, p.status)
            : p.status;
        const timelineDesc =
          `Appointment ${updatedAppt.appointmentDate} at ${formatTime12h(updatedAppt.appointmentTime)} (${getTimezoneShortLabel(updatedAppt.timezone)}) · Status: ${updatedAppt.status}` +
          (scheduleChanged
            ? ` (Rescheduled from ${existing.appointmentDate} ${formatTime12h(existing.appointmentTime)})`
            : '');
        return {
          ...p,
          appointmentType: 'Appointment',
          appointmentId: updatedAppt.id,
          appointmentDate: updatedAppt.appointmentDate,
          appointmentTime: updatedAppt.appointmentTime,
          appointmentTimezone: updatedAppt.timezone,
          appointmentStatus: updatedAppt.status,
          doctor: updatedAppt.doctor,
          department: updatedAppt.department,
          priority: updatedAppt.priority,
          symptoms: updatedAppt.symptoms,
          status: syncedPatientStatus,
          checkedInAt:
            updatedAppt.status === 'Checked In' ? p.checkedInAt || hospNow.time12h : p.checkedInAt,
          checkedOutAt:
            updatedAppt.status === 'Completed' ? p.checkedOutAt || hospNow.time12h : p.checkedOutAt,
          timeline: [
            ...(p.timeline || []),
            {
              id: createTimelineId(),
              time: hospNow.time12h,
              title: scheduleChanged ? 'Appointment Rescheduled' : `Appointment ${updatedAppt.status}`,
              description: timelineDesc,
              actor,
              role: 'Front Desk',
              stage: 'Appointment',
            },
          ],
        };
      })
    );

    // Mark obsolete notifications read if status changed off Scheduled or slot moved
    if (scheduleChanged || updatedAppt.status !== 'Scheduled') {
      setNotifications((prev) =>
        prev.map((n) =>
          n.appointmentId === appointmentId && n.dedupeKey?.startsWith('APPT_DUE::')
            ? { ...n, read: true }
            : n
        )
      );
    }

    addAuditLog(
      scheduleChanged ? 'Rescheduled Appointment' : `Appointment ${updatedAppt.status}`,
      `${updatedAppt.patientName} (${updatedAppt.patientNumber}): ${existing.appointmentDate} ${formatTime12h(existing.appointmentTime)} [${existing.status}] -> ${updatedAppt.appointmentDate} ${formatTime12h(updatedAppt.appointmentTime)} [${updatedAppt.status}] with ${updatedAppt.doctor}.`,
      updatedAppt.patientId,
      updatedAppt.patientName
    );

    if (scheduleChanged) {
      setClockTick(Date.now());
    }

    api.apiUpdateAppointment(appointmentId, {
      ...updates,
      timezone: updatedAppt.timezone,
      updatedBy: actor,
    }).catch(() => { });

    return updatedAppt;
  };

  const updateAppointmentStatus = (
    appointmentId: string,
    status: AppointmentStatus,
    reason?: string
  ): AppointmentRecord | undefined => {
    return updateAppointment(appointmentId, {
      status,
      changeReason: reason || `Appointment marked as ${status}`,
    });
  };

  // 2. Update Patient Status
  const updatePatientStatus = (patientId: string, status: PatientStatus, note?: string) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;
        const mappedApptStatus = mapPatientStatusToAppointmentStatus(status, p.appointmentStatus);
        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: `Status Changed to ${status.replace(/_/g, ' ')}`,
            description: note || `Patient moved to ${status.replace(/_/g, ' ')}.`,
            actor: currentRole,
            role: currentRole,
            stage: currentRole,
          },
        ];
        return {
          ...p,
          status,
          appointmentStatus: p.appointmentType === 'Appointment' ? mappedApptStatus : p.appointmentStatus,
          timeline: updatedTimeline,
        };
      })
    );
    syncClinicalStatusToAppointments(patientId, status, note);
    api.apiUpdatePatient(patientId, { status }).catch(() => { });
  };

  // 3. Nurse Triage & Vitals (with HPI entry)
  const saveNurseVitals = (patientId: string, vitals: VitalsData, routeToDoctor = true) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const hpiText = vitals.historyOfPresentIllness || '';

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;

        const newStatus: PatientStatus = routeToDoctor ? 'WAITING_FOR_DOCTOR' : 'TRIAGE_IN_PROGRESS';
        const finalHpi = hpiText || p.hpi || '';
        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: 'Vitals Recorded & Triage Completed',
            description: `BP: ${vitals.bpSystolic}/${vitals.bpDiastolic} mmHg, Pulse: ${vitals.pulse} bpm, Temp: ${vitals.temperature}°F, SpO2: ${vitals.spO2}%. ${finalHpi ? `HPI captured: "${finalHpi.slice(0, 50)}...".` : ''} Sent to ${p.doctor} queue.`,
            actor: 'Nurse Clara Vance',
            role: 'Nurse',
            stage: 'Nurse',
          },
        ];

        return {
          ...p,
          hpi: finalHpi,
          vitals: {
            ...vitals,
            historyOfPresentIllness: finalHpi,
            recordedAt: `2026-10-05 ${timeStr}`,
            recordedBy: 'Nurse Clara Vance, RN',
          },
          consultation: p.consultation
            ? {
              ...p.consultation,
              historyOfPresentIllness: p.consultation.historyOfPresentIllness || finalHpi,
              nurseTriageHPI: finalHpi,
            }
            : {
              chiefComplaint: p.symptoms.join(', '),
              historyOfPresentIllness: finalHpi,
              nurseTriageHPI: finalHpi,
              clinicalExamination: '',
              diagnoses: [],
              doctorNotes: '',
              treatmentPlan: '',
              generalAdvice: [],
              prescriptions: [],
              labOrders: [],
              consultedAt: '',
              consultedBy: p.doctor,
            },
          status: newStatus,
          timeline: updatedTimeline,
        };
      })
    );

    const pat = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (pat) {
      addAuditLog('Recorded Vitals & HPI', `Vitals and HPI captured. Transferred to ${pat.doctor}.`, pat.id, pat.name);
      addNotification('Vitals & HPI Recorded', `${pat.name} (${pat.patientNumber || pat.id}) is ready for consultation with ${pat.doctor}.`, 'info', pat.id);
    }
    syncClinicalStatusToAppointments(
      patientId,
      routeToDoctor ? 'WAITING_FOR_DOCTOR' : 'TRIAGE_IN_PROGRESS',
      'Vitals & Triage recorded'
    );
    api.apiSaveVitals(patientId, vitals).catch(() => { });
  };

  // Update HPI directly
  const updatePatientHPI = (patientId: string, hpi: string) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;
        return {
          ...p,
          hpi,
          vitals: p.vitals ? { ...p.vitals, historyOfPresentIllness: hpi } : undefined,
          consultation: p.consultation
            ? { ...p.consultation, historyOfPresentIllness: hpi, nurseTriageHPI: hpi }
            : {
              chiefComplaint: p.symptoms.join(', '),
              historyOfPresentIllness: hpi,
              nurseTriageHPI: hpi,
              clinicalExamination: '',
              diagnoses: [],
              doctorNotes: '',
              treatmentPlan: '',
              generalAdvice: [],
              prescriptions: [],
              labOrders: [],
              consultedAt: '',
              consultedBy: p.doctor,
            },
        };
      })
    );
  };

  // Persist consolidated bill draft on patient without closing visit yet
  const savePatientBilling = (patientId: string, billing: VisitBillingRecord) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;
        return { ...p, billing };
      })
    );
    api.apiUpdatePatient(patientId, { billing }).catch(() => { });
  };

  // Record staged/partial Front Desk payment without altering clinical workflow status
  const recordPatientPayment = (
    patientId: string,
    billSnapshot: VisitBillingRecord,
    params: {
      scope: PaymentTransactionScope;
      paymentMethod: PaymentMethod;
      amount?: number;
      itemIds?: string[];
      note?: string;
    }
  ) => {
    const target = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (!target) return null;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const staffActor = effectiveUser?.name || currentUser?.name || currentRole;

    const { updatedBill, transaction } = recordPaymentOnBill(billSnapshot, {
      scope: params.scope,
      paymentMethod: params.paymentMethod,
      collectedBy: staffActor,
      amount: params.amount,
      itemIds: params.itemIds,
      note: params.note,
      paidAtDisplay: timeStr,
    });

    if (!transaction) {
      return { updatedBill, transaction: null };
    }

    const scopeLabel =
      params.scope === 'LAB'
        ? 'Laboratory Tests'
        : params.scope === 'CONSULTATION'
        ? 'Doctor Consultation'
        : params.scope === 'PHARMACY'
        ? 'Pharmacy Medications'
        : params.scope === 'PROCEDURE'
        ? 'Procedure / Service'
        : params.scope === 'FULL_BALANCE'
        ? 'Remaining Visit Balance'
        : 'Partial Payment';

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;
        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: `Front Desk Payment: ${scopeLabel}`,
            description: `Collected ${updatedBill.currencySymbol}${transaction.amount.toFixed(
              2
            )} via ${transaction.paymentMethod} (Receipt ${transaction.receiptNumber}). Remaining balance: ${
              updatedBill.currencySymbol
            }${(updatedBill.balanceDue ?? 0).toFixed(2)}.`,
            actor: staffActor,
            role: 'Front Desk',
            stage: 'Front Desk Billing',
          },
        ];
        return {
          ...p,
          billing: updatedBill,
          timeline: updatedTimeline,
        };
      })
    );

    addAuditLog(
      'Front Desk Payment Collected',
      `Receipt ${transaction.receiptNumber} (${scopeLabel}): ${updatedBill.currencySymbol}${transaction.amount.toFixed(
        2
      )} via ${transaction.paymentMethod}. Remaining balance: ${updatedBill.currencySymbol}${(
        updatedBill.balanceDue ?? 0
      ).toFixed(2)}.`,
      target.id,
      target.name
    );
    addNotification(
      `Payment Recorded (${scopeLabel})`,
      `${target.name}: ${updatedBill.currencySymbol}${transaction.amount.toFixed(2)} received (${
        transaction.receiptNumber
      }).`,
      'success',
      target.id
    );
    api.apiUpdatePatient(patientId, { billing: updatedBill }).catch(() => { });
    return { updatedBill, transaction };
  };

  // Check out patient (Front Desk final settlement & exit — blocked while pharmacy order is still pending)
  const checkOutPatient = (
    patientId: string,
    options?: { billing?: VisitBillingRecord; reason?: string }
  ) => {
    const target = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (!target) return;
    const effPharm =
      target.pharmacyStatus && target.pharmacyStatus !== 'NONE'
        ? target.pharmacyStatus
        : target.status === 'PHARMACY_PENDING'
        ? 'PHARMACY_PENDING'
        : target.status === 'PHARMACY_READY'
        ? 'PHARMACY_READY'
        : 'NONE';
    if (effPharm === 'PHARMACY_PENDING' || effPharm === 'PHARMACY_READY') {
      addNotification(
        'Check-Out Blocked',
        `${target.name} still has a ${effPharm.replace(/_/g, ' ')} pharmacy order. Dispense medications in Pharmacy before Check-Out.`,
        'warning',
        target.id
      );
      return;
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nowIso = new Date().toISOString();
    const staffActor = effectiveUser?.name || currentUser?.name || currentRole;
    const isPreConsultDropOff = isPreConsultationStatus(target.visitStatus || target.status);
    const baseBilling = options?.billing || target.billing || undefined;
    let settledBilling: VisitBillingRecord | undefined;
    if (baseBilling) {
      const dueRemaining =
        baseBilling.balanceDue ??
        Math.max(0, baseBilling.grandTotal - (baseBilling.paidTotal || 0));
      if (dueRemaining > 0 && !isPreConsultDropOff) {
        const res = recordPaymentOnBill(baseBilling, {
          scope: 'FULL_BALANCE',
          paymentMethod: baseBilling.paymentMethod || 'Cash',
          collectedBy: staffActor,
          amount: dueRemaining,
          note: 'Final settlement at Front Desk Check-Out',
          paidAt: nowIso,
          paidAtDisplay: timeStr,
        });
        settledBilling = {
          ...res.updatedBill,
          paymentStatus: 'Paid',
          paidAt: nowIso,
          settledBy: staffActor,
        };
      } else {
        settledBilling = {
          ...baseBilling,
          paymentStatus: 'Paid',
          paidAt: baseBilling.paidAt || nowIso,
          settledBy: baseBilling.settledBy || staffActor,
        };
      }
    }

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;
        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: isPreConsultDropOff
              ? 'Front Desk Early Drop-Off / Cancellation'
              : 'Front Desk Payment Settled & Checked Out',
            description: settledBilling
              ? `Invoice ${settledBilling.invoiceNumber} settled via ${settledBilling.paymentMethod} (${settledBilling.currencySymbol}${settledBilling.grandTotal.toFixed(2)}). Records handed over and patient discharged at ${timeStr}.`
              : options?.reason
              ? `${options.reason} at ${timeStr}.`
              : `Departure & final check-out completed at Front Desk at ${timeStr}.`,
            actor: staffActor,
            role: 'Front Desk',
            stage: 'Front Desk',
          },
        ];
        return {
          ...p,
          checkedOutAt: timeStr,
          status: 'DISCHARGED',
          visitStatus: 'DISCHARGED',
          appointmentStatus: p.appointmentType === 'Appointment' ? 'Completed' : p.appointmentStatus,
          billing: settledBilling !== undefined ? settledBilling : p.billing,
          timeline: updatedTimeline,
        };
      })
    );
    addAuditLog(
      'Front Desk Check-Out Completed',
      settledBilling
        ? `Settled invoice ${settledBilling.invoiceNumber} (${settledBilling.paymentMethod}: ${settledBilling.currencySymbol}${settledBilling.grandTotal.toFixed(2)}) and discharged patient at ${timeStr}.`
        : options?.reason || `Patient checked out / discharged at Front Desk at ${timeStr}.`,
      target.id,
      target.name
    );
    addNotification(
      'Patient Checked Out',
      `${target.name} completed Front Desk check-out at ${timeStr}.`,
      'success',
      target.id
    );
    syncClinicalStatusToAppointments(patientId, 'DISCHARGED', 'Completed payment & check-out at Front Desk');
    api
      .apiUpdatePatient(patientId, {
        status: 'DISCHARGED',
        visitStatus: 'DISCHARGED',
        checkedOutAt: timeStr,
        ...(settledBilling ? { billing: settledBilling } : {}),
      })
      .catch(() => { });
  };

  // Multi-patient mobile lookup
  const findPatientsByPhone = (phoneQuery: string): Patient[] => {
    const cleanQuery = phoneQuery.replace(/[\s\-\(\)\+]/g, '');
    if (!cleanQuery || cleanQuery.length < 3) return [];
    return scopedPatients.filter((p) => {
      const cleanPatPhone = (p.phone || '').replace(/[\s\-\(\)\+]/g, '');
      return cleanPatPhone.includes(cleanQuery) || cleanQuery.includes(cleanPatPhone);
    });
  };

  // Find patient by ID, Number, or Token
  const findPatientByIdOrNumber = (query: string): Patient | undefined => {
    const q = query.trim().toLowerCase();
    if (!q) return undefined;
    return scopedPatients.find(
      (p) =>
        p.id.toLowerCase() === q ||
        (p.patientNumber && p.patientNumber.toLowerCase() === q) ||
        p.token.toLowerCase() === q ||
        p.id.toLowerCase().replace(/[^a-z0-9]/g, '') === q.replace(/[^a-z0-9]/g, '')
    );
  };

  // 4. Doctor Consultation
  const saveDoctorConsultation = (
    patientId: string,
    data: {
      consultationId?: string;
      doctorId?: string;
      doctor?: string;
      hospitalId?: string;
      draftStatus?: 'DRAFT' | 'SUBMITTED';
      outcomeType?: 'follow_up' | 'referral' | 'discharge';
      chiefComplaint?: string;
      historyOfPresentIllness?: string;
      clinicalExamination?: string;
      diagnoses?: any[];
      doctorNotes?: string;
      treatmentPlan?: string;
      generalAdvice?: string[];
      prescriptions?: PrescriptionItem[];
      labOrders?: LabOrder[];
      followUp?: FollowUpDetails | null;
      referral?: ReferralDetails | null;
      discharge?: DischargeDetails | null;
      pharmacyNote?: PharmacyMedicineNote | null;
    },
    nextRoute: 'DISCHARGE' | 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'NONE' = 'NONE'
  ) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const patSnapshot = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    const resolvedConsultId =
      patSnapshot?.activeVisitId ||
      patSnapshot?.consultation?.consultationId ||
      data.consultationId ||
      `CONS-${patientId}-${Date.now()}`;
    const resolvedDoctorId = data.doctorId || effectiveUser?.id || currentUser?.id;
    const nowIso = new Date().toISOString();
    let computedRouteStatus: PatientStatus = patSnapshot?.visitStatus || patSnapshot?.status || 'IN_CONSULTATION';

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;

        const currentVisitStatus = p.visitStatus || p.status;

        // Preserve locked prescriptions & pharmacy orders once sent to Pharmacy
        const isAlreadyPharmacyLocked = Boolean(
          p.consultation?.pharmacyLocked ||
            p.pharmacyOrder?.locked ||
            (p.pharmacyStatus && p.pharmacyStatus !== 'NONE')
        );
        const incomingRx = data.prescriptions ?? p.consultation?.prescriptions ?? [];
        const isExternalReferral =
          nextRoute === 'REFERRAL' && data.referral?.referralMode === 'EXTERNAL';
        const shouldSendToPharmacyNow =
          !isAlreadyPharmacyLocked &&
          incomingRx.length > 0 &&
          (nextRoute === 'PHARMACY' ||
            nextRoute === 'DISCHARGE' ||
            nextRoute === 'FOLLOW_UP' ||
            isExternalReferral);

        const finalPrescriptions = isAlreadyPharmacyLocked
          ? (p.pharmacyOrder?.items && p.pharmacyOrder.items.length > 0
              ? p.pharmacyOrder.items
              : p.consultation?.prescriptions || []
            ).map((rx) => ({ ...rx, locked: true }))
          : shouldSendToPharmacyNow
          ? incomingRx.map((rx) => ({ ...rx, locked: true }))
          : incomingRx;

        const finalPharmacyNote = isAlreadyPharmacyLocked
          ? p.consultation?.pharmacyNote ?? null
          : data.pharmacyNote !== undefined
          ? data.pharmacyNote
          : p.consultation?.pharmacyNote ?? null;

        const nextPharmacyStatus = isAlreadyPharmacyLocked
          ? p.pharmacyStatus && p.pharmacyStatus !== 'NONE'
            ? p.pharmacyStatus
            : p.pharmacyOrder?.status || 'PHARMACY_PENDING'
          : shouldSendToPharmacyNow
          ? 'PHARMACY_PENDING'
          : p.pharmacyStatus || 'NONE';

        const effectiveLabOrders = data.labOrders ?? p.consultation?.labOrders ?? [];
        const nextVisitStatus = resolveDoctorRouteTransition({
          currentVisitStatus,
          nextRoute,
          nextPharmacyStatus,
          referralMode: data.referral?.referralMode || 'INTERNAL',
          hasPendingLabs: hasPendingLabOrders(effectiveLabOrders),
        });
        computedRouteStatus = nextVisitStatus;

        const nextPharmacyOrder = isAlreadyPharmacyLocked
          ? p.pharmacyOrder || {
              id: `PO-${p.id}-${resolvedConsultId}`,
              visitId: resolvedConsultId,
              status: nextPharmacyStatus,
              locked: true,
              sentAt: p.consultation?.pharmacySentAt || nowIso,
              items: finalPrescriptions,
            }
          : shouldSendToPharmacyNow
          ? {
              id: `PO-${p.id}-${resolvedConsultId}`,
              visitId: resolvedConsultId,
              status: 'PHARMACY_PENDING' as const,
              locked: true,
              sentAt: nowIso,
              items: finalPrescriptions,
            }
          : p.pharmacyOrder ?? null;

        const isInternalReferral =
          nextRoute === 'REFERRAL' && data.referral?.referralMode !== 'EXTERNAL';
        const nextDoctor =
          isInternalReferral && data.referral?.specialistName
            ? data.referral.specialistName
            : p.doctor;
        const nextDepartment =
          isInternalReferral && data.referral?.department
            ? data.referral.department
            : p.department;
        const nextAssignedDoctorId =
          isInternalReferral && data.referral?.specialistId
            ? data.referral.specialistId
            : p.assignedDoctorId;

        const updatedConsultation = {
          consultationId: p.consultation?.consultationId || resolvedConsultId,
          doctorId: resolvedDoctorId || p.consultation?.doctorId,
          draftStatus:
            nextRoute === 'NONE'
              ? ('DRAFT' as const)
              : ('SUBMITTED' as const),
          outcomeType: data.outcomeType ?? p.consultation?.outcomeType,
          chiefComplaint: data.chiefComplaint ?? p.consultation?.chiefComplaint ?? '',
          historyOfPresentIllness: data.historyOfPresentIllness ?? p.consultation?.historyOfPresentIllness ?? '',
          clinicalExamination: data.clinicalExamination ?? p.consultation?.clinicalExamination ?? '',
          diagnoses: data.diagnoses ?? p.consultation?.diagnoses ?? [],
          doctorNotes: data.doctorNotes ?? p.consultation?.doctorNotes ?? '',
          treatmentPlan: data.treatmentPlan ?? p.consultation?.treatmentPlan ?? '',
          generalAdvice: data.generalAdvice ?? p.consultation?.generalAdvice ?? [],
          prescriptions: finalPrescriptions,
          labOrders: data.labOrders ?? p.consultation?.labOrders ?? [],
          followUp:
            data.followUp !== undefined ? data.followUp : (p.consultation?.followUp ?? null),
          referral:
            data.referral !== undefined ? data.referral : (p.consultation?.referral ?? null),
          discharge:
            data.discharge !== undefined ? data.discharge : (p.consultation?.discharge ?? null),
          pharmacyNote: finalPharmacyNote,
          pharmacyLocked: isAlreadyPharmacyLocked || shouldSendToPharmacyNow,
          pharmacySentAt:
            p.consultation?.pharmacySentAt || (shouldSendToPharmacyNow ? nowIso : undefined),
          stockDeducted: p.consultation?.stockDeducted,
          dispensedAt: p.consultation?.dispensedAt,
          dispensedBy: p.consultation?.dispensedBy,
          consultedAt: p.consultation?.consultedAt || `${dateStr} ${timeStr}`,
          consultedBy: data.doctor || p.doctor || effectiveUser?.name || currentUser?.name || 'Attending Doctor',
        };

        // Sync with longitudinal encounters array
        const currentEncounters = [...(p.encounters || [])];
        const dispositionVal: PatientEncounter['disposition'] =
          nextRoute === 'NONE'
            ? 'IN_CONSULTATION'
            : nextRoute === 'DISCHARGE'
              ? 'DISCHARGED'
              : nextRoute === 'PHARMACY'
                ? 'PHARMACY'
                : nextRoute === 'LAB'
                  ? 'LAB'
                  : nextRoute === 'REFERRAL'
                    ? 'REFERRAL'
                    : 'FOLLOW_UP';

        // Find active encounter index or create new (preserve prior specialist encounters on referrals)
        const currentDoctorNameNorm = (data.doctor || p.doctor || '').trim().toLowerCase();
        let activeIdx = currentEncounters.findIndex(
          (e) =>
            e.disposition === 'IN_CONSULTATION' ||
            e.disposition === 'LAB'
        );
        if (activeIdx === -1 && currentEncounters.length > 0) {
          const lastEnc = currentEncounters[currentEncounters.length - 1];
          const sameDoctor =
            lastEnc.doctorName.trim().toLowerCase() === currentDoctorNameNorm;
          if (lastEnc.disposition !== 'REFERRAL' && sameDoctor) {
            activeIdx = currentEncounters.length - 1;
          }
        }

        const encounterPayload: PatientEncounter = {
          id: activeIdx >= 0 ? currentEncounters[activeIdx].id : `ENC-${p.id}-${String(currentEncounters.length + 1).padStart(2, '0')}`,
          patientId: p.id,
          visitNumber: activeIdx >= 0 ? currentEncounters[activeIdx].visitNumber : currentEncounters.length + 1,
          visitDate: activeIdx >= 0 ? currentEncounters[activeIdx].visitDate : dateStr,
          visitTime: timeStr,
          doctorName: data.doctor || p.doctor || effectiveUser?.name || currentUser?.name || 'Attending Doctor',
          doctorId: resolvedDoctorId,
          department: nextDepartment || 'General Medicine',
          chiefComplaint: updatedConsultation.chiefComplaint || p.symptoms?.join(', ') || 'General Consultation',
          historyOfPresentIllness: updatedConsultation.historyOfPresentIllness || p.hpi || '',
          nurseTriageHPI: p.hpi || '',
          clinicalExamination: updatedConsultation.clinicalExamination || '',
          vitals: p.vitals,
          diagnoses: updatedConsultation.diagnoses || [],
          doctorNotes: updatedConsultation.doctorNotes || '',
          treatmentPlan: updatedConsultation.treatmentPlan || '',
          generalAdvice: updatedConsultation.generalAdvice || [],
          prescriptions: updatedConsultation.prescriptions || [],
          labOrders: updatedConsultation.labOrders || [],
          disposition: dispositionVal,
          outcomeType: updatedConsultation.outcomeType,
          draftStatus: updatedConsultation.draftStatus,
          followUp: updatedConsultation.followUp,
          referral: updatedConsultation.referral,
          discharge: updatedConsultation.discharge,
          pharmacyNote: updatedConsultation.pharmacyNote,
          createdAt: activeIdx >= 0 ? currentEncounters[activeIdx].createdAt : `${dateStr} ${timeStr}`,
        };

        if (activeIdx >= 0) {
          currentEncounters[activeIdx] = encounterPayload;
        } else {
          currentEncounters.push(encounterPayload);
        }

        const updatedTimeline =
          nextRoute === 'NONE'
            ? p.timeline
            : [
              ...p.timeline,
              {
                id: createTimelineId(),
                time: timeStr,
                title:
                  nextRoute === 'REFERRAL'
                    ? 'Specialist Referral Issued'
                    : `Doctor Consultation Updated`,
                description:
                  nextRoute === 'REFERRAL' && updatedConsultation.referral
                    ? `Referred to ${updatedConsultation.referral.department}${updatedConsultation.referral.specialistName
                      ? ` (${updatedConsultation.referral.specialistName})`
                      : ''
                    }.`
                    : `Clinical notes and diagnoses updated. Route: ${nextRoute}. Encounters recorded: ${currentEncounters.length}`,
                actor: data.doctor || p.doctor || effectiveUser?.name || currentUser?.name || 'Doctor',
                role: 'Doctor',
                stage: 'Doctor',
              },
            ];

        return {
          ...p,
          status: nextVisitStatus,
          visitStatus: nextVisitStatus,
          pharmacyStatus: nextPharmacyStatus,
          activeVisitId: resolvedConsultId,
          doctor: nextDoctor,
          department: nextDepartment,
          assignedDoctorId: nextAssignedDoctorId,
          pharmacyOrder: nextPharmacyOrder,
          consultation: updatedConsultation,
          encounters: currentEncounters,
          timeline: updatedTimeline,
        };
      })
    );

    const pat = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (pat) {
      addAuditLog(
        nextRoute === 'NONE' ? 'Saved Consultation Draft' : 'Updated Consultation',
        `Consultation ${resolvedConsultId} saved. Next route: ${nextRoute}.`,
        pat.id,
        pat.name
      );
      if (nextRoute === 'PHARMACY') {
        addNotification('New Prescription', `Rx sent to Pharmacy for ${pat.name}.`, 'info', pat.id);
      } else if (nextRoute === 'LAB') {
        addNotification('New Lab Order', `Lab investigations ordered for ${pat.name}.`, 'info', pat.id);
      } else if (nextRoute === 'REFERRAL' && data.referral) {
        addNotification(
          data.referral.referralMode === 'EXTERNAL'
            ? 'External Referral Ready for Check-Out'
            : 'Internal Specialist Referral',
          data.referral.referralMode === 'EXTERNAL'
            ? `${pat.name} cleared for Front Desk check-out & referral letter handover (${data.referral.department}).`
            : `${pat.name} transferred to ${data.referral.specialistName || data.referral.department} (${data.referral.department}) queue.`,
          'info',
          pat.id
        );
      } else if (nextRoute === 'FOLLOW_UP' && data.followUp) {
        const fuTime24 = normalizeTimeTo24h(data.followUp.time);
        const fuApptId = `APPT-FU-${pat.id}-${resolvedConsultId.replace(/[^A-Za-z0-9]/g, '').slice(-8)}`;
        const followUpAppt: AppointmentRecord = {
          id: fuApptId,
          hospitalId: pat.hospitalId || currentHospitalId,
          patientId: pat.id,
          patientNumber: pat.patientNumber || pat.id,
          patientName: pat.name,
          phone: pat.phone,
          department: pat.department,
          doctor: data.followUp.doctor || pat.doctor,
          appointmentDate: data.followUp.date,
          appointmentTime: fuTime24,
          timezone: data.followUp.timezone || hospitalTimezone,
          scheduledAtUtc:
            zonedDateTimeToUtcIso(
              data.followUp.date,
              fuTime24,
              data.followUp.timezone || hospitalTimezone
            ) || new Date().toISOString(),
          status: 'Scheduled',
          priority: pat.priority || 'Normal',
          symptoms: [data.followUp.reason || 'Follow-Up Visit'],
          notes: data.followUp.instructions || data.followUp.bringCheckNote || '',
          previousScheduleHistory: [],
          createdAt: nowIso,
          createdBy: data.followUp.doctor || pat.doctor || 'Doctor',
        };
        setAppointments((prev) => deduplicateById([followUpAppt, ...prev]));
        api.apiCreateAppointment(followUpAppt).catch(() => { });
      }

      if (computedRouteStatus === 'READY_FOR_CHECKOUT') {
        addNotification(
          'Ready for Front Desk Check-Out',
          `${pat.name} (${pat.token}) completed clinical care and is ready at Front Desk for billing & check-out.`,
          'success',
          pat.id
        );
      }
    }
    const syncedConsultationStatus: PatientStatus = computedRouteStatus;
    syncClinicalStatusToAppointments(patientId, syncedConsultationStatus, `Doctor consultation (${nextRoute})`);
    api
      .apiSaveConsultation(
        patientId,
        {
          ...data,
          consultationId: resolvedConsultId,
          doctorId: resolvedDoctorId,
          hospitalId: data.hospitalId || currentHospitalId,
          doctor: data.doctor || pat?.doctor || effectiveUser?.name || currentUser?.name || 'Attending Doctor',
        },
        nextRoute
      )
      .catch(() => { });
  };

  // Start New Consultation Visit (preserves all prior visits)
  const startNewConsultationVisit = (patientId: string, options?: { reason?: string; doctor?: string }) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;

        const currentEncounters = [...(p.encounters || [])];

        // Archive active consultation if not already saved
        if (p.consultation && (p.consultation.chiefComplaint || (p.consultation.diagnoses && p.consultation.diagnoses.length > 0))) {
          const alreadySaved = currentEncounters.some(
            (e) => e.chiefComplaint === p.consultation?.chiefComplaint && e.diagnoses?.length === p.consultation?.diagnoses?.length
          );
          if (!alreadySaved) {
            currentEncounters.push({
              id: `ENC-${p.id}-${String(currentEncounters.length + 1).padStart(2, '0')}`,
              patientId: p.id,
              visitNumber: currentEncounters.length + 1,
              visitDate: dateStr,
              visitTime: timeStr,
              doctorName: p.consultation.consultedBy || p.doctor,
              department: p.department,
              chiefComplaint: p.consultation.chiefComplaint,
              historyOfPresentIllness: p.consultation.historyOfPresentIllness,
              nurseTriageHPI: p.hpi || '',
              clinicalExamination: p.consultation.clinicalExamination,
              vitals: p.vitals,
              diagnoses: p.consultation.diagnoses,
              doctorNotes: p.consultation.doctorNotes,
              treatmentPlan: p.consultation.treatmentPlan,
              generalAdvice: p.consultation.generalAdvice,
              prescriptions: p.consultation.prescriptions,
              labOrders: p.consultation.labOrders,
              disposition: 'COMPLETED',
              followUp: p.consultation.followUp || null,
              discharge: p.consultation.discharge || null,
              createdAt: p.consultation.consultedAt || `${dateStr} ${timeStr}`,
            });
          }
        }

        const newVisitNumber = currentEncounters.length + 1;
        const newEncounterId = `ENC-${p.id}-${String(newVisitNumber).padStart(2, '0')}`;
        const newReason = options?.reason || 'Follow-up Consultation';
        const assignedDoc = options?.doctor || p.doctor || 'Dr. Arun Kumar';

        const newEncounter: PatientEncounter = {
          id: newEncounterId,
          patientId: p.id,
          visitNumber: newVisitNumber,
          visitDate: dateStr,
          visitTime: timeStr,
          doctorName: assignedDoc,
          department: p.department,
          chiefComplaint: newReason,
          historyOfPresentIllness: p.hpi || '',
          nurseTriageHPI: p.hpi || '',
          clinicalExamination: '',
          vitals: p.vitals,
          diagnoses: [],
          doctorNotes: `Consultation started for Visit #${newVisitNumber}.`,
          treatmentPlan: '',
          generalAdvice: [],
          prescriptions: [],
          labOrders: [],
          disposition: 'IN_CONSULTATION',
          createdAt: `${dateStr} ${timeStr}`,
        };

        const updatedEncounters = [...currentEncounters, newEncounter];

        const freshConsultation = {
          chiefComplaint: newReason,
          historyOfPresentIllness: p.hpi || '',
          nurseTriageHPI: p.hpi || '',
          clinicalExamination: '',
          diagnoses: [],
          doctorNotes: '',
          treatmentPlan: '',
          generalAdvice: [],
          prescriptions: [],
          labOrders: [],
          followUp: null,
          discharge: null,
          consultedAt: `${dateStr} ${timeStr}`,
          consultedBy: assignedDoc,
        };

        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: `New Visit #${newVisitNumber} Consultation Started`,
            description: `Started new medical encounter: "${newReason}". Preserved all ${currentEncounters.length} prior historical visit records.`,
            actor: assignedDoc,
            role: 'Doctor',
            stage: 'Doctor',
          },
        ];

        return {
          ...p,
          status: 'IN_CONSULTATION' as PatientStatus,
          visitStatus: 'IN_CONSULTATION' as PatientStatus,
          pharmacyStatus: 'NONE',
          activeVisitId: `CONS-${p.id}-${Date.now()}`,
          pharmacyOrder: null,
          billing: null,
          doctor: assignedDoc,
          consultation: freshConsultation,
          encounters: updatedEncounters,
          timeline: updatedTimeline,
        };
      })
    );

    const pat = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (pat) {
      addAuditLog('New Visit Started', `Started Visit #${(pat.encounters?.length || 0) + 1} consultation. All prior encounters intact.`, pat.id, pat.name);
      addNotification('New Visit Started', `New encounter opened for ${pat.name} (${pat.patientNumber || pat.id}).`, 'info', pat.id);
    }
    syncClinicalStatusToAppointments(patientId, 'IN_CONSULTATION', 'Doctor started consultation');
  };

  const getPatientEncounters = (patientId: string): PatientEncounter[] => {
    const pat = scopedPatients.find((p) => p.id === patientId || p.patientNumber === patientId);
    return pat?.encounters || [];
  };

  const dispensingInFlightRef = useRef<Set<string>>(new Set());
  const dispensedOrderKeysRef = useRef<Set<string>>(new Set());

  // 5. Pharmacy Workflow
  const updatePharmacyStatus = async (
    patientId: string,
    status: 'Preparing' | 'Ready' | 'Dispensed'
  ): Promise<{ success: boolean; error?: string }> => {
    const pat = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (!pat) {
      return { success: false, error: 'Patient prescription order not found.' };
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dispensedBy = effectiveUser?.name || currentUser?.name || 'Pharmacist';

    if (status !== 'Dispensed') {
      const targetPharmStatus = status === 'Ready' ? 'PHARMACY_READY' : 'PHARMACY_PENDING';
      setPatients((prev) =>
        prev.map((p) => {
          if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;
          const updatedTimeline = [
            ...p.timeline,
            {
              id: createTimelineId(),
              time: timeStr,
              title: `Pharmacy: Prescription ${status}`,
              description: `Medication order marked as ${status} by Pharmacy.`,
              actor: dispensedBy,
              role: 'Pharmacy',
              stage: 'Pharmacy',
            },
          ];
          return {
            ...p,
            pharmacyStatus: targetPharmStatus,
            pharmacyOrder: p.pharmacyOrder
              ? { ...p.pharmacyOrder, status: targetPharmStatus }
              : p.pharmacyOrder,
            timeline: updatedTimeline,
          };
        })
      );

      addAuditLog(`Prescription ${status}`, `Prescription marked as ${status}.`, pat.id, pat.name);
      if (status === 'Ready') {
        addNotification('Prescription Ready', `Medicines ready for ${pat.name} at Pharmacy Counter.`, 'success', pat.id);
      }
      api.apiFulfillPharmacyOrder(patientId, status, dispensedBy, currentHospitalId).catch(() => { });
      return { success: true };
    }

    const orderKey = `${currentHospitalId}::${patientId}::${pat.activeVisitId || pat.consultation?.consultationId || 'active'}`;
    const isAlreadyDispensed =
      pat.pharmacyStatus === 'DISPENSED' ||
      pat.pharmacyOrder?.status === 'DISPENSED' ||
      pat.status === 'COMPLETED' ||
      Boolean(pat.consultation?.stockDeducted) ||
      dispensedOrderKeysRef.current.has(orderKey);

    if (isAlreadyDispensed || dispensingInFlightRef.current.has(orderKey)) {
      return {
        success: false,
        error: 'This prescription order has already been dispensed. Duplicate stock deduction prevented.',
      };
    }

    dispensingInFlightRef.current.add(orderKey);
    try {
      const todayYmd = getHospitalDateTimeParts(Date.now(), hospitalTimezone).dateStr;
      const rxItems =
        (pat.pharmacyOrder?.items && pat.pharmacyOrder.items.length > 0
          ? pat.pharmacyOrder.items
          : pat.consultation?.prescriptions) || [];
      const currHospInventory = allPharmacyInventory.filter((item) => belongsToHospital(item.hospitalId));

      const validation = deductInventoryForPrescription({
        inventory: currHospInventory,
        prescriptions: rxItems,
        todayYmd,
        alreadyDispensed: false,
      });

      if (!validation.success) {
        return {
          success: false,
          error: validation.error || 'Requested quantity exceeds available pharmacy stock.',
        };
      }

      if (api.API_BASE_URL) {
        const apiRes = await api
          .apiFulfillPharmacyOrder(patientId, 'Dispensed', dispensedBy, currentHospitalId)
          .catch(
            () =>
              ({ success: false }) as {
                success: boolean;
                inventory?: PharmacyInventoryItem[];
                code?: string;
                error?: string;
              }
          );

        if (apiRes && apiRes.success) {
          if (Array.isArray((apiRes as any).inventory)) {
            const serverInv = (apiRes as any).inventory as PharmacyInventoryItem[];
            setAllPharmacyInventory((prev) => {
              const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
              return deduplicateById([
                ...otherHosp,
                ...serverInv.map((it) => ({ ...it, hospitalId: it.hospitalId || currentHospitalId })),
              ]);
            });
          } else {
            setAllPharmacyInventory((prev) => {
              const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
              const hospInv = prev.filter((item) => belongsToHospital(item.hospitalId));
              const res = deductInventoryForPrescription({
                inventory: hospInv,
                prescriptions: rxItems,
                todayYmd,
                alreadyDispensed: false,
              });
              return res.success ? deduplicateById([...otherHosp, ...res.updatedInventory]) : prev;
            });
          }
        } else {
          if (apiRes && Array.isArray((apiRes as any).inventory)) {
            const serverInv = (apiRes as any).inventory as PharmacyInventoryItem[];
            setAllPharmacyInventory((prev) => {
              const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
              return deduplicateById([
                ...otherHosp,
                ...serverInv.map((it) => ({ ...it, hospitalId: it.hospitalId || currentHospitalId })),
              ]);
            });
          }

          const serverCode = String((apiRes as any)?.code || '');
          const isServerRejection =
            ['INSUFFICIENT_STOCK', 'ALREADY_DISPENSED', 'BATCH_NOT_FOUND', 'INVALID_QUANTITY'].includes(serverCode) ||
            backendStatus === 'connected';

          if (isServerRejection) {
            return {
              success: false,
              error: (apiRes as any)?.error || 'Could not dispense prescription due to stock validation.',
            };
          }

          setAllPharmacyInventory((prev) => {
            const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
            const hospInv = prev.filter((item) => belongsToHospital(item.hospitalId));
            const res = deductInventoryForPrescription({
              inventory: hospInv,
              prescriptions: rxItems,
              todayYmd,
              alreadyDispensed: false,
            });
            return res.success ? deduplicateById([...otherHosp, ...res.updatedInventory]) : prev;
          });
        }
      } else {
        setAllPharmacyInventory((prev) => {
          const otherHosp = prev.filter((item) => !belongsToHospital(item.hospitalId));
          const hospInv = prev.filter((item) => belongsToHospital(item.hospitalId));
          const res = deductInventoryForPrescription({
            inventory: hospInv,
            prescriptions: rxItems,
            todayYmd,
            alreadyDispensed: false,
          });
          return res.success ? deduplicateById([...otherHosp, ...res.updatedInventory]) : prev;
        });
      }

      dispensedOrderKeysRef.current.add(orderKey);
      const nowIso = new Date().toISOString();

      setPatients((prev) =>
        prev.map((p) => {
          if (p.id !== patientId || !belongsToHospital(p.hospitalId)) return p;
          const preservedVisitStatus = resolvePharmacyDispenseTransition({
            hasPendingLabs: hasPendingLabOrders(p.consultation?.labOrders),
          });
          const updatedTimeline = [
            ...p.timeline,
            {
              id: createTimelineId(),
              time: timeStr,
              title: 'Pharmacy: Prescription Dispensed',
              description:
                validation.deductions.length > 0
                  ? `Medication order dispensed and stock deducted (${validation.deductions
                      .map((d) => `${d.medicineName}: -${d.deductedQty} ${d.unitType}`)
                      .join(', ')}).`
                  : 'Medication order marked as Dispensed by Pharmacy.',
              actor: dispensedBy,
              role: 'Pharmacy',
              stage: 'Pharmacy',
            },
          ];
          return {
            ...p,
            status: preservedVisitStatus,
            visitStatus: preservedVisitStatus,
            pharmacyStatus: 'DISPENSED',
            pharmacyOrder: p.pharmacyOrder
              ? {
                  ...p.pharmacyOrder,
                  status: 'DISPENSED',
                  dispensedAt: nowIso,
                  dispensedBy,
                }
              : p.pharmacyOrder,
            consultation: p.consultation
              ? {
                  ...p.consultation,
                  pharmacyLocked: true,
                  stockDeducted: true,
                  dispensedAt: nowIso,
                  dispensedBy,
                }
              : p.consultation,
            timeline: updatedTimeline,
          };
        })
      );

      const deductionAuditNote =
        validation.deductions.length > 0
          ? ` Stock deducted: ${validation.deductions
              .map((d) => `${d.medicineName} [${d.batchNumber}] ${d.previousStock} -> ${d.remainingStock} ${d.unitType}`)
              .join('; ')}.`
          : '';
      const postDispenseHasLabs = hasPendingLabOrders(pat.consultation?.labOrders);
      const postDispenseStatus = resolvePharmacyDispenseTransition({
        hasPendingLabs: postDispenseHasLabs,
      });
      addAuditLog('Prescription Dispensed', `Prescription marked as Dispensed (${postDispenseStatus}).${deductionAuditNote}`, pat.id, pat.name);
      addNotification(
        postDispenseHasLabs ? 'Medicines Dispensed (Lab Pending)' : 'Ready for Front Desk Check-Out',
        postDispenseHasLabs
          ? `Medicines dispensed to ${pat.name}. Diagnostic lab results still pending.`
          : `Medicines dispensed to ${pat.name}. Routed to Front Desk for consolidated billing & check-out.`,
        'success',
        pat.id
      );
      syncClinicalStatusToAppointments(patientId, postDispenseStatus, 'Pharmacy dispensed prescription');

      return { success: true };
    } finally {
      dispensingInFlightRef.current.delete(orderKey);
    }
  };

  // 6. Laboratory Workflow
  const updateLabOrder = (
    patientId: string,
    labOrderId: string,
    status: 'Sample Collected' | 'Processing' | 'Completed',
    results?: any[]
  ) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId) || !p.consultation?.labOrders) return p;

        const updatedOrders = p.consultation.labOrders.map((order) => {
          if (order.id !== labOrderId) return order;
          return {
            ...order,
            status,
            sampleCollectedAt: status === 'Sample Collected' || status === 'Completed' ? order.sampleCollectedAt || `2026-10-05 ${timeStr}` : order.sampleCollectedAt,
            completedAt: status === 'Completed' ? `2026-10-05 ${timeStr}` : order.completedAt,
            results: results || order.results,
          };
        });

        // Determine patient stage for the active visit
        const anyPending = updatedOrders.some((o) => o.status !== 'Completed');
        const nextStatus: PatientStatus = resolveLabUpdateTransition(anyPending);

        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: `Lab Test: ${status}`,
            description: `Investigation #${labOrderId} marked as ${status}.`,
            actor: effectiveUser?.name || currentUser?.name || 'Lab Technician',
            role: 'Laboratory',
            stage: 'Laboratory',
          },
        ];

        return {
          ...p,
          status: nextStatus,
          visitStatus: nextStatus,
          consultation: {
            ...p.consultation,
            labOrders: updatedOrders,
          },
          timeline: updatedTimeline,
        };
      })
    );

    const pat = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (pat) {
      addAuditLog(`Lab Order ${status}`, `Order #${labOrderId} marked as ${status}.`, pat.id, pat.name);
      if (status === 'Completed') {
        addNotification('Lab Results Ready', `Diagnostic reports published for ${pat.name}.`, 'success', pat.id);
      }
    }
    api.apiCompleteLabOrder(
      labOrderId,
      results || [],
      '',
      effectiveUser?.name || currentUser?.name || 'Lab Technician',
      status
    ).catch(() => { });
  };

  // 7. Follow-up Scheduler
  const schedulePatientFollowUp = (patientId: string, followUp: FollowUpDetails) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    let resolvedStatus: PatientStatus = 'READY_FOR_CHECKOUT';

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId) || !p.consultation) return p;
        const hasOpenPharm =
          p.pharmacyStatus === 'PHARMACY_PENDING' || p.pharmacyStatus === 'PHARMACY_READY';
        resolvedStatus = hasOpenPharm ? 'PHARMACY_PENDING' : 'READY_FOR_CHECKOUT';

        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: 'Follow-up Scheduled',
            description: `Next visit scheduled on ${followUp.date} at ${followUp.time} with ${followUp.doctor}. Reason: ${followUp.reason}. Routed for Front Desk check-out.`,
            actor: followUp.doctor || currentRole,
            role: 'Doctor',
            stage: 'Follow-up',
          },
        ];

        return {
          ...p,
          status: resolvedStatus,
          visitStatus: resolvedStatus,
          consultation: {
            ...p.consultation,
            followUp,
          },
          timeline: updatedTimeline,
        };
      })
    );

    const pat = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (pat) {
      addAuditLog('Follow-up Booked', `Booked for ${followUp.date} with ${followUp.doctor}.`, pat.id, pat.name);
      addNotification('Follow-up Scheduled · Ready for Check-Out', `Follow-up booked for ${pat.name} on ${followUp.date}. Routed to Front Desk check-out.`, 'info', pat.id);
    }
    syncClinicalStatusToAppointments(patientId, resolvedStatus, 'Follow-up scheduled; routed to Front Desk');
  };

  // 8. Discharge Workflow (routes back to Front Desk READY_FOR_CHECKOUT)
  const dischargePatientSummary = (patientId: string, discharge: DischargeDetails) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    let resolvedStatus: PatientStatus = 'READY_FOR_CHECKOUT';

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId || !belongsToHospital(p.hospitalId) || !p.consultation) return p;
        const hasOpenPharm =
          p.pharmacyStatus === 'PHARMACY_PENDING' || p.pharmacyStatus === 'PHARMACY_READY';
        resolvedStatus = hasOpenPharm ? 'PHARMACY_PENDING' : 'READY_FOR_CHECKOUT';

        const updatedTimeline = [
          ...p.timeline,
          {
            id: createTimelineId(),
            time: timeStr,
            title: 'Clinical Discharge Ready · Sent to Front Desk',
            description: `Condition: ${discharge.dischargeCondition}. Routed to Front Desk for consolidated billing & final check-out.`,
            actor: discharge.dischargedBy || currentRole,
            role: 'Doctor',
            stage: 'Discharge',
          },
        ];

        return {
          ...p,
          status: resolvedStatus,
          visitStatus: resolvedStatus,
          consultation: {
            ...p.consultation,
            discharge,
          },
          timeline: updatedTimeline,
        };
      })
    );

    const pat = patients.find((p) => p.id === patientId && belongsToHospital(p.hospitalId));
    if (pat) {
      addAuditLog('Clinical Care Completed', `Discharge summary prepared (${discharge.dischargeCondition}); routed to Front Desk.`, pat.id, pat.name);
      addNotification('Ready for Check-Out', `${pat.name} completed consultation and is ready at Front Desk for billing & check-out.`, 'success', pat.id);
    }
    syncClinicalStatusToAppointments(patientId, resolvedStatus, 'Clinical care completed; routed to Front Desk');
  };

  // Strict Tenant-Scoped Reset: only clears records belonging to the active hospital business
  const resetDemoData = () => {
    setPatients((prev) => {
      const next = prev.filter((p) => !belongsToHospital(p.hospitalId));
      try {
        localStorage.setItem(STORAGE_KEY_PATIENTS, JSON.stringify(next));
      } catch (e) { }
      return next;
    });
    setAppointments((prev) => {
      const next = prev.filter((a) => !belongsToHospital(a.hospitalId));
      try {
        localStorage.setItem(STORAGE_KEY_APPOINTMENTS, JSON.stringify(next));
      } catch (e) { }
      return next;
    });
    setDoctors((prev) => {
      const next = prev.filter((d) => !belongsToHospital(d.hospitalId));
      try {
        localStorage.setItem(STORAGE_KEY_DOCTORS, JSON.stringify(next));
      } catch (e) { }
      return next;
    });
    setAuditLogs((prev) => {
      const next = prev.filter((l) => !belongsToHospital(l.hospitalId));
      try {
        localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(next));
      } catch (e) { }
      return next;
    });
    setNotifications((prev) => {
      const next = prev.filter((n) => !belongsToHospital(n.hospitalId));
      try {
        localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(next));
      } catch (e) { }
      return next;
    });
    setSelectedPatientId(null);
    setPrintDoc(null);
  };

  const startDemoJourney = () => {
    setIsDemoJourneyRunning(true);
    setDemoJourneyStep(1);
  };

  const stopDemoJourney = () => {
    setIsDemoJourneyRunning(false);
    setDemoJourneyStep(0);
  };

  return (
    <EMRContext.Provider
      value={{
        patients: scopedPatients,
        doctors: scopedDoctors,
        currentRole,
        setCurrentRole,
        activeView,
        setActiveView,
        selectedPatientId,
        setSelectedPatientId,
        selectedPatient,
        globalSearch,
        setGlobalSearch,
        notifications: scopedNotifications,
        appointments: scopedAppointments,
        hospitalTimezone,
        dueAppointmentAlerts,
        focusedAppointmentId,
        setFocusedAppointmentId,
        dismissAppointmentAlert,
        auditLogs: scopedAuditLogs,
        printDoc,
        setPrintDoc,
        registerPatient,
        updatePatientProfile,
        updatePatientStatus,
        updateAppointment,
        updateAppointmentStatus,
        saveNurseVitals,
        updatePatientHPI,
        savePatientBilling,
        recordPatientPayment,
        checkOutPatient,
        findPatientsByPhone,
        findPatientByIdOrNumber,
        saveDoctorConsultation,
        pharmacyInventory: scopedPharmacyInventory,
        inventoryImportLogs: scopedInventoryImportLogs,
        syncPharmacyInventoryCsv,
        doctorRxFavorites,
        loadDoctorRxFavorites,
        saveDoctorRxFavorite,
        deleteDoctorRxFavorite,
        startNewConsultationVisit,
        getPatientEncounters,
        updatePharmacyStatus,
        updateLabOrder,
        schedulePatientFollowUp,
        dischargePatientSummary,
        addNotification,
        markNotificationRead,
        markAllNotificationsRead,
        addAuditLog,
        resetDemoData,
        addDoctor,
        updateDoctor,
        backendStatus,
        checkBackendStatus,
        isDemoJourneyRunning,
        demoJourneyStep,
        startDemoJourney,
        stopDemoJourney,
        setDemoJourneyStep,
      }}
    >
      {children}
    </EMRContext.Provider>
  );
};

export const useEMR = () => {
  const context = useContext(EMRContext);
  if (!context) {
    throw new Error('useEMR must be used within an EMRProvider');
  }
  return context;
};
