import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  FlaskConical,
  History,
  Info,
  Layers,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { useEMR } from '../../store/emrContext';
import { useAuth } from '../../store/authContext';
import { useAdmin } from '../../store/adminContext';
import {
  DiagnosisEntry,
  DischargeDetails,
  FollowUpDetails,
  LabOrder,
  Patient,
  PatientEncounter,
  PrescriptionItem,
  ReferralDetails,
} from '../../types/emr';
import { DIAGNOSES_DATA } from '../../data/diagnoses';
import { DEPARTMENTS_LIST } from '../../data/doctors';
import { LAB_TESTS_CATALOG } from '../../data/labTests';
import { AutocompleteOption, SmartAutocomplete } from '../autocomplete/SmartAutocomplete';
import { PatientHistoryModal } from '../common/PatientHistoryModal';
import { IcdExplainerModal } from './IcdExplainerModal';
import { DoctorQueueTab } from './DoctorQueueTab';
import {
  DEFAULT_EXAM_ITEMS,
  DoctorAssessmentSubTab,
  ExamItem,
} from './DoctorAssessmentSubTab';
import { DoctorPrescriptionSubTab } from './DoctorPrescriptionSubTab';
import {
  DoctorOutcomeSubTab,
  DoctorSpecialistOption,
  ExplicitDischargeStatus,
  OutcomeSectionKey,
} from './DoctorOutcomeSubTab';
import {
  FollowUpIntervalKey,
  isPrnOrComplexSchedule,
} from './prescriptionHelpers';
import { getHospitalDateTimeParts } from '../../utils/timezone';
import {
  buildPharmacyMedicineNote,
  groupInventoryByMedicine,
  parsePrescribedUnitCount,
  selectBestBatchForMedicine,
} from '../../utils/prescriptionPricingEngine';

type MainDoctorTab = 'queue' | 'workspace' | 'history' | 'templates';
type WorkspaceSubTab = 'assessment' | 'lab' | 'prescription' | 'outcome';

const WAITING_STATUSES: Patient['status'][] = [
  'WAITING_FOR_DOCTOR',
  'IN_CONSULTATION',
  'LAB_REPORT_READY',
  'LAB_COMPLETED',
  'REFERRED_WAITING',
];

const parseClinicalExamination = (
  raw?: string
): { items: ExamItem[]; note: string } => {
  const baseMap = new Map<string, boolean>();
  DEFAULT_EXAM_ITEMS.forEach((label) => baseMap.set(label, false));

  if (!raw || !raw.trim()) {
    return {
      items: Array.from(baseMap.entries()).map(([label, checked]) => ({ label, checked })),
      note: '',
    };
  }

  let findingsPart = '';
  let notePart = '';

  if (raw.includes('Findings:') || raw.includes('Note:')) {
    const segments = raw.split(' | ');
    segments.forEach((seg) => {
      const trimmed = seg.trim();
      if (trimmed.startsWith('Findings:')) {
        findingsPart = trimmed.replace(/^Findings:\s*/i, '');
      } else if (trimmed.startsWith('Note:')) {
        notePart = trimmed.replace(/^Note:\s*/i, '');
      } else if (trimmed) {
        notePart = notePart ? `${notePart} ${trimmed}` : trimmed;
      }
    });
  } else {
    notePart = raw.trim();
  }

  if (findingsPart) {
    findingsPart
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((label) => {
        baseMap.set(label, true);
      });
  }

  return {
    items: Array.from(baseMap.entries()).map(([label, checked]) => ({ label, checked })),
    note: notePart,
  };
};

const serializeClinicalExamination = (items: ExamItem[], note: string): string => {
  const checkedLabels = items.filter((item) => item.checked).map((item) => item.label);
  const parts: string[] = [];
  if (checkedLabels.length > 0) {
    parts.push(`Findings: ${checkedLabels.join(', ')}`);
  }
  if (note.trim()) {
    parts.push(`Note: ${note.trim()}`);
  }
  return parts.join(' | ');
};

const isElevatedBP = (sys?: number, dia?: number): boolean => {
  return (typeof sys === 'number' && sys >= 140) || (typeof dia === 'number' && dia >= 90);
};

const isFeverTemp = (temp?: number): boolean => {
  return typeof temp === 'number' && temp >= 100.4;
};

interface DoctorTemplatePreset {
  id: string;
  title: string;
  category: string;
  examFindings: string[];
  examNote: string;
  diagnosis: { code: string; name: string };
  advice: string[];
}

const DOCTOR_TEMPLATE_PRESETS: DoctorTemplatePreset[] = [
  {
    id: 'tpl-viral-fever',
    title: 'Viral Fever / Acute URI',
    category: 'General Medicine',
    examFindings: ['Throat (Clear / Congested)', 'Chest Clear', 'No Pedal Edema'],
    examNote: 'Hydrated, febrile/mild congestion, no focal consolidation.',
    diagnosis: { code: 'B34.9', name: 'Viral infection, unspecified' },
    advice: ['Adequate oral hydration', 'Rest for 48 hours', 'Monitor temperature 6th hourly'],
  },
  {
    id: 'tpl-gastritis',
    title: 'Acute Gastritis / Acid Peptic Disease',
    category: 'Gastroenterology',
    examFindings: ['Heart Beat (S1 S2 Normal)', 'Chest Clear', 'Abdominal Tenderness'],
    examNote: 'Mild epigastric tenderness, soft abdomen, normal bowel sounds.',
    diagnosis: { code: 'K29.70', name: 'Gastritis, unspecified' },
    advice: ['Avoid spicy & oily foods', 'Small frequent meals', 'Avoid lying down immediately after meals'],
  },
  {
    id: 'tpl-htn-review',
    title: 'Essential Hypertension Review',
    category: 'Chronic Care',
    examFindings: ['Heart Beat (S1 S2 Normal)', 'Chest Clear', 'No Pedal Edema'],
    examNote: 'Routine BP check and medication adherence review.',
    diagnosis: { code: 'I10', name: 'Essential (primary) hypertension' },
    advice: ['Low-sodium diet', 'Home BP monitoring log', 'Daily 30 min brisk walk'],
  },
  {
    id: 'tpl-dm-review',
    title: 'Type 2 Diabetes Follow-Up',
    category: 'Endocrinology',
    examFindings: ['Heart Beat (S1 S2 Normal)', 'Eye / Pupil Check (PERRLA)', 'No Pedal Edema'],
    examNote: 'Glycemic review, foot & retinal screening counselled.',
    diagnosis: { code: 'E11.9', name: 'Type 2 diabetes mellitus without complications' },
    advice: ['Balanced low-GI diet', 'Regular foot inspection', 'Check fasting & post-meal sugars'],
  },
];

export const DoctorView: React.FC = () => {
  const {
    patients,
    doctors,
    hospitalTimezone,
    selectedPatientId,
    setSelectedPatientId,
    updatePatientStatus,
    saveDoctorConsultation,
    pharmacyInventory,
    doctorRxFavorites,
    saveDoctorRxFavorite,
    deleteDoctorRxFavorite,
    startNewConsultationVisit,
    setPrintDoc,
  } = useEMR();
  const { currentUser, effectiveUser, effectiveRole, users } = useAuth();
  const { departments: adminDepartments, doctorProfiles, labTests, settings } = useAdmin();
  const activeLabTests = useMemo(() => labTests.filter((lt) => lt.isActive), [labTests]);
  const currencySymbol = settings.currencySymbol || '₹';

  // Top-level navigation: defaults to 1. Queue / Waiting Room
  const [mainTab, setMainTab] = useState<MainDoctorTab>('queue');
  const [workspaceSubTab, setWorkspaceSubTab] = useState<WorkspaceSubTab>('assessment');
  const [filterMyPatientsOnly, setFilterMyPatientsOnly] = useState<boolean>(
    effectiveRole === 'Doctor'
  );

  // Left-panel expandable history & modals
  const [isPastHistoryExpanded, setIsPastHistoryExpanded] = useState<boolean>(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [showIcdGuideModal, setShowIcdGuideModal] = useState<boolean>(false);

  // Consultation state
  const [chiefComplaint, setChiefComplaint] = useState<string>('');
  const [historyOfPresentIllness, setHistoryOfPresentIllness] = useState<string>('');
  const [examItems, setExamItems] = useState<ExamItem[]>(() =>
    DEFAULT_EXAM_ITEMS.map((label) => ({ label, checked: false }))
  );
  const [examNote, setExamNote] = useState<string>('');
  const [doctorNotes, setDoctorNotes] = useState<string>('');
  const [generalAdvice, setGeneralAdvice] = useState<string[]>([]);
  const [diagnoses, setDiagnoses] = useState<DiagnosisEntry[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([]);
  const [labOrders, setLabOrders] = useState<LabOrder[]>([]);

  // Outcome & closure state
  const [activeOutcomeSection, setActiveOutcomeSection] =
    useState<OutcomeSectionKey>('follow_up');
  const [followUpInterval, setFollowUpInterval] = useState<FollowUpIntervalKey | ''>('');
  const [followUpDate, setFollowUpDate] = useState<string>('');
  const [followUpTime, setFollowUpTime] = useState<string>('10:30 AM');
  const [followUpReason, setFollowUpReason] = useState<string>('');
  const [followUpBringNote, setFollowUpBringNote] = useState<string>('');
  const [followUpInstructions, setFollowUpInstructions] = useState<string>('');

  // Referral state
  const [referralDepartment, setReferralDepartment] = useState<string>('');
  const [referralSpecialistId, setReferralSpecialistId] = useState<string>('');
  const [referralSpecialistName, setReferralSpecialistName] = useState<string>('');
  const [referralReasons, setReferralReasons] = useState<string[]>([]);
  const [referralNotes, setReferralNotes] = useState<string>('');
  const [referralMode, setReferralMode] = useState<'INTERNAL' | 'EXTERNAL'>('INTERNAL');

  // Discharge state (status starts empty — never auto-marked Cured)
  const [dischargeAdviceChips, setDischargeAdviceChips] = useState<string[]>([]);
  const [dischargeAdditionalInstructions, setDischargeAdditionalInstructions] =
    useState<string>('');
  const [dischargeStatus, setDischargeStatus] = useState<ExplicitDischargeStatus>('');

  // Confirmation modal & duplicate-submission guard
  const [confirmSendState, setConfirmSendState] = useState<{
    open: boolean;
    explicitRoute?: 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'DISCHARGE';
  }>({ open: false });
  const [isSubmittingConsultation, setIsSubmittingConsultation] = useState<boolean>(false);
  const lastSubmittedSignatureRef = useRef<string | null>(null);

  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const doctorDisplayName = useMemo(() => {
    if (effectiveUser?.name) return effectiveUser.name;
    return 'Attending Doctor';
  }, [effectiveUser?.name]);

  const activeDoctorId = useMemo(
    () => effectiveUser?.id || currentUser?.id || 'DOC-ACTIVE',
    [effectiveUser?.id, currentUser?.id]
  );

  const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';

  const doctorScopedFavorites = useMemo(
    () =>
      doctorRxFavorites.filter(
        (f) =>
          f.doctorId === activeDoctorId &&
          (!f.hospitalId || f.hospitalId === currentHospitalId)
      ),
    [doctorRxFavorites, activeDoctorId, currentHospitalId]
  );

  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    adminDepartments
      .filter((d) => d.isActive)
      .forEach((d) => {
        if (d.name?.trim()) set.add(d.name.trim());
      });
    doctors.forEach((d) => {
      if (d.department?.trim()) set.add(d.department.trim());
    });
    doctorProfiles.forEach((d) => {
      if (d.department?.trim()) set.add(d.department.trim());
    });
    if (set.size === 0) {
      DEPARTMENTS_LIST.forEach((dept) => set.add(dept));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [adminDepartments, doctors, doctorProfiles]);

  const availableSpecialists = useMemo<DoctorSpecialistOption[]>(() => {
    const map = new Map<string, DoctorSpecialistOption>();
    const register = (id: string, name?: string, department?: string, spec?: string) => {
      const cleanName = (name || '').trim();
      if (!cleanName) return;
      const key = cleanName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id,
          name: cleanName,
          department: (department || 'General Medicine').trim(),
          specialization: spec,
        });
      }
    };

    doctors.forEach((d) => register(d.id, d.name, d.department, d.specialization));
    doctorProfiles.forEach((d) =>
      register(d.id, d.name, d.department, d.specialization)
    );
    users.forEach((u) => {
      if (u.role !== 'Doctor' || u.status !== 'ACTIVE') return;
      const uHosp = u.hospitalId || 'HOSP-001';
      if (uHosp !== currentHospitalId) return;
      register(u.id, u.name, u.department, 'Consultant Physician');
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [doctors, doctorProfiles, users, currentHospitalId]);

  const consultationDateYmd = useMemo(
    () => getHospitalDateTimeParts(Date.now(), hospitalTimezone).dateStr,
    [hospitalTimezone]
  );

  const waitingCount = useMemo(() => {
    const normalized = (effectiveUser?.name || '').trim().toLowerCase();
    const base =
      filterMyPatientsOnly && (normalized || activeDoctorId)
        ? patients.filter(
            (p) =>
              (activeDoctorId && p.assignedDoctorId === activeDoctorId) ||
              (normalized && (p.doctor || '').trim().toLowerCase() === normalized)
          )
        : patients;
    return base.filter((p) => {
      const vs = p.visitStatus || p.status;
      return (
        WAITING_STATUSES.includes(p.status) &&
        vs !== 'DISCHARGED' &&
        vs !== 'CLINICAL_COMPLETE' &&
        vs !== 'READY_FOR_CHECKOUT' &&
        vs !== 'CHECKED_OUT' &&
        vs !== 'IN_LAB' &&
        vs !== 'FOLLOW_UP_SCHEDULED'
      );
    }).length;
  }, [patients, filterMyPatientsOnly, effectiveUser?.name, activeDoctorId]);

  const activePatient = useMemo(() => {
    if (selectedPatientId) {
      const found = patients.find((p) => p.id === selectedPatientId);
      if (found) return found;
    }
    return undefined;
  }, [patients, selectedPatientId]);

  const activePatientEncounters: PatientEncounter[] = useMemo(() => {
    if (!activePatient) return [];
    return [...(activePatient.encounters || [])].sort(
      (a, b) => b.visitNumber - a.visitNumber
    );
  }, [activePatient]);

  // Sync consultation state whenever activePatient changes
  useEffect(() => {
    setSaveFeedback(null);

    if (!activePatient) {
      setChiefComplaint('');
      setHistoryOfPresentIllness('');
      setExamItems(DEFAULT_EXAM_ITEMS.map((label) => ({ label, checked: false })));
      setExamNote('');
      setDoctorNotes('');
      setGeneralAdvice([]);
      setDiagnoses([]);
      setPrescriptions([]);
      setLabOrders([]);
      return;
    }

    const c = activePatient.consultation;
    setChiefComplaint(
      c?.chiefComplaint || activePatient.symptoms?.join(', ') || ''
    );
    setHistoryOfPresentIllness(
      c?.historyOfPresentIllness ||
      activePatient.hpi ||
      activePatient.vitals?.historyOfPresentIllness ||
      ''
    );

    const parsedExam = parseClinicalExamination(c?.clinicalExamination);
    setExamItems(parsedExam.items);
    setExamNote(parsedExam.note);

    setDoctorNotes(c?.doctorNotes || '');
    setGeneralAdvice(c?.generalAdvice || []);
    setDiagnoses(c?.diagnoses || []);
    setPrescriptions(c?.prescriptions || []);
    setLabOrders(c?.labOrders || []);

    lastSubmittedSignatureRef.current = null;

    if (c?.outcomeType) {
      setActiveOutcomeSection(c.outcomeType);
    } else if (c?.referral) {
      setActiveOutcomeSection('referral');
    } else if (c?.discharge) {
      setActiveOutcomeSection('discharge');
    } else {
      setActiveOutcomeSection('follow_up');
    }

    if (c?.followUp) {
      setFollowUpInterval((c.followUp.intervalLabel as FollowUpIntervalKey) || '');
      setFollowUpDate(c.followUp.date || '');
      setFollowUpTime(c.followUp.time || '10:30 AM');
      setFollowUpReason(c.followUp.reason || '');
      setFollowUpBringNote(c.followUp.bringCheckNote || '');
      setFollowUpInstructions(c.followUp.instructions || '');
    } else {
      setFollowUpInterval('');
      setFollowUpDate('');
      setFollowUpTime('10:30 AM');
      setFollowUpReason('');
      setFollowUpBringNote('');
      setFollowUpInstructions('');
    }

    if (c?.referral) {
      setReferralDepartment(c.referral.department || '');
      setReferralSpecialistId(c.referral.specialistId || '');
      setReferralSpecialistName(c.referral.specialistName || '');
      setReferralReasons(c.referral.reasons || []);
      setReferralNotes(c.referral.notes || '');
      setReferralMode(c.referral.referralMode || 'INTERNAL');
    } else {
      setReferralDepartment('');
      setReferralSpecialistId('');
      setReferralSpecialistName('');
      setReferralReasons([]);
      setReferralNotes('');
      setReferralMode('INTERNAL');
    }

    if (c?.discharge) {
      setDischargeAdviceChips(c.discharge.dischargeAdvice || []);
      setDischargeAdditionalInstructions(c.discharge.additionalInstructions || '');
      setDischargeStatus(
        (c.discharge.outcomeStatus as ExplicitDischargeStatus) || ''
      );
    } else {
      setDischargeAdviceChips([]);
      setDischargeAdditionalInstructions('');
      setDischargeStatus('');
    }
  }, [activePatient?.id]);

  // Keep lab results and locked Rx synced when Lab or Pharmacy updates the active visit
  useEffect(() => {
    if (!activePatient) return;
    if (activePatient.consultation?.labOrders) {
      setLabOrders(activePatient.consultation.labOrders);
    }
  }, [activePatient?.id, activePatient?.consultation?.labOrders]);

  useEffect(() => {
    if (!activePatient) return;
    if (
      activePatient.consultation?.pharmacyLocked &&
      activePatient.consultation?.prescriptions
    ) {
      setPrescriptions(activePatient.consultation.prescriptions);
    }
  }, [
    activePatient?.id,
    activePatient?.consultation?.pharmacyLocked,
    activePatient?.consultation?.prescriptions,
  ]);

  // Keyboard shortcut Alt+H to open longitudinal chart modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'h' || e.key === 'H')) {
        if (activePatient) {
          e.preventDefault();
          setIsHistoryModalOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePatient]);

  const showToast = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => {
      setSaveFeedback((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  // Queue interaction: start or continue consultation
  const handleStartConsultationFromQueue = (patient: Patient) => {
    setSelectedPatientId(patient.id);
    if (patient.status === 'WAITING_FOR_DOCTOR' || patient.status === 'REFERRED_WAITING') {
      updatePatientStatus(
        patient.id,
        'IN_CONSULTATION',
        patient.status === 'REFERRED_WAITING'
          ? `Specialist referral accepted by ${doctorDisplayName}`
          : `Consultation started by ${doctorDisplayName}`
      );
    }
    setMainTab('workspace');
    const hasCompletedLabs =
      patient.status === 'LAB_REPORT_READY' ||
      patient.status === 'LAB_COMPLETED' ||
      Boolean(patient.consultation?.labOrders?.some((l) => l.status === 'Completed'));
    setWorkspaceSubTab(hasCompletedLabs ? 'lab' : 'assessment');
  };

  const handleViewHistoryFromQueue = (patient: Patient) => {
    setSelectedPatientId(patient.id);
    setIsHistoryModalOpen(true);
  };

  // Clinical examination handlers
  const handleToggleExamItem = (label: string) => {
    setExamItems((prev) =>
      prev.map((item) =>
        item.label === label ? { ...item, checked: !item.checked } : item
      )
    );
  };

  const handleAddExamItem = (rawLabel: string) => {
    const trimmed = rawLabel.trim();
    if (!trimmed) return;
    setExamItems((prev) => {
      const idx = prev.findIndex(
        (item) => item.label.toLowerCase() === trimmed.toLowerCase()
      );
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, checked: true } : item));
      }
      return [...prev, { label: trimmed, checked: true }];
    });
  };

  // Diagnosis handlers
  const handleAddDiagnosis = (name: string, code?: string) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const matchedIcd = DIAGNOSES_DATA.find(
      (d) =>
        (code && d.code.toLowerCase() === code.toLowerCase()) ||
        d.name.toLowerCase() === trimmedName.toLowerCase()
    );

    const resolvedCode = code || matchedIcd?.code || 'CUSTOM';
    const resolvedName = matchedIcd?.name || trimmedName;

    setDiagnoses((prev) => {
      const exists = prev.some(
        (d) =>
          d.name.toLowerCase() === resolvedName.toLowerCase() &&
          d.code.toLowerCase() === resolvedCode.toLowerCase()
      );
      if (exists) return prev;
      const defaultType: 'Primary' | 'Secondary' =
        prev.length === 0 ? 'Primary' : 'Secondary';
      return [
        ...prev,
        {
          code: resolvedCode,
          name: resolvedName,
          type: defaultType,
          notes: 'Confirmed',
        },
      ];
    });
  };

  const handleToggleDiagnosisType = (
    index: number,
    nextType: 'Primary' | 'Secondary'
  ) => {
    setDiagnoses((prev) =>
      prev.map((d, i) => (i === index ? { ...d, type: nextType } : d))
    );
  };

  const handleToggleDiagnosisStatus = (
    index: number,
    nextStatus: 'Suspected' | 'Confirmed'
  ) => {
    setDiagnoses((prev) =>
      prev.map((d, i) => (i === index ? { ...d, notes: nextStatus } : d))
    );
  };

  const handleRemoveDiagnosis = (index: number) => {
    setDiagnoses((prev) => prev.filter((_, i) => i !== index));
  };

  // Lab order handlers (only Active lab tests from Admin Lab Tests Catalogue)
  const handleAddLabOrderByName = (
    testName: string,
    urgency: 'Routine' | 'Stat' = 'Routine'
  ) => {
    const trimmed = testName.trim();
    if (!trimmed) return;
    const match = activeLabTests.find(
      (t) =>
        t.name.toLowerCase() === trimmed.toLowerCase() ||
        t.testCode.toLowerCase() === trimmed.toLowerCase()
    );

    setLabOrders((prev) => {
      if (prev.some((o) => o.testName.toLowerCase() === (match?.name || trimmed).toLowerCase())) {
        return prev;
      }
      const newOrder: LabOrder = {
        id: `LAB-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        testName: match?.name || trimmed,
        category: match?.category || 'General Lab',
        urgency,
        orderedBy: doctorDisplayName,
        orderedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        status: 'Ordered',
      };
      return [...prev, newOrder];
    });
  };

  const handleRemoveLabOrder = (id: string) => {
    setLabOrders((prev) => prev.filter((o) => o.id !== id));
  };

  const labTestOptions: AutocompleteOption[] = useMemo(
    () =>
      activeLabTests.map((t) => ({
        value: t.name,
        label: t.name,
        category: `${t.category} · ${t.sampleType}`,
        secondary: `${currencySymbol}${t.price.toFixed(0)} · ${t.turnaroundTime || 'Same day'}`,
        meta: t,
      })),
    [activeLabTests, currencySymbol]
  );

  const handleCopyPrescriptionsFromEncounter = (items: PrescriptionItem[]) => {
    if (!items || items.length === 0) return;
    const cloned = items.map((item, idx) => ({
      ...item,
      id: `RX-COPY-${Date.now()}-${idx}`,
    }));
    setPrescriptions((prev) => [...prev, ...cloned]);
    setMainTab('workspace');
    setWorkspaceSubTab('prescription');
    showToast(`Copied ${cloned.length} medication(s) into e-Prescription.`);
  };

  const handleToggleReferralReason = (reason: string) => {
    setReferralReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
  };

  const handleToggleDischargeAdviceChip = (chip: string) => {
    setDischargeAdviceChips((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  };

  const buildConsultationPayload = (draftStatus: 'DRAFT' | 'SUBMITTED' = 'DRAFT') => {
    if (!activePatient) return {};
    const consultationId =
      activePatient.consultation?.consultationId ||
      `CONS-${activePatient.id}-${Date.now()}`;

    const followUpPayload: FollowUpDetails | null = followUpDate
      ? {
          date: followUpDate,
          time: followUpTime || '10:30 AM',
          doctor: activePatient.doctor || doctorDisplayName,
          doctorId: activeDoctorId,
          consultationId,
          reason: followUpReason.trim() || followUpBringNote.trim() || 'Follow-up clinical review',
          instructions: followUpInstructions.trim(),
          bringCheckNote: followUpBringNote.trim(),
          intervalLabel: followUpInterval || 'Custom',
          timezone: hospitalTimezone,
          scheduledAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }
      : null;

    const referralPayload: ReferralDetails | null = referralDepartment
      ? {
          id: activePatient.consultation?.referral?.id || `REF-${activePatient.id}-${Date.now()}`,
          patientId: activePatient.id,
          consultationId,
          referringDoctorId: activeDoctorId,
          referringDoctor: activePatient.doctor || doctorDisplayName,
          department: referralDepartment,
          specialistId: referralSpecialistId || undefined,
          specialistName: referralSpecialistName,
          reasons: referralReasons,
          notes: referralNotes.trim(),
          referredAt: new Date().toISOString(),
          referralMode,
          status: draftStatus === 'DRAFT' ? 'Pending' : 'Sent',
          hospitalId: currentHospitalId,
        }
      : null;

    const dischargePayload: DischargeDetails | null =
      dischargeStatus ||
      dischargeAdviceChips.length > 0 ||
      dischargeAdditionalInstructions.trim()
        ? {
            dischargedAt: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            dischargedBy: activePatient.doctor || doctorDisplayName,
            doctorId: activeDoctorId,
            consultationId,
            dischargeCondition: dischargeStatus || 'Improved',
            outcomeStatus: dischargeStatus || undefined,
            dischargeAdvice: dischargeAdviceChips,
            additionalInstructions: dischargeAdditionalInstructions.trim(),
            dietAdvice: dischargeAdviceChips.includes('Maintain Healthy Diet')
              ? 'Maintain healthy balanced diet and hydration.'
              : 'Balanced diet as tolerated.',
            emergencyInstructions:
              dischargeAdviceChips
                .filter(
                  (c) =>
                    c.toLowerCase().includes('return') ||
                    c.toLowerCase().includes('immediate') ||
                    c.toLowerCase().includes('persist')
                )
                .join('; ') ||
              dischargeAdditionalInstructions.trim() ||
              'Return promptly if symptoms worsen.',
          }
        : null;

    const enrichedPrescriptions = prescriptions.map((rx) => {
      const grouped = groupInventoryByMedicine(pharmacyInventory, consultationDateYmd);
      const matchedGroup = grouped.find(
        (g) =>
          (rx.medicineCode && g.medicineCode === rx.medicineCode) ||
          g.medicineName.toLowerCase() === rx.medicine.trim().toLowerCase()
      );
      const batch = matchedGroup
        ? matchedGroup.allBatches.find((b) => b.batchNumber === rx.batchNumber) ||
          selectBestBatchForMedicine(matchedGroup.allBatches, consultationDateYmd) ||
          matchedGroup.allBatches[0]
        : undefined;
      const qtyCount = parsePrescribedUnitCount(rx);
      if (!batch) {
        return {
          ...rx,
          prescribedQtyNum: qtyCount,
        };
      }
      return {
        ...rx,
        medicineCode: rx.medicineCode || batch.medicineCode,
        genericName: rx.genericName || batch.genericName,
        batchNumber: rx.batchNumber || batch.batchNumber,
        expiryDate: rx.expiryDate || batch.expiryDate,
        unitType: rx.unitType || batch.unitType,
        buyingCost: typeof rx.buyingCost === 'number' ? rx.buyingCost : batch.buyingCost,
        retailUnitPrice:
          typeof rx.retailUnitPrice === 'number' ? rx.retailUnitPrice : batch.retailPrice,
        prescribedQtyNum: qtyCount,
      };
    });

    const effectivePrescriptions =
      activePatient.consultation?.pharmacyLocked &&
      activePatient.consultation?.prescriptions &&
      activePatient.consultation.prescriptions.length > 0
        ? activePatient.consultation.prescriptions
        : enrichedPrescriptions;

    const pharmacyNote =
      effectivePrescriptions.length > 0
        ? buildPharmacyMedicineNote({
            patientId: activePatient.id,
            patientNumber: activePatient.patientNumber || activePatient.token || activePatient.id,
            patientName: activePatient.name,
            visitId: consultationId,
            doctorName: activePatient.doctor || doctorDisplayName,
            doctorId: activeDoctorId,
            prescriptions: effectivePrescriptions,
          })
        : null;

    return {
      consultationId,
      doctorId: activeDoctorId,
      doctor: activePatient.doctor || doctorDisplayName,
      hospitalId: currentHospitalId,
      draftStatus,
      outcomeType: activeOutcomeSection,
      chiefComplaint: chiefComplaint.trim() || activePatient.symptoms?.join(', ') || '',
      historyOfPresentIllness: historyOfPresentIllness.trim(),
      clinicalExamination: serializeClinicalExamination(examItems, examNote),
      diagnoses,
      doctorNotes: doctorNotes.trim(),
      generalAdvice: Array.from(new Set([...generalAdvice, ...dischargeAdviceChips])),
      prescriptions: effectivePrescriptions,
      labOrders,
      followUp: followUpPayload,
      referral: referralPayload,
      discharge: dischargePayload,
      pharmacyNote,
      pharmacyLocked: activePatient.consultation?.pharmacyLocked,
      pharmacySentAt: activePatient.consultation?.pharmacySentAt,
      stockDeducted: activePatient.consultation?.stockDeducted,
    };
  };

  const handleSaveDraft = () => {
    if (!activePatient) return;
    saveDoctorConsultation(
      activePatient.id,
      buildConsultationPayload('DRAFT'),
      'NONE'
    );
    showToast(`Draft saved for ${activePatient.name} (${activePatient.token}).`);
  };

  const handlePrintRx = () => {
    if (!activePatient) return;
    saveDoctorConsultation(
      activePatient.id,
      buildConsultationPayload('DRAFT'),
      'NONE'
    );
    setPrintDoc({ type: 'prescription', patientId: activePatient.id });
  };

  const handlePreviewPharmacyNote = () => {
    if (!activePatient) return;
    saveDoctorConsultation(
      activePatient.id,
      buildConsultationPayload('DRAFT'),
      'NONE'
    );
    setPrintDoc({ type: 'pharmacyNote', patientId: activePatient.id });
  };

  const handleRequestCompleteAndSend = (
    explicitRoute?: 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'DISCHARGE'
  ) => {
    if (!activePatient || isSubmittingConsultation) return;
    setConfirmSendState({ open: true, explicitRoute });
  };

  const resolveIntendedRoute = (
    explicitRoute?: 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'DISCHARGE'
  ): 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'DISCHARGE' => {
    if (explicitRoute) return explicitRoute;
    if (workspaceSubTab === 'outcome') {
      if (activeOutcomeSection === 'follow_up') return 'FOLLOW_UP';
      if (activeOutcomeSection === 'referral') return 'REFERRAL';
      return 'DISCHARGE';
    }
    if (prescriptions.length > 0) return 'PHARMACY';
    if (labOrders.length > 0) return 'LAB';
    if (followUpDate) return 'FOLLOW_UP';
    if (referralDepartment) return 'REFERRAL';
    return 'DISCHARGE';
  };

  const computeSubmissionSignature = (
    route: 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'DISCHARGE'
  ): string =>
    JSON.stringify({
      pid: activePatient?.id,
      route,
      diagnoses,
      prescriptions,
      labOrders,
      followUpDate,
      followUpBringNote,
      followUpInstructions,
      referralDepartment,
      referralSpecialistName,
      referralReasons,
      referralNotes,
      referralMode,
      dischargeStatus,
      dischargeAdviceChips,
      dischargeAdditionalInstructions,
    });

  const confirmValidationError = useMemo(() => {
    if (!confirmSendState.open) return null;
    const route = resolveIntendedRoute(confirmSendState.explicitRoute);

    // Prevent incomplete PRN or manual medication submission + enforce live pharmacy stock guard
    const groupedStock = groupInventoryByMedicine(pharmacyInventory, consultationDateYmd);
    const batchUsage = new Map<string, number>();

    for (const rx of prescriptions) {
      if (!rx.medicine.trim()) {
        return 'Each medication card must have a medicine name.';
      }
      if (!rx.dosage.trim() || !rx.frequency.trim() || !rx.duration.trim()) {
        return `Complete Dose, Frequency, and Duration for "${rx.medicine}" before submitting.`;
      }
      if (isPrnOrComplexSchedule(rx.frequency) && !(rx.quantity || '').trim()) {
        return `Enter manual Quantity for "${rx.medicine}" because it uses an As Needed (PRN) schedule.`;
      }

      const matchedGroup = groupedStock.find(
        (g) =>
          (rx.medicineCode && g.medicineCode === rx.medicineCode) ||
          g.medicineName.toLowerCase() === rx.medicine.trim().toLowerCase()
      );
      if (matchedGroup) {
        const batch =
          matchedGroup.allBatches.find((b) => b.batchNumber === rx.batchNumber) ||
          selectBestBatchForMedicine(matchedGroup.allBatches, consultationDateYmd) ||
          matchedGroup.allBatches[0];
        if (!batch) {
          return `No valid inventory batch found for "${rx.medicine}".`;
        }
        if (batch.expiryDate < consultationDateYmd) {
          return `Selected batch ${batch.batchNumber} for "${rx.medicine}" is expired (${batch.expiryDate}). Select a valid batch.`;
        }
        if (batch.availableStock <= 0) {
          return `"${rx.medicine}" (Batch ${batch.batchNumber}) is out of stock (0 ${batch.unitType}).`;
        }
        const key = `${batch.medicineCode}::${batch.batchNumber}`;
        const nextTotal = (batchUsage.get(key) || 0) + parsePrescribedUnitCount(rx);
        batchUsage.set(key, nextTotal);
        if (nextTotal > batch.availableStock) {
          return `Prescribed quantity (${nextTotal} ${batch.unitType}) for "${rx.medicine}" exceeds available stock (${batch.availableStock} ${batch.unitType}) in Batch ${batch.batchNumber}.`;
        }
      }
    }

    if (route === 'PHARMACY' && prescriptions.length === 0) {
      return 'Add at least one medication before sending directly to Pharmacy.';
    }
    if (route === 'LAB' && labOrders.length === 0) {
      return 'Order at least one diagnostic test before sending to Laboratory.';
    }
    if (route === 'FOLLOW_UP' && !followUpDate) {
      return 'Select a Follow-Up Date (or click a quick interval chip like +3 Days) before confirming Follow-Up closure.';
    }
    if (
      route === 'REFERRAL' &&
      (!referralDepartment ||
        (referralReasons.length === 0 && !referralNotes.trim() && !referralSpecialistName))
    ) {
      return 'Select a Target Department and at least one Referral Reason or Specialist/Note before issuing a referral.';
    }
    if (route === 'DISCHARGE' && !dischargeStatus) {
      if (prescriptions.length === 0 && labOrders.length === 0) {
        return 'Select an explicit Discharge Status in 4. Outcome & Closure (or add Rx / Lab orders) before completing the consultation.';
      }
    }

    const sig = computeSubmissionSignature(route);
    if (lastSubmittedSignatureRef.current === sig) {
      return 'These exact consultation details were already submitted. Modify a field before submitting again.';
    }

    return null;
  }, [
    confirmSendState,
    workspaceSubTab,
    activeOutcomeSection,
    prescriptions,
    labOrders,
    followUpDate,
    followUpBringNote,
    followUpInstructions,
    referralDepartment,
    referralReasons,
    referralNotes,
    referralMode,
    referralSpecialistName,
    dischargeStatus,
    dischargeAdviceChips,
    dischargeAdditionalInstructions,
    diagnoses,
    activePatient?.id,
  ]);

  const handleConfirmCompleteAndSend = () => {
    if (!activePatient || isSubmittingConsultation || confirmValidationError) return;
    setIsSubmittingConsultation(true);

    try {
      const targetRoute = resolveIntendedRoute(confirmSendState.explicitRoute);
      const sig = computeSubmissionSignature(targetRoute);
      const payload = buildConsultationPayload('SUBMITTED');
      saveDoctorConsultation(activePatient.id, payload, targetRoute);
      lastSubmittedSignatureRef.current = sig;

      const routeMessages: Record<typeof targetRoute, string> = {
        PHARMACY: `Rx locked & sent to Pharmacy (PHARMACY PENDING) for ${activePatient.name}. Dispensing will route to Front Desk Check-Out.`,
        LAB: `Diagnostic orders sent to Laboratory (IN LAB) for ${activePatient.name}. Patient will return to Doctor once reports are ready.`,
        FOLLOW_UP: `Follow-up scheduled (${followUpDate}) & routed to Front Desk Check-Out for ${activePatient.name}.`,
        REFERRAL:
          referralMode === 'EXTERNAL'
            ? `External referral prepared (${referralDepartment}) & routed to Front Desk Check-Out for ${activePatient.name}.`
            : `Transferred internally to ${referralSpecialistName || referralDepartment} (${referralDepartment}) queue.`,
        DISCHARGE:
          prescriptions.length > 0 && activePatient.pharmacyStatus !== 'DISPENSED'
            ? `Discharge saved & Rx sent to Pharmacy for ${activePatient.name}; Pharmacy dispense will route to Front Desk Check-Out.`
            : `Clinical care complete (${dischargeStatus || 'Discharged'}) — ${activePatient.name} routed to Front Desk Check-Out.`,
      };
      showToast(routeMessages[targetRoute]);
      setConfirmSendState({ open: false });
      if (targetRoute !== 'PHARMACY') {
        setSelectedPatientId(null);
        setMainTab('queue');
      }
    } finally {
      setIsSubmittingConsultation(false);
    }
  };

  const handleApplyTemplate = (tpl: DoctorTemplatePreset) => {
    if (!activePatient) {
      showToast('Select a patient from the Queue first to apply a template.');
      return;
    }
    setExamItems((prev) => {
      const map = new Map(prev.map((item) => [item.label, item.checked]));
      tpl.examFindings.forEach((f) => map.set(f, true));
      return Array.from(map.entries()).map(([label, checked]) => ({ label, checked }));
    });
    setExamNote(tpl.examNote);
    handleAddDiagnosis(tpl.diagnosis.name, tpl.diagnosis.code);
    setGeneralAdvice((prev) => Array.from(new Set([...prev, ...tpl.advice])));
    setMainTab('workspace');
    setWorkspaceSubTab('assessment');
    showToast(`Applied template "${tpl.title}" to ${activePatient.name}.`);
  };

  const allergyList = (activePatient?.vitals?.allergies || [])
    .map((a) => a.trim())
    .filter((a) => a && a.toUpperCase() !== 'NKDA' && a.toLowerCase() !== 'none');

  const isAllergyFlagged = allergyList.length > 0;

  const chronicHistoryList = (activePatient?.vitals?.medicalHistory || [])
    .map((m) => m.trim())
    .filter(Boolean);

  const pastVisitCount =
    (activePatient?.encounters?.length || 0) +
    (activePatient?.pastVisits?.length || 0);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50/70">
      {/* Top Doctor Module Navigation Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand & Active Doctor Context */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white font-extrabold text-sm flex items-center justify-center shadow-2xs shrink-0">
              M+
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                  MedPulse EMR
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                  Doctor View
                </span>
              </div>
              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                <span>Nurse → Doctor → Lab / Pharmacy / Disposition</span>
                <span className="text-slate-300">•</span>
                <span className="font-semibold text-teal-700">
                  Active Doctor: {doctorDisplayName}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Main Tabs */}
          <nav
            aria-label="Doctor workspace navigation"
            className="flex flex-wrap items-center gap-1.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setMainTab('queue')}
              className={`px-3.5 py-2 rounded-xl border transition-all inline-flex items-center gap-2 cursor-pointer ${mainTab === 'queue'
                ? 'border-teal-300 bg-teal-50 text-teal-800 shadow-2xs'
                : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              <span>1. Queue / Waiting Room</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold font-mono ${mainTab === 'queue'
                  ? 'bg-teal-700 text-white'
                  : 'bg-teal-100 text-teal-800'
                  }`}
              >
                {waitingCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMainTab('workspace')}
              className={`px-3.5 py-2 rounded-xl border transition-all cursor-pointer ${mainTab === 'workspace'
                ? 'border-teal-300 bg-teal-50 text-teal-800 shadow-2xs'
                : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              2. Consultation Workspace
            </button>

            <button
              type="button"
              onClick={() => setMainTab('history')}
              className={`px-3.5 py-2 rounded-xl border transition-all cursor-pointer ${mainTab === 'history'
                ? 'border-teal-300 bg-teal-50 text-teal-800 shadow-2xs'
                : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              3. Patient History &amp; Reports
            </button>

            <button
              type="button"
              onClick={() => setMainTab('templates')}
              className={`px-3.5 py-2 rounded-xl border transition-all cursor-pointer ${mainTab === 'templates'
                ? 'border-teal-300 bg-teal-50 text-teal-800 shadow-2xs'
                : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              4. Doctor Templates
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
        {/* TAB 1: Queue / Waiting Room */}
        {mainTab === 'queue' && (
          <DoctorQueueTab
            patients={patients}
            doctorId={activeDoctorId}
            doctorName={effectiveUser?.name}
            filterMyPatientsOnly={filterMyPatientsOnly}
            onToggleMyPatients={setFilterMyPatientsOnly}
            onStartConsultation={handleStartConsultationFromQueue}
            onViewHistory={handleViewHistoryFromQueue}
          />
        )}

        {/* TAB 2: Consultation Workspace */}
        {mainTab === 'workspace' && (
          <>
            {!activePatient ? (
              <div className="bg-white border border-slate-200 rounded-2xl py-20 px-6 text-center shadow-2xs">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 text-teal-700 mx-auto flex items-center justify-center mb-3">
                  <Stethoscope className="w-6 h-6" />
                </div>
                <h2 className="text-base font-bold text-slate-900">
                  No Patient Selected for Consultation
                </h2>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Select a waiting patient from the Queue / Waiting Room to open their vitals, chief complaint, nurse notes, and consultation workspace.
                </p>
                <button
                  type="button"
                  onClick={() => setMainTab('queue')}
                  className="mt-4 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Go to 1. Queue / Waiting Room</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT PANEL: Patient Details, Nurse Vitals, Chief Complaint/Notes, Expandable Past History */}
                <aside className="lg:col-span-4 space-y-4">
                  {/* 1. Patient Basic Details Card */}
                  <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-slate-900 truncate">
                          {activePatient.name}
                        </h2>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {activePatient.age} yrs · {activePatient.gender} ·{' '}
                          <span className="font-mono">
                            {activePatient.patientNumber || activePatient.id}
                          </span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 font-mono text-xs font-bold shrink-0">
                        Token {activePatient.token}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 pt-1 border-t border-slate-100">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono">
                          {activePatient.phone || 'Phone not recorded'}
                        </span>
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {activePatient.department}
                      </span>
                    </div>

                    {/* Allergy Pill */}
                    <div>
                      {isAllergyFlagged ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Allergy: {allergyList.join(', ')}</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>NKDA (No Known Drug Allergy)</span>
                        </div>
                      )}
                    </div>

                    {/* Quick actions: back to queue / start new encounter */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setMainTab('queue')}
                        className="text-slate-600 hover:text-teal-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                        <span>Back to Queue</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          startNewConsultationVisit(activePatient.id, {
                            doctor: doctorDisplayName,
                          })
                        }
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Archive current consultation & begin a fresh visit"
                      >
                        <Plus className="w-3 h-3" />
                        <span>New Visit (Visit {(activePatient.encounters?.length || 0) + 1})</span>
                      </button>
                    </div>
                  </section>

                  {/* 2. Nurse Vitals Card (Read-only with placeholders) */}
                  <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-teal-700" />
                        <span>Nurse Vitals</span>
                      </h3>
                      <span className="text-[11px] font-medium text-slate-400">
                        Read-only
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {/* BP */}
                      <div
                        className={`p-2.5 rounded-xl border ${isElevatedBP(
                          activePatient.vitals?.bpSystolic,
                          activePatient.vitals?.bpDiastolic
                        )
                          ? 'bg-rose-50/80 border-rose-200'
                          : 'bg-slate-50/70 border-slate-200/80'
                          }`}
                      >
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          BP
                        </div>
                        <div
                          className={`text-xs font-bold mt-0.5 font-mono ${isElevatedBP(
                            activePatient.vitals?.bpSystolic,
                            activePatient.vitals?.bpDiastolic
                          )
                            ? 'text-rose-700'
                            : 'text-slate-900'
                            }`}
                        >
                          {activePatient.vitals?.bpSystolic &&
                            activePatient.vitals?.bpDiastolic ? (
                            <>
                              {activePatient.vitals.bpSystolic}/
                              {activePatient.vitals.bpDiastolic}{' '}
                              <span className="text-[10px] font-normal">mmHg</span>
                            </>
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </div>
                      </div>

                      {/* Pulse */}
                      <div className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Pulse
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 font-mono">
                          {activePatient.vitals?.pulse ? (
                            `${activePatient.vitals.pulse} bpm`
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </div>
                      </div>

                      {/* Temp */}
                      <div
                        className={`p-2.5 rounded-xl border ${isFeverTemp(activePatient.vitals?.temperature)
                          ? 'bg-amber-50/80 border-amber-200'
                          : 'bg-slate-50/70 border-slate-200/80'
                          }`}
                      >
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Temp
                        </div>
                        <div
                          className={`text-xs font-bold mt-0.5 font-mono ${isFeverTemp(activePatient.vitals?.temperature)
                            ? 'text-amber-800'
                            : 'text-slate-900'
                            }`}
                        >
                          {activePatient.vitals?.temperature ? (
                            `${activePatient.vitals.temperature} °F`
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </div>
                      </div>

                      {/* SpO2 */}
                      <div className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          SpO2
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 font-mono">
                          {activePatient.vitals?.spO2 ? (
                            `${activePatient.vitals.spO2}%`
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </div>
                      </div>

                      {/* Weight */}
                      <div className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Weight
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 font-mono">
                          {activePatient.vitals?.weight ? (
                            `${activePatient.vitals.weight} kg`
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </div>
                      </div>

                      {/* Height */}
                      <div className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Height
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 font-mono">
                          {activePatient.vitals?.height ? (
                            `${activePatient.vitals.height} cm`
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-400 flex items-center justify-between pt-0.5">
                      <span>
                        {activePatient.vitals?.recordedAt
                          ? `Recorded ${activePatient.vitals.recordedAt}${activePatient.vitals.recordedBy
                            ? ` · ${activePatient.vitals.recordedBy}`
                            : ''
                          }`
                          : 'Vitals placeholders shown until Nurse Triage records readings'}
                      </span>
                    </div>
                  </section>

                  {/* 3. Chief Complaint & Nurse Notes Card */}
                  <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-2.5">
                    <h3 className="text-xs font-bold text-slate-900">
                      Chief Complaint &amp; Nurse Notes
                    </h3>

                    <div className="text-xs font-semibold text-slate-800 leading-relaxed">
                      {chiefComplaint
                        ? `"${chiefComplaint}"`
                        : activePatient.symptoms?.length
                          ? `"${activePatient.symptoms.join(', ')}"`
                          : 'No chief complaint recorded yet.'}
                    </div>

                    <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-100 text-xs text-slate-700 leading-relaxed">
                      <span className="font-bold text-sky-900">Nurse: </span>
                      {activePatient.vitals?.nurseNotes ||
                        activePatient.hpi ||
                        activePatient.vitals?.historyOfPresentIllness ||
                        'No triage notes recorded yet.'}
                    </div>
                  </section>

                  {/* Specialist Referral Banner (when patient is a specialist referral) */}
                  {activePatient.consultation?.referral && (
                    <section className="bg-purple-50/80 border border-purple-200 rounded-2xl p-4 shadow-2xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-purple-900">
                          Specialist Referral Note
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                          {activePatient.consultation.referral.department}
                        </span>
                      </div>
                      {activePatient.consultation.referral.reasons?.length > 0 && (
                        <div className="text-xs text-purple-900">
                          <strong>Reason:</strong>{' '}
                          {activePatient.consultation.referral.reasons.join(', ')}
                        </div>
                      )}
                      {activePatient.consultation.referral.notes && (
                        <div className="text-xs text-purple-800 leading-relaxed">
                          <strong>Notes:</strong> {activePatient.consultation.referral.notes}
                        </div>
                      )}
                    </section>
                  )}

                  {/* Published Lab Reports Card (visible across workspace sub-tabs) */}
                  {labOrders.some(
                    (o) => o.status === 'Completed' || (o.results && o.results.length > 0)
                  ) && (
                    <section className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 shadow-2xs space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5 text-amber-700" />
                          <span>Lab Report Ready</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSubTab('lab')}
                          className="text-[11px] font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                        >
                          Open Lab Tab
                        </button>
                      </div>
                      <div className="space-y-2">
                        {labOrders
                          .filter(
                            (o) =>
                              o.status === 'Completed' || (o.results && o.results.length > 0)
                          )
                          .map((o, idx) => (
                            <div
                              key={`left-lab-${o.id}-${idx}`}
                              className="p-2.5 rounded-xl bg-white border border-amber-200/80 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 font-bold text-slate-900">
                                <span>{o.testName}</span>
                                <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                                  {o.status}
                                </span>
                              </div>
                              {o.results && o.results.length > 0 ? (
                                <div className="space-y-0.5 pt-1">
                                  {o.results.map((r, rIdx) => (
                                    <div
                                      key={rIdx}
                                      className="flex items-center justify-between gap-2 text-[11px]"
                                    >
                                      <span className="text-slate-600 truncate">
                                        {r.name}:
                                      </span>
                                      <span
                                        className={`font-mono font-semibold shrink-0 ${
                                          r.status && r.status !== 'Normal'
                                            ? 'text-rose-700'
                                            : 'text-slate-900'
                                        }`}
                                      >
                                        {r.value} {r.unit}
                                        {r.status && r.status !== 'Normal' ? ` (${r.status})` : ''}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-[11px] text-slate-500">
                                  Report completed{o.completedAt ? ` at ${o.completedAt}` : ''}.
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    </section>
                  )}

                  {/* 4. Expandable Past History & Visits Card */}
                  <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPastHistoryExpanded((prev) => !prev)}
                        className="flex items-center gap-1.5 text-xs font-bold text-slate-900 hover:text-teal-700 cursor-pointer"
                      >
                        <span>Past History &amp; Visits</span>
                        {isPastHistoryExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsHistoryModalOpen(true)}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        Full History
                      </button>
                    </div>

                    <div className="text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">Chronic: </span>
                      {chronicHistoryList.length > 0
                        ? chronicHistoryList.join(', ')
                        : 'No chronic conditions recorded'}
                    </div>

                    {!isPastHistoryExpanded && (
                      <div className="text-[11px] text-slate-400">
                        {pastVisitCount > 0
                          ? `${pastVisitCount} prior visit(s) on file — click to expand`
                          : 'No prior visits recorded'}
                      </div>
                    )}

                    {isPastHistoryExpanded && (
                      <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                        {activePatientEncounters.length > 0 ? (
                          activePatientEncounters.map((enc) => (
                            <div
                              key={enc.id}
                              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                            >
                              <div className="flex items-center justify-between font-semibold text-slate-800">
                                <span>
                                  Visit #{enc.visitNumber} · {enc.chiefComplaint}
                                </span>
                                <span className="font-mono text-[10px] text-slate-500">
                                  {enc.visitDate}
                                </span>
                              </div>
                              {enc.diagnoses?.length > 0 && (
                                <div className="text-[11px] text-teal-800">
                                  Dx:{' '}
                                  {enc.diagnoses
                                    .map((d) => `${d.name} (${d.code})`)
                                    .join(', ')}
                                </div>
                              )}
                            </div>
                          ))
                        ) : activePatient.pastVisits &&
                          activePatient.pastVisits.length > 0 ? (
                          activePatient.pastVisits.map((pv, i) => (
                            <div
                              key={i}
                              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                            >
                              <div className="flex items-center justify-between font-semibold text-slate-800">
                                <span>{pv.diagnosis}</span>
                                <span className="font-mono text-[10px] text-slate-500">
                                  {pv.date}
                                </span>
                              </div>
                              {pv.summary && (
                                <div className="text-[11px] text-slate-600">
                                  {pv.summary}
                                </div>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className="text-[11px] text-slate-400 py-2">
                            No historical consultation visits found for this patient.
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </aside>

                {/* RIGHT PANEL: 4 Workspace Sub-Tabs & Content */}
                <section className="lg:col-span-8 space-y-4">
                  {/* Workspace Sub-Tabs Pill Card */}
                  <div className="bg-white border border-slate-200/90 rounded-2xl p-2 shadow-2xs grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWorkspaceSubTab('assessment')}
                      className={`px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-center ${workspaceSubTab === 'assessment'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      1. Assessment &amp; Diagnosis
                    </button>

                    <button
                      type="button"
                      onClick={() => setWorkspaceSubTab('lab')}
                      className={`px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${workspaceSubTab === 'lab'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      <span>2. Lab Orders</span>
                      {labOrders.length > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${workspaceSubTab === 'lab'
                            ? 'bg-white/20 text-white'
                            : 'bg-teal-100 text-teal-800'
                            }`}
                        >
                          {labOrders.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setWorkspaceSubTab('prescription')}
                      className={`px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${workspaceSubTab === 'prescription'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      <span>3. e-Prescription</span>
                      {prescriptions.length > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${workspaceSubTab === 'prescription'
                            ? 'bg-white/20 text-white'
                            : 'bg-teal-100 text-teal-800'
                            }`}
                        >
                          {prescriptions.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setWorkspaceSubTab('outcome')}
                      className={`px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-center ${workspaceSubTab === 'outcome'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                    >
                      4. Outcome &amp; Closure
                    </button>
                  </div>

                  {/* SUB-TAB 1: Assessment & Diagnosis (Primary Active Step) */}
                  {workspaceSubTab === 'assessment' && (
                    <div className="space-y-3">
                      <DoctorAssessmentSubTab
                        examItems={examItems}
                        onToggleExamItem={handleToggleExamItem}
                        onAddExamItem={handleAddExamItem}
                        examNote={examNote}
                        onExamNoteChange={setExamNote}
                        diagnoses={diagnoses}
                        onAddDiagnosis={handleAddDiagnosis}
                        onToggleDiagnosisType={handleToggleDiagnosisType}
                        onToggleDiagnosisStatus={handleToggleDiagnosisStatus}
                        onRemoveDiagnosis={handleRemoveDiagnosis}
                        labOrders={labOrders}
                        onAddLabOrder={(name) => handleAddLabOrderByName(name)}
                        onRemoveLabOrder={handleRemoveLabOrder}
                        onOpenLabOrdersTab={() => setWorkspaceSubTab('lab')}
                        onSaveDraft={handleSaveDraft}
                        onCompleteAndSend={() => handleRequestCompleteAndSend()}
                        onPrintRx={handlePrintRx}
                        saveFeedback={saveFeedback}
                      />

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setShowIcdGuideModal(true)}
                          className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Info className="w-3.5 h-3.5" />
                          <span>What is ICD-10? (Clinical Guide)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 2: Lab Orders */}
                  {workspaceSubTab === 'lab' && (
                    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <FlaskConical className="w-4 h-4 text-teal-700" />
                            <span>Diagnostic &amp; Laboratory Orders</span>
                          </h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Search the hospital test catalog and dispatch orders directly to Laboratory.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRequestCompleteAndSend('LAB')}
                          className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                        >
                          Send Orders to Lab
                        </button>
                      </div>

                      <SmartAutocomplete
                        placeholder="Type test name (e.g. CBC, HbA1c, Lipid Profile, Chest X-Ray...)"
                        onChange={(val, opt) =>
                          handleAddLabOrderByName(opt?.value || val)
                        }
                        options={labTestOptions}
                        helperText="Selecting a test adds it to the live Lab Orders list."
                      />

                      {labOrders.length > 0 ? (
                        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                          {labOrders.map((order, idx) => (
                            <div
                              key={`${order.id}-${idx}`}
                              className="p-3 text-xs space-y-2 hover:bg-slate-50/70"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="font-bold text-slate-900">
                                    {order.testName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {order.category} · Ordered {order.orderedAt}
                                    {order.completedAt ? ` · Completed ${order.completedAt}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                                      order.status === 'Completed'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : 'bg-teal-50 border-teal-200 text-teal-800'
                                    }`}
                                  >
                                    {order.status === 'Completed'
                                      ? 'Completed · Report Ready'
                                      : order.status}
                                  </span>
                                  {order.status !== 'Completed' && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveLabOrder(order.id)}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                                      title="Remove lab order"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {order.results && order.results.length > 0 && (
                                <div className="bg-emerald-50/50 border border-emerald-200/80 rounded-lg p-2.5 overflow-x-auto">
                                  <table className="w-full text-[11px] text-left">
                                    <thead>
                                      <tr className="text-slate-500 border-b border-emerald-200/60">
                                        <th className="py-1 pr-3 font-semibold">Parameter</th>
                                        <th className="py-1 pr-3 font-semibold">Value</th>
                                        <th className="py-1 pr-3 font-semibold">Normal Range</th>
                                        <th className="py-1 font-semibold">Flag</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-emerald-100/70">
                                      {order.results.map((r, rIdx) => (
                                        <tr key={rIdx}>
                                          <td className="py-1 pr-3 font-medium text-slate-800">
                                            {r.name}
                                          </td>
                                          <td className="py-1 pr-3 font-mono font-bold text-slate-900">
                                            {r.value} {r.unit}
                                          </td>
                                          <td className="py-1 pr-3 font-mono text-slate-500">
                                            {r.refRange || '—'}
                                          </td>
                                          <td className="py-1">
                                            <span
                                              className={`px-1.5 py-0.5 rounded font-bold ${
                                                r.status && r.status !== 'Normal'
                                                  ? 'bg-rose-100 text-rose-700'
                                                  : 'bg-emerald-100 text-emerald-800'
                                              }`}
                                            >
                                              {r.status || 'Normal'}
                                            </span>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                          No lab investigations ordered yet.
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-TAB 3: e-Prescription */}
                  {workspaceSubTab === 'prescription' && (
                    <DoctorPrescriptionSubTab
                      prescriptions={prescriptions}
                      onChangePrescriptions={setPrescriptions}
                      favorites={doctorScopedFavorites}
                      doctorId={activeDoctorId}
                      doctorName={doctorDisplayName}
                      hospitalId={currentHospitalId}
                      pharmacyInventory={pharmacyInventory}
                      todayYmd={consultationDateYmd}
                      isAlreadyDispensed={Boolean(
                        activePatient?.consultation?.stockDeducted ||
                          activePatient?.pharmacyStatus === 'DISPENSED'
                      )}
                      isPharmacyLocked={Boolean(
                        activePatient?.consultation?.pharmacyLocked ||
                          activePatient?.pharmacyOrder?.locked ||
                          (activePatient?.pharmacyStatus &&
                            activePatient.pharmacyStatus !== 'NONE')
                      )}
                      pharmacyStatus={
                        activePatient?.pharmacyStatus ||
                        activePatient?.pharmacyOrder?.status ||
                        'NONE'
                      }
                      onSaveFavorite={(fav) => saveDoctorRxFavorite(fav)}
                      onDeleteFavorite={(favId) =>
                        deleteDoctorRxFavorite(favId, activeDoctorId)
                      }
                      onSaveDraft={handleSaveDraft}
                      onPrintRx={handlePrintRx}
                      onPreviewPharmacyNote={handlePreviewPharmacyNote}
                      onSendToPharmacy={() => handleRequestCompleteAndSend('PHARMACY')}
                      onCompleteAndSend={() => handleRequestCompleteAndSend()}
                      saveFeedback={saveFeedback}
                    />
                  )}

                  {/* SUB-TAB 4: Outcome & Closure */}
                  {workspaceSubTab === 'outcome' && (
                    <DoctorOutcomeSubTab
                      activeOutcomeSection={activeOutcomeSection}
                      onSelectOutcomeSection={setActiveOutcomeSection}
                      consultationDateYmd={consultationDateYmd}
                      hospitalTimezone={hospitalTimezone}
                      followUpInterval={followUpInterval}
                      onFollowUpIntervalChange={setFollowUpInterval}
                      followUpDate={followUpDate}
                      onFollowUpDateChange={setFollowUpDate}
                      followUpTime={followUpTime}
                      onFollowUpTimeChange={setFollowUpTime}
                      followUpBringNote={followUpBringNote}
                      onFollowUpBringNoteChange={setFollowUpBringNote}
                      followUpInstructions={followUpInstructions}
                      onFollowUpInstructionsChange={setFollowUpInstructions}
                      departments={availableDepartments}
                      specialists={availableSpecialists}
                      referralDepartment={referralDepartment}
                      onReferralDepartmentChange={setReferralDepartment}
                      referralSpecialistId={referralSpecialistId}
                      referralSpecialistName={referralSpecialistName}
                      onReferralSpecialistChange={(specId, specName) => {
                        setReferralSpecialistId(specId);
                        setReferralSpecialistName(specName);
                      }}
                      referralReasons={referralReasons}
                      onToggleReferralReason={handleToggleReferralReason}
                      referralNotes={referralNotes}
                      onReferralNotesChange={setReferralNotes}
                      referralMode={referralMode}
                      onReferralModeChange={setReferralMode}
                      dischargeAdviceChips={dischargeAdviceChips}
                      onToggleDischargeAdviceChip={handleToggleDischargeAdviceChip}
                      dischargeAdditionalInstructions={dischargeAdditionalInstructions}
                      onDischargeAdditionalInstructionsChange={
                        setDischargeAdditionalInstructions
                      }
                      dischargeStatus={dischargeStatus}
                      onDischargeStatusChange={setDischargeStatus}
                      onSaveDraft={handleSaveDraft}
                      onPrintRx={handlePrintRx}
                      onCompleteAndSend={() => handleRequestCompleteAndSend()}
                      saveFeedback={saveFeedback}
                    />
                  )}
                </section>
              </div>
            )}
          </>
        )}

        {/* TAB 3: Patient History & Reports */}
        {mainTab === 'history' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-5">
            {!activePatient ? (
              <div className="py-16 text-center space-y-2">
                <History className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-bold text-slate-800">
                  Select a Patient to View Longitudinal History &amp; Reports
                </div>
                <p className="text-xs text-slate-500">
                  Choose any patient from the Queue / Waiting Room to inspect their visit trail and lab reports.
                </p>
                <button
                  type="button"
                  onClick={() => setMainTab('queue')}
                  className="mt-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Open Queue / Waiting Room
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {activePatient.name} — Clinical History &amp; Reports
                    </h2>
                    <div className="text-xs text-slate-500">
                      {activePatient.patientNumber || activePatient.id} · Token{' '}
                      {activePatient.token} · {activePatient.age} yrs /{' '}
                      {activePatient.gender}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMainTab('workspace')}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Back to Workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsHistoryModalOpen(true)}
                      className="px-3.5 py-1.5 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
                    >
                      Open Full Patient Chart Modal →
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Event Timeline */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-teal-700" />
                      <span>Patient Event Timeline</span>
                    </h3>
                    {activePatient.timeline && activePatient.timeline.length > 0 ? (
                      <div className="space-y-3">
                        {activePatient.timeline.map((ev, i) => (
                          <div key={`${ev.id || i}`} className="flex gap-3 text-xs">
                            <span className="w-16 shrink-0 font-mono text-[11px] text-slate-400 text-right pt-0.5">
                              {ev.time}
                            </span>
                            <div className="w-2.5 flex justify-center relative">
                              <span className="w-2.5 h-2.5 rounded-full bg-teal-600 mt-1" />
                            </div>
                            <div className="flex-1 pb-2 border-b border-slate-100">
                              <div className="font-bold text-slate-900">{ev.title}</div>
                              <div className="text-slate-600 mt-0.5">
                                {ev.description}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {ev.actor} ({ev.role})
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                        No timeline events recorded yet.
                      </div>
                    )}
                  </div>

                  {/* Past Visits & Lab Reports */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-teal-700" />
                      <span>Prior Visits &amp; Lab Reports</span>
                    </h3>
                    {activePatientEncounters.length > 0 ? (
                      <div className="space-y-2.5">
                        {activePatientEncounters.map((enc) => (
                          <div
                            key={enc.id}
                            className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between font-bold text-slate-900">
                              <span>
                                Visit #{enc.visitNumber}: {enc.chiefComplaint}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {enc.visitDate}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600">
                              Doctor: {enc.doctorName} ({enc.department})
                            </div>
                            {enc.diagnoses?.length > 0 && (
                              <div className="text-[11px] text-teal-800 font-medium">
                                Diagnoses:{' '}
                                {enc.diagnoses
                                  .map((d) => `${d.name} (${d.code})`)
                                  .join(', ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                        No completed past visits archived yet.
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: Doctor Templates */}
        {mainTab === 'templates' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-700" />
                  <span>Doctor Consultation Templates</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  One-tap clinical assessment, diagnosis, and advice presets for rapid OPD documentation.
                </p>
              </div>
              {activePatient && (
                <span className="text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
                  Target Patient: {activePatient.name} ({activePatient.token})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {DOCTOR_TEMPLATE_PRESETS.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 border border-slate-200 rounded-2xl bg-slate-50/50 hover:border-teal-300 transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {tpl.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                        {tpl.category}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      <strong className="text-slate-800">Dx:</strong>{' '}
                      <span className="font-mono text-teal-700">
                        {tpl.diagnosis.code}
                      </span>{' '}
                      {tpl.diagnosis.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Exam: {tpl.examFindings.join(' · ')}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Apply to Active Consultation</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Complete & Send Confirmation Dialog */}
      {confirmSendState.open && activePatient && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-send-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700" />
                <h3
                  id="confirm-send-title"
                  className="text-sm font-bold text-slate-900"
                >
                  Confirm Complete &amp; Send
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmSendState({ open: false })}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                aria-label="Close confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div>
                Patient: <strong className="text-slate-900">{activePatient.name}</strong>{' '}
                <span className="font-mono text-slate-500">
                  ({activePatient.token})
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Next Route:</span>
                  <span className="font-bold text-teal-800">
                    {(() => {
                      const intended = resolveIntendedRoute(confirmSendState.explicitRoute);
                      if (intended === 'DISCHARGE' || intended === 'FOLLOW_UP') {
                        return prescriptions.length > 0 && activePatient.pharmacyStatus !== 'DISPENSED'
                          ? `${intended} -> PHARMACY -> FRONT DESK CHECK-OUT`
                          : `${intended} -> FRONT DESK CHECK-OUT`;
                      }
                      if (intended === 'REFERRAL') {
                        return referralMode === 'EXTERNAL'
                          ? 'EXTERNAL REFERRAL -> FRONT DESK CHECK-OUT'
                          : 'INTERNAL SPECIALIST QUEUE';
                      }
                      return intended;
                    })()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Diagnoses:</span>
                  <span className="font-semibold text-slate-900">{diagnoses.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Medications (Rx):</span>
                  <span className="font-semibold text-slate-900">
                    {prescriptions.length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Lab Orders:</span>
                  <span className="font-semibold text-slate-900">{labOrders.length}</span>
                </div>
                {followUpDate && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Follow-Up Date:</span>
                    <span className="font-mono font-semibold text-teal-800">
                      {followUpDate} · {followUpTime}
                    </span>
                  </div>
                )}
                {referralDepartment && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Referral:</span>
                    <span className="font-semibold text-teal-800">
                      {referralDepartment}
                      {referralSpecialistName ? ` (${referralSpecialistName})` : ''}
                    </span>
                  </div>
                )}
                {dischargeStatus && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Discharge Status:</span>
                    <span className="font-semibold text-teal-800">
                      {dischargeStatus}
                    </span>
                  </div>
                )}
              </div>

              {confirmValidationError && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-medium flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{confirmValidationError}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSendState({ open: false })}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(confirmValidationError) || isSubmittingConsultation}
                onClick={handleConfirmCompleteAndSend}
                className="px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl cursor-pointer"
              >
                {isSubmittingConsultation ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ICD-10 Guide Modal */}
      <IcdExplainerModal
        isOpen={showIcdGuideModal}
        onClose={() => setShowIcdGuideModal(false)}
      />

      {/* Full Longitudinal Medical History Modal */}
      {activePatient && (
        <PatientHistoryModal
          patient={activePatient}
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
          onCopyPrescriptions={handleCopyPrescriptionsFromEncounter}
        />
      )}
    </div>
  );
};
