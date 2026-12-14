import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { isAdminPortalRole } from '../../types/auth';
import { Patient, PatientStatus, PriorityLevel, VitalsData } from '../../types/emr';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardList,
  History,
  Plus,
  Search,
  ShieldAlert,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { PatientHistoryModal } from '../common/PatientHistoryModal';

const QUICK_HPI_PRESETS: { label: string; text: string }[] = [
  {
    label: 'Fever & Chills',
    text: 'Acute onset high fever with chills and myalgia for 3 days.',
  },
  {
    label: 'Dry Cough',
    text: 'Persistent dry cough, worse at night. Denies shortness of breath.',
  },
  {
    label: 'Headache',
    text: 'Throbbing frontal headache associated with nausea.',
  },
  {
    label: 'Abdominal Pain',
    text: 'Lower abdominal cramping with episodes of loose stools.',
  },
  {
    label: 'Chest Tightness',
    text: 'Exertional chest tightness relieved by rest. No radiating pain.',
  },
  {
    label: 'Follow-up',
    text: 'Scheduled follow-up visit for symptom review and treatment progress.',
  },
];

const QUICK_ALLERGIES = ['NKDA', 'Penicillin', 'Sulfa', 'Aspirin', 'NSAIDs'];

const QUICK_TRIAGE_NOTES = [
  'Alert & Oriented',
  'Cold Sponging Given',
  'Wheelchair Assisted',
  'Fasting',
];

const PAIN_SCORE_BUTTONS = [0, 2, 4, 6, 8, 10];

const PRE_CONSULTATION_STATUSES: PatientStatus[] = [
  'REGISTERED',
  'WAITING_FOR_NURSE',
  'TRIAGE_IN_PROGRESS',
  'WAITING_FOR_DOCTOR',
];

const COMPLETED_CHECKUP_STATUSES: PatientStatus[] = [
  'READY_FOR_CHECKOUT',
  'DISCHARGED',
  'COMPLETED',
  'CHECKED_OUT',
  'PHARMACY_PENDING',
  'PHARMACY_READY',
  'LAB_ORDERED',
  'LAB_PROCESSING',
  'LAB_COMPLETED',
  'FOLLOW_UP_SCHEDULED',
];

const getConsultationOutcomeLabel = (status: PatientStatus): string => {
  switch (status) {
    case 'READY_FOR_CHECKOUT':
      return 'Checkup Complete · Ready for FD Check-Out';
    case 'DISCHARGED':
    case 'COMPLETED':
    case 'CHECKED_OUT':
      return 'Checkup Complete · Discharged';
    case 'PHARMACY_PENDING':
    case 'PHARMACY_READY':
      return 'Checkup Complete · Sent to Pharmacy';
    case 'LAB_ORDERED':
    case 'LAB_PROCESSING':
    case 'LAB_COMPLETED':
      return 'Checkup Complete · Lab Ordered';
    case 'FOLLOW_UP_SCHEDULED':
      return 'Checkup Complete · Follow-up Booked';
    default:
      return 'Checkup Complete';
  }
};

const getConsultationCompletionKey = (p: Patient): string =>
  `${p.id}::${p.consultation?.consultedAt || p.status}`;

const getPainLabel = (score: number): string => {
  if (score === 0) return 'No Pain';
  if (score <= 3) return 'Mild Pain';
  if (score <= 6) return 'Moderate Pain';
  return 'Severe Pain';
};

export const NurseView: React.FC = () => {
  const { currentUser, users, navigate, startRolePreview } = useAuth();
  const {
    patients,
    doctors,
    selectedPatientId,
    setSelectedPatientId,
    saveNurseVitals,
    updatePatientProfile,
    updateAppointment,
  } = useEMR();

  const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const ackStorageKey = `pulse_emr_nurse_ack_consults_${currentHospitalId}`;

  const [worklistTab, setWorklistTab] = useState<'all' | 'waiting' | 'urgent' | 'status'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  const [acknowledgedConsultKeys, setAcknowledgedConsultKeys] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(ackStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ackStorageKey);
      setAcknowledgedConsultKeys(saved ? JSON.parse(saved) : []);
    } catch {
      setAcknowledgedConsultKeys([]);
    }
  }, [ackStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(ackStorageKey, JSON.stringify(acknowledgedConsultKeys));
    } catch {
      // Ignore storage errors
    }
  }, [ackStorageKey, acknowledgedConsultKeys]);

  // Combined hospital doctors list (from Doctors catalogue + active Doctor accounts)
  const doctorOptions = useMemo(() => {
    const map = new Map<string, { name: string; department: string }>();
    doctors.forEach((d) => {
      if (d.name && !map.has(d.name.toLowerCase())) {
        map.set(d.name.toLowerCase(), {
          name: d.name,
          department: d.department || 'General Medicine',
        });
      }
    });
    users.forEach((u) => {
      if (u.role !== 'Doctor' || u.status !== 'ACTIVE') return;
      const uHosp = u.hospitalId || 'HOSP-001';
      if (uHosp !== currentHospitalId) return;
      if (u.name && !map.has(u.name.toLowerCase())) {
        map.set(u.name.toLowerCase(), {
          name: u.name,
          department: u.department || 'General Medicine',
        });
      }
    });
    return Array.from(map.values());
  }, [doctors, users, currentHospitalId]);

  // Patients awaiting triage or currently in triage
  const waitingPatients = useMemo(
    () =>
      patients.filter(
        (p) => p.status === 'WAITING_FOR_NURSE' || p.status === 'TRIAGE_IN_PROGRESS'
      ),
    [patients]
  );

  // Patients awaiting doctor, currently in consultation, or whose checkup was completed by doctor
  const waitingForDoctorPatients = useMemo(
    () => patients.filter((p) => p.status === 'WAITING_FOR_DOCTOR'),
    [patients]
  );

  const inConsultationPatients = useMemo(
    () => patients.filter((p) => p.status === 'IN_CONSULTATION'),
    [patients]
  );

  const completedConsultPatients = useMemo(
    () =>
      patients.filter(
        (p) =>
          COMPLETED_CHECKUP_STATUSES.includes(p.status) &&
          Boolean(p.consultation?.consultedAt || p.consultation?.consultedBy)
      ),
    [patients]
  );

  const unacknowledgedCompletions = useMemo(
    () =>
      completedConsultPatients.filter(
        (p) => !acknowledgedConsultKeys.includes(getConsultationCompletionKey(p))
      ),
    [completedConsultPatients, acknowledgedConsultKeys]
  );

  const waitingOnlyCount = useMemo(
    () => waitingPatients.filter((p) => p.status === 'WAITING_FOR_NURSE').length,
    [waitingPatients]
  );

  const urgentCount = useMemo(
    () =>
      waitingPatients.filter(
        (p) => p.priority === 'Urgent' || p.priority === 'Priority'
      ).length,
    [waitingPatients]
  );

  const filteredWorklistPatients = useMemo(() => {
    let list =
      worklistTab === 'status'
        ? [...completedConsultPatients, ...inConsultationPatients, ...waitingForDoctorPatients]
        : waitingPatients;

    if (worklistTab === 'waiting') {
      list = list.filter((p) => p.status === 'WAITING_FOR_NURSE');
    } else if (worklistTab === 'urgent') {
      list = list.filter((p) => p.priority === 'Urgent' || p.priority === 'Priority');
    }

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.patientNumber && p.patientNumber.toLowerCase().includes(q)) ||
        p.token.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        (p.doctor && p.doctor.toLowerCase().includes(q))
    );
  }, [
    waitingPatients,
    waitingForDoctorPatients,
    completedConsultPatients,
    inConsultationPatients,
    worklistTab,
    searchQuery,
  ]);

  const activePatient =
    patients.find((p) => p.id === selectedPatientId) || waitingPatients[0] || null;

  const canReassignDoctor = Boolean(
    activePatient && PRE_CONSULTATION_STATUSES.includes(activePatient.status)
  );

  // Clinical Form State
  const [hpi, setHpi] = useState<string>('');
  const [height, setHeight] = useState<string>('170');
  const [weight, setWeight] = useState<string>('70');
  const [bpSystolic, setBpSystolic] = useState<string>('120');
  const [bpDiastolic, setBpDiastolic] = useState<string>('75');
  const [pulse, setPulse] = useState<string>('78');
  const [temperature, setTemperature] = useState<string>('98');
  const [respiratoryRate, setRespiratoryRate] = useState<string>('16');
  const [spO2, setSpO2] = useState<string>('98');
  const [painScore, setPainScore] = useState<number>(0);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [customAllergy, setCustomAllergy] = useState<string>('');
  const [nurseNotes, setNurseNotes] = useState<string>('');
  const [acuity, setAcuity] = useState<'Normal' | 'Urgent' | 'Critical'>('Normal');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Sync form state whenever activePatient changes
  useEffect(() => {
    if (activePatient) {
      setHpi(
        activePatient.hpi ||
          activePatient.vitals?.historyOfPresentIllness ||
          activePatient.consultation?.historyOfPresentIllness ||
          ''
      );

      setAcuity(
        activePatient.priority === 'Urgent'
          ? 'Critical'
          : activePatient.priority === 'Priority'
          ? 'Urgent'
          : 'Normal'
      );

      if (activePatient.vitals) {
        setHeight(activePatient.vitals.height?.toString() || '170');
        setWeight(activePatient.vitals.weight?.toString() || '70');
        setBpSystolic(activePatient.vitals.bpSystolic?.toString() || '120');
        setBpDiastolic(activePatient.vitals.bpDiastolic?.toString() || '75');
        setPulse(activePatient.vitals.pulse?.toString() || '78');
        setTemperature(activePatient.vitals.temperature?.toString() || '98');
        setRespiratoryRate(activePatient.vitals.respiratoryRate?.toString() || '16');
        setSpO2(activePatient.vitals.spO2?.toString() || '98');
        setPainScore(activePatient.vitals.painScore ?? 0);
        setAllergies(activePatient.vitals.allergies || []);
        setNurseNotes(activePatient.vitals.nurseNotes || '');
      } else {
        setHeight('170');
        setWeight('70');
        setBpSystolic('120');
        setBpDiastolic('75');
        setPulse('78');
        setTemperature('98');
        setRespiratoryRate('16');
        setSpO2('98');
        setPainScore(0);
        setAllergies([]);
        setNurseNotes('');
      }
    } else {
      setHpi('');
      setHeight('170');
      setWeight('70');
      setBpSystolic('120');
      setBpDiastolic('75');
      setPulse('78');
      setTemperature('98');
      setRespiratoryRate('16');
      setSpO2('98');
      setPainScore(0);
      setAllergies([]);
      setNurseNotes('');
      setAcuity('Normal');
    }
    setCustomAllergy('');
    setFeedbackMsg(null);
  }, [activePatient?.id]);

  // Derived Calculations & Status Badges
  const hMeters = (parseFloat(height) || 170) / 100;
  const wKg = parseFloat(weight) || 70;
  const bmiNumeric = hMeters > 0 ? wKg / (hMeters * hMeters) : 24.2;
  const calculatedBMI = bmiNumeric.toFixed(1);

  const bmiBadge =
    bmiNumeric < 18.5
      ? { label: 'Underweight', cls: 'bg-amber-100 text-amber-800' }
      : bmiNumeric <= 24.9
      ? { label: 'Healthy', cls: 'bg-emerald-100 text-emerald-800' }
      : bmiNumeric <= 29.9
      ? { label: 'Overweight', cls: 'bg-amber-100 text-amber-800' }
      : { label: 'Obese', cls: 'bg-rose-100 text-rose-800' };

  const sysVal = parseInt(bpSystolic, 10) || 120;
  const diaVal = parseInt(bpDiastolic, 10) || 75;
  const pulseVal = parseInt(pulse, 10) || 78;
  const spo2Val = parseInt(spO2, 10) || 98;
  const tempVal = parseFloat(temperature) || 98;

  const isBpHigh = sysVal >= 140 || diaVal >= 90;
  const isBpLow = sysVal < 90 || diaVal < 60;
  const isSpO2Low = spo2Val < 95;
  const isPulseAbnormal = pulseVal > 110 || pulseVal < 50;
  const isTempHigh = tempVal >= 100.4;
  const isReviewRequired = isSpO2Low || isBpHigh || isTempHigh || painScore >= 7;

  const bpBadge = isBpHigh
    ? { label: 'High', cls: 'bg-rose-100 text-rose-800' }
    : isBpLow
    ? { label: 'Low', cls: 'bg-amber-100 text-amber-800' }
    : { label: 'Normal', cls: 'bg-emerald-100 text-emerald-800' };

  const pulseSpo2Badge = isSpO2Low
    ? { label: 'Low SpO2', cls: 'bg-rose-100 text-rose-800' }
    : isPulseAbnormal
    ? { label: 'Alert', cls: 'bg-amber-100 text-amber-800' }
    : { label: 'Normal', cls: 'bg-emerald-100 text-emerald-800' };

  const tempRespBadge = isTempHigh
    ? { label: 'Febrile', cls: 'bg-rose-100 text-rose-800' }
    : { label: 'Normal', cls: 'bg-emerald-100 text-emerald-800' };

  const handleDoctorReassign = (nextDoctorName: string) => {
    if (!activePatient || !canReassignDoctor || !nextDoctorName) return;
    const matchedDoc = doctorOptions.find(
      (d) => d.name.toLowerCase() === nextDoctorName.toLowerCase()
    );
    const nextDepartment = matchedDoc?.department || activePatient.department;
    updatePatientProfile(activePatient.id, {
      doctor: nextDoctorName,
      department: nextDepartment,
    });
    if (activePatient.appointmentId) {
      updateAppointment(activePatient.appointmentId, {
        doctor: nextDoctorName,
        department: nextDepartment,
        changeReason: 'Doctor reassigned at Nurse Station before consultation',
      });
    }
    setFeedbackMsg(
      `Reassigned ${activePatient.name} to ${nextDoctorName}${nextDepartment ? ` (${nextDepartment})` : ''}.`
    );
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleAcknowledgeConsultAlert = (p: Patient) => {
    const key = getConsultationCompletionKey(p);
    setAcknowledgedConsultKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const handleCallNextPatient = (completedPatient: Patient) => {
    handleAcknowledgeConsultAlert(completedPatient);
    const sameDoctorNext = waitingPatients.find(
      (w) =>
        w.id !== completedPatient.id &&
        w.doctor &&
        completedPatient.doctor &&
        w.doctor.toLowerCase() === completedPatient.doctor.toLowerCase()
    );
    const nextPatient = sameDoctorNext || waitingPatients[0];
    if (nextPatient) {
      setWorklistTab('all');
      setSelectedPatientId(nextPatient.id);
      setFeedbackMsg(
        `Called next patient: ${nextPatient.name} (Token ${nextPatient.token}) for ${nextPatient.doctor || 'consultation'}.`
      );
      setTimeout(() => setFeedbackMsg(null), 4500);
    } else {
      setFeedbackMsg('No additional patients currently waiting in triage queue.');
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleFillBaselineNormal = () => {
    setBpSystolic('120');
    setBpDiastolic('75');
    setPulse('78');
    setSpO2('98');
    setTemperature('98');
    setRespiratoryRate('16');
    setHeight('170');
    setWeight('70');
    setPainScore(0);
  };

  const handleToggleAllergy = (item: string) => {
    if (item === 'NKDA') {
      setAllergies((prev) => (prev.includes('NKDA') ? [] : ['NKDA']));
      return;
    }
    setAllergies((prev) => {
      const withoutNkda = prev.filter((a) => a !== 'NKDA');
      return withoutNkda.includes(item)
        ? withoutNkda.filter((a) => a !== item)
        : [...withoutNkda, item];
    });
  };

  const handleAddCustomAllergy = () => {
    const trimmed = customAllergy.trim();
    if (!trimmed) return;
    setAllergies((prev) => {
      const withoutNkda = prev.filter((a) => a !== 'NKDA');
      if (withoutNkda.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
        return withoutNkda;
      }
      return [...withoutNkda, trimmed];
    });
    setCustomAllergy('');
  };

  const handleToggleNoteChip = (chip: string) => {
    setNurseNotes((prev) => {
      const parts = prev
        .split(' · ')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.includes(chip)) {
        return parts.filter((s) => s !== chip).join(' · ');
      }
      return [...parts, chip].join(' · ');
    });
  };

  const buildVitalsPayload = (): VitalsData => ({
    height: parseFloat(height) || 170,
    weight: parseFloat(weight) || 70,
    bmi: parseFloat(calculatedBMI),
    bpSystolic: parseInt(bpSystolic, 10) || 120,
    bpDiastolic: parseInt(bpDiastolic, 10) || 75,
    pulse: parseInt(pulse, 10) || 78,
    temperature: parseFloat(temperature) || 98,
    respiratoryRate: parseInt(respiratoryRate, 10) || 16,
    spO2: parseInt(spO2, 10) || 98,
    painScore,
    allergies,
    currentMedications: activePatient?.vitals?.currentMedications || [],
    medicalHistory: activePatient?.vitals?.medicalHistory || [],
    historyOfPresentIllness: hpi.trim(),
    nurseNotes: nurseNotes.trim(),
    recordedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    recordedBy: currentUser?.name || 'Triage Nurse',
  });

  const syncAcuityPriority = (nextAcuity: 'Normal' | 'Urgent' | 'Critical') => {
    setAcuity(nextAcuity);
    if (!activePatient) return;
    const mappedPriority: PriorityLevel =
      nextAcuity === 'Critical' ? 'Urgent' : nextAcuity === 'Urgent' ? 'Priority' : 'Normal';
    if (activePatient.priority !== mappedPriority) {
      updatePatientProfile(activePatient.id, { priority: mappedPriority });
    }
  };

  const handleSaveDraft = () => {
    if (!activePatient) return;
    saveNurseVitals(activePatient.id, buildVitalsPayload(), false);
    setFeedbackMsg(`Triage draft saved for ${activePatient.name}.`);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleCompleteAndSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient) return;
    saveNurseVitals(activePatient.id, buildVitalsPayload(), true);
    setFeedbackMsg(
      `Triage completed and sent to ${activePatient.doctor || 'Doctor'}.`
    );
  };

  const handleAddWalkInClick = () => {
    if (isAdminPortalRole(currentUser?.role)) {
      startRolePreview('Front Desk');
    } else if (currentUser?.role === 'Front Desk') {
      navigate('/front-desk/register');
    } else {
      setFeedbackMsg('Patients checked in at Front Desk appear automatically in this Triage Worklist.');
      setTimeout(() => setFeedbackMsg(null), 5000);
    }
  };

  const activeInitials = activePatient?.name
    ? activePatient.name
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '--';

  const activeStatusPill = !activePatient
    ? 'Awaiting Patient'
    : activePatient.status === 'TRIAGE_IN_PROGRESS'
    ? 'In Triage'
    : activePatient.status === 'WAITING_FOR_DOCTOR'
    ? 'Sent to Doctor'
    : activePatient.status === 'IN_CONSULTATION'
    ? 'In Consultation'
    : COMPLETED_CHECKUP_STATUSES.includes(activePatient.status)
    ? 'Checkup Complete'
    : 'Awaiting Triage';

  // Ensure assigned doctor is always present in dropdown options
  const selectableDoctors = useMemo(() => {
    if (!activePatient?.doctor) return doctorOptions;
    const exists = doctorOptions.some(
      (d) => d.name.toLowerCase() === activePatient.doctor.toLowerCase()
    );
    if (exists) return doctorOptions;
    return [
      {
        name: activePatient.doctor,
        department: activePatient.department || 'General Medicine',
      },
      ...doctorOptions,
    ];
  }, [doctorOptions, activePatient?.doctor, activePatient?.department]);

  return (
    <div className="min-h-full bg-[#faf8f4] p-4 lg:p-6">
      <div className="max-w-[1520px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: TRIAGE WORKLIST & CONSULTATION STATUS */}
        <aside className="lg:col-span-4 bg-white border border-stone-200/90 rounded-2xl p-4 shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Triage Worklist
              </h2>
              <span className="px-2 py-0.5 text-xs font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200/80 rounded-md tabular-nums">
                {waitingPatients.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {unacknowledgedCompletions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setWorklistTab('status')}
                  title="Doctor checkup completed — click to view Consultation Status"
                  className="px-2 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold flex items-center gap-1 animate-pulse cursor-pointer"
                >
                  <Stethoscope className="w-3 h-3" />
                  <span>{unacknowledgedCompletions.length} Done</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAddWalkInClick}
                title="Open Front Desk Intake"
                className="w-8 h-8 rounded-full border border-stone-200 bg-stone-50 hover:bg-stone-100 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Filter by ID, token, or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#faf8f4] border border-stone-200 rounded-xl text-slate-800 placeholder:text-slate-400 outline-none focus:border-slate-400 focus:bg-white transition-colors"
            />
          </div>

          {/* Segmented Filter Tabs */}
          <div className="grid grid-cols-4 bg-[#f5f2eb] p-1 rounded-xl gap-1">
            {(
              [
                { id: 'all', label: `All (${waitingPatients.length})` },
                { id: 'waiting', label: `Wait (${waitingOnlyCount})` },
                { id: 'urgent', label: `Urgent (${urgentCount})` },
                {
                  id: 'status',
                  label: `Status (${completedConsultPatients.length + inConsultationPatients.length + waitingForDoctorPatients.length})`,
                },
              ] as const
            ).map((tab) => {
              const active = worklistTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorklistTab(tab.id)}
                  className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-lg transition-all cursor-pointer truncate ${
                    active
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : tab.id === 'status' && unacknowledgedCompletions.length > 0
                      ? 'text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100/70'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Patient Worklist Cards / Consultation Status Feed / Empty State */}
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filteredWorklistPatients.length > 0 ? (
              filteredWorklistPatients.map((pat, idx) => {
                const isSelected = pat.id === activePatient?.id;
                const isConsultComplete = COMPLETED_CHECKUP_STATUSES.includes(pat.status);
                const isInConsult = pat.status === 'IN_CONSULTATION';
                const isWaitingForDoctor = pat.status === 'WAITING_FOR_DOCTOR';

                return (
                  <div
                    key={`${pat.id || 'pat'}-${idx}`}
                    onClick={() => {
                      setSelectedPatientId(pat.id);
                      setFeedbackMsg(null);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer text-xs ${
                      isSelected
                        ? 'border-slate-900 bg-[#faf7f0] ring-1 ring-slate-900/10'
                        : isConsultComplete
                        ? 'border-emerald-200 bg-emerald-50/30 hover:bg-emerald-50/60'
                        : 'border-stone-200 bg-white hover:bg-stone-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 bg-slate-900 text-white font-mono font-bold text-[10px] rounded-full">
                          TOKEN {pat.token}
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-slate-600 bg-stone-100 px-2 py-0.5 rounded-full">
                          {pat.patientNumber || pat.id}
                        </span>
                      </div>

                      {worklistTab === 'status' ? (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isInConsult
                              ? 'bg-indigo-100 text-indigo-800'
                              : isWaitingForDoctor
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isInConsult
                            ? 'In Consultation'
                            : isWaitingForDoctor
                            ? 'Awaiting Doctor'
                            : 'Checkup Complete'}
                        </span>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            pat.priority === 'Urgent'
                              ? 'bg-rose-100 text-rose-800'
                              : pat.priority === 'Priority'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {pat.priority}
                        </span>
                      )}
                    </div>

                    <div className="font-bold text-slate-900 mt-1.5 text-sm truncate">
                      {pat.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {pat.age} Y · {pat.gender} · {pat.symptoms.join(', ') || pat.department}
                    </div>

                    <div className="text-[11px] text-slate-500 mt-1 pt-1.5 border-t border-stone-100 flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-700">
                        {pat.doctor || 'Unassigned'}
                      </span>
                      {isConsultComplete ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCallNextPatient(pat);
                          }}
                          className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-semibold shrink-0 cursor-pointer"
                        >
                          Call Next →
                        </button>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-400">
                          {isInConsult
                            ? 'With Doctor'
                            : pat.status === 'TRIAGE_IN_PROGRESS'
                            ? 'Draft Saved'
                            : 'Waiting'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-16 px-4 text-center border border-dashed border-stone-200 rounded-2xl bg-[#fcfbf8] space-y-2.5">
                <div className="w-10 h-10 mx-auto rounded-xl bg-stone-100 text-slate-400 flex items-center justify-center">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-slate-800">
                  {worklistTab === 'status'
                    ? 'No consultation updates yet'
                    : 'No patients awaiting triage'}
                </div>
                <p className="text-xs text-slate-500">
                  {searchQuery.trim()
                    ? 'No patients match the current filter.'
                    : worklistTab === 'status'
                    ? 'Doctor checkup completions appear here automatically.'
                    : 'Queue is currently clear.'}
                </p>
                {!searchQuery.trim() && worklistTab !== 'status' && (
                  <button
                    type="button"
                    onClick={handleAddWalkInClick}
                    className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-stone-50 border border-stone-300 rounded-xl shadow-2xs transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-slate-600" />
                    <span>+ Add Walk-in to Queue</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: CONSULTATION STATUS ALERTS + PATIENT HEADER + TRIAGE FORM */}
        <div className="lg:col-span-8 space-y-4">
          {/* Automated Consultation Status Alert Banner (when Doctor completes a checkup) */}
          {unacknowledgedCompletions.length > 0 && (
            <div
              role="region"
              aria-label="Consultation Status Notifications"
              className="bg-emerald-50/90 border border-emerald-200 rounded-2xl overflow-hidden shadow-2xs"
            >
              <div className="px-4 py-2 bg-emerald-100/70 border-b border-emerald-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-950 text-xs font-bold">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                    <BellRing className="w-3 h-3" />
                  </span>
                  <span>
                    Consultation Status ({unacknowledgedCompletions.length}) · Ready for Next Patient
                  </span>
                </div>
                {waitingPatients.length > 0 && (
                  <span className="text-[11px] font-semibold text-emerald-800">
                    {waitingPatients.length} waiting in queue
                  </span>
                )}
              </div>

              <div className="divide-y divide-emerald-200/60 max-h-40 overflow-y-auto">
                {unacknowledgedCompletions.map((comp) => (
                  <div
                    key={getConsultationCompletionKey(comp)}
                    className="px-4 py-2.5 bg-white/80 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{comp.name}</span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                          {comp.token}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          {getConsultationOutcomeLabel(comp.status)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Doctor: <strong className="text-slate-800">{comp.doctor || 'Consultant'}</strong>
                        {comp.department ? ` · ${comp.department}` : ''}
                        {comp.consultation?.consultedAt ? ` · ${comp.consultation.consultedAt}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCallNextPatient(comp)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>Call Next Patient</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAcknowledgeConsultAlert(comp)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                        title="Dismiss alert"
                        aria-label={`Dismiss consultation alert for ${comp.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Compact Patient Identity Header Strip with Doctor Reassignment Dropdown */}
          <div className="bg-white border border-stone-200/90 rounded-2xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 font-mono font-bold text-sm flex items-center justify-center shrink-0">
                {activeInitials}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[11px] font-bold">
                    TOKEN {activePatient?.token || '--'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 font-mono text-[11px] font-semibold">
                    {activePatient ? activePatient.patientNumber || activePatient.id : 'PID --'}
                  </span>
                  <h1 className="text-base font-bold text-slate-900 truncate">
                    {activePatient?.name || 'No Patient Selected'}
                  </h1>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    {activePatient ? `${activePatient.age} Y · ${activePatient.gender}` : '-- Y · --'}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="px-2 py-0.2 rounded-full bg-rose-50 text-rose-700 border border-rose-100 font-semibold text-[11px]">
                    Blood: {activePatient?.bloodGroup || '--'}
                  </span>
                  <span className="text-slate-300">·</span>
                  <label className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <span>Doctor:</span>
                    <select
                      aria-label="Doctor Name"
                      disabled={!activePatient || !canReassignDoctor || selectableDoctors.length === 0}
                      value={activePatient?.doctor || ''}
                      onChange={(e) => handleDoctorReassign(e.target.value)}
                      title={
                        !activePatient
                          ? 'Select a patient first'
                          : !canReassignDoctor
                          ? 'Doctor cannot be reassigned after consultation begins'
                          : 'Reassign patient to another doctor before consultation'
                      }
                      className="px-2 py-0.5 bg-[#faf8f4] border border-stone-200 hover:border-stone-300 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-slate-400 cursor-pointer max-w-[200px]"
                    >
                      <option value="">
                        {selectableDoctors.length === 0 ? '--' : 'Select Doctor...'}
                      </option>
                      {selectableDoctors.map((doc) => (
                        <option key={doc.name} value={doc.name}>
                          {doc.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="text-slate-300">·</span>
                  <span>
                    Dept: <strong className="text-slate-700">{activePatient?.department || '--'}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                  activeStatusPill === 'Checkup Complete'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-[#f5f2eb] text-slate-600'
                }`}
              >
                {activeStatusPill}
              </span>
              <button
                type="button"
                disabled={!activePatient}
                onClick={() => activePatient && setIsHistoryModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-slate-500" />
                <span>Medical History</span>
              </button>
            </div>
          </div>

          {/* Main Triage Form Card */}
          <form
            onSubmit={handleCompleteAndSend}
            className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-2xs space-y-5"
          >
            {/* Feedback / Clinical Warning Strip */}
            {feedbackMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{feedbackMsg}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setFeedbackMsg(null)}
                  className="text-emerald-600 hover:text-emerald-900"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {activePatient && isReviewRequired && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Triage Alert:</strong>{' '}
                  {[
                    isSpO2Low ? `SpO2 ${spO2}%` : null,
                    isBpHigh ? `BP ${bpSystolic}/${bpDiastolic} mmHg` : null,
                    isTempHigh ? `Temp ${temperature}°F` : null,
                    painScore >= 7 ? `Pain ${painScore}/10` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            )}

            {/* 1. CHIEF COMPLAINT & HPI */}
            <section className="bg-[#faf6ee] border border-amber-200/60 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <h2 className="text-xs font-bold text-slate-900">
                    Chief Complaint & History of Present Illness (HPI)
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white border border-stone-200 text-[11px] font-medium text-slate-600">
                  Complaint:{' '}
                  <strong className="text-slate-900">
                    {activePatient?.symptoms?.length
                      ? activePatient.symptoms.join(', ')
                      : '--'}
                  </strong>
                </span>
              </div>

              <textarea
                rows={3}
                value={hpi}
                onChange={(e) => setHpi(e.target.value)}
                placeholder="Enter onset, duration, severity, and relieving factors..."
                className="w-full px-3.5 py-2.5 bg-white border border-stone-200/90 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-400 focus:ring-2 focus:ring-stone-200/60 resize-none"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-medium mr-1">
                  Quick Presets:
                </span>
                {QUICK_HPI_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setHpi((prev) => (prev ? `${prev} ${preset.text}` : preset.text))
                    }
                    className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-stone-100 text-slate-700 border border-stone-200 rounded-full transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 2. VITALS & ANTHROPOMETRICS */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <h2 className="text-xs font-bold text-slate-900">
                    Vitals & Anthropometrics
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleFillBaselineNormal}
                  className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                >
                  Fill Baseline Normal
                </button>
              </div>

              {/* 4 Vital Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {/* BP Card */}
                <div className="bg-[#f8f7f3] border border-stone-200/80 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600">BP (mmHg)</span>
                    <span
                      className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${bpBadge.cls}`}
                    >
                      {bpBadge.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      aria-label="BP Systolic"
                      value={bpSystolic}
                      onChange={(e) => setBpSystolic(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-sm font-bold font-mono text-slate-900 outline-none focus:border-slate-400"
                    />
                    <span className="text-slate-400 font-bold text-xs">/</span>
                    <input
                      type="number"
                      aria-label="BP Diastolic"
                      value={bpDiastolic}
                      onChange={(e) => setBpDiastolic(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-sm font-bold font-mono text-slate-900 outline-none focus:border-slate-400"
                    />
                  </div>
                </div>

                {/* Pulse & SpO2 Card */}
                <div className="bg-[#f8f7f3] border border-stone-200/80 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600">Pulse & SpO2</span>
                    <span
                      className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${pulseSpo2Badge.cls}`}
                    >
                      {pulseSpo2Badge.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <input
                        type="number"
                        aria-label="Pulse Rate"
                        value={pulse}
                        onChange={(e) => setPulse(e.target.value)}
                        className="w-full pl-2.5 pr-8 py-1.5 bg-white border border-stone-200 rounded-lg text-sm font-bold font-mono text-slate-900 outline-none focus:border-slate-400"
                      />
                      <span className="text-[10px] text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                        bpm
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        aria-label="SpO2"
                        value={spO2}
                        onChange={(e) => setSpO2(e.target.value)}
                        className="w-full pl-2.5 pr-6 py-1.5 bg-white border border-stone-200 rounded-lg text-sm font-bold font-mono text-slate-900 outline-none focus:border-slate-400"
                      />
                      <span className="text-[10px] text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                </div>

                {/* Temp & Resp Card */}
                <div className="bg-[#f8f7f3] border border-stone-200/80 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600">Temp & Resp</span>
                    <span
                      className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${tempRespBadge.cls}`}
                    >
                      {tempRespBadge.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        aria-label="Temperature"
                        value={temperature}
                        onChange={(e) => setTemperature(e.target.value)}
                        className="w-full pl-2.5 pr-6 py-1.5 bg-white border border-stone-200 rounded-lg text-sm font-bold font-mono text-slate-900 outline-none focus:border-slate-400"
                      />
                      <span className="text-[10px] text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                        °F
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        aria-label="Respiratory Rate"
                        value={respiratoryRate}
                        onChange={(e) => setRespiratoryRate(e.target.value)}
                        className="w-full pl-2.5 pr-6 py-1.5 bg-white border border-stone-200 rounded-lg text-sm font-bold font-mono text-slate-900 outline-none focus:border-slate-400"
                      />
                      <span className="text-[10px] text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                        /m
                      </span>
                    </div>
                  </div>
                </div>

                {/* Height / Wt / BMI Card */}
                <div className="bg-blue-50/60 border border-blue-200/70 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600">
                      Height / Wt / BMI
                    </span>
                    <span
                      className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${bmiBadge.cls}`}
                    >
                      {bmiBadge.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="number"
                      aria-label="Height cm"
                      title="Height (cm)"
                      value={height}
                      onChange={(e) => setHeight(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-blue-200/80 rounded-lg text-xs font-bold font-mono text-slate-900 outline-none focus:border-blue-400"
                    />
                    <input
                      type="number"
                      aria-label="Weight kg"
                      title="Weight (kg)"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-blue-200/80 rounded-lg text-xs font-bold font-mono text-slate-900 outline-none focus:border-blue-400"
                    />
                    <div
                      title="Calculated BMI (kg/m²)"
                      className="px-2 py-1.5 bg-white/80 border border-blue-200/80 rounded-lg text-xs font-bold font-mono text-slate-900 flex items-center justify-center"
                    >
                      {calculatedBMI}
                    </div>
                  </div>
                </div>
              </div>

              {/* Pain Score Quick Selector Strip */}
              <div className="bg-[#f8f7f3] border border-stone-200/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 flex items-center gap-2">
                  <strong className="text-slate-900">Pain Score (0–10):</strong>
                  <span className="font-mono font-semibold text-slate-700">
                    {painScore} · {getPainLabel(painScore)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {PAIN_SCORE_BUTTONS.map((val) => {
                    const selected = painScore === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPainScore(val)}
                        className={`w-8 h-7 rounded-lg text-xs font-mono font-bold border transition-all cursor-pointer ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. ALLERGIES & 4. NURSE TRIAGE NOTE */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 3. Allergies */}
              <section className="bg-[#f8f7f3] border border-stone-200/80 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h2 className="text-xs font-bold text-slate-900">Allergies</h2>
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">
                    {allergies.length === 0
                      ? 'None selected'
                      : `${allergies.length} selected`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ALLERGIES.map((item) => {
                    const selected = allergies.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handleToggleAllergy(item)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          selected
                            ? item === 'NKDA'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                  {allergies
                    .filter((a) => !QUICK_ALLERGIES.includes(a))
                    .map((custom) => (
                      <span
                        key={custom}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-600 text-white"
                      >
                        <span>{custom}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleAllergy(custom)}
                          className="hover:opacity-80 cursor-pointer"
                          aria-label={`Remove ${custom}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Add custom drug or food allergy..."
                    value={customAllergy}
                    onChange={(e) => setCustomAllergy(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomAllergy();
                      }
                    }}
                    className="flex-1 px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAllergy}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-stone-100 border border-stone-200 rounded-xl inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </section>

              {/* 4. Nurse Triage Note */}
              <section className="bg-[#f8f7f3] border border-stone-200/80 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    4
                  </span>
                  <h2 className="text-xs font-bold text-slate-900">Nurse Triage Note</h2>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TRIAGE_NOTES.map((chip) => {
                    const active = nurseNotes.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleToggleNoteChip(chip)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={nurseNotes}
                  onChange={(e) => setNurseNotes(e.target.value)}
                  placeholder="Enter concise triage observation..."
                  className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-400"
                />
              </section>
            </div>

            {/* FOOTER ACTION BAR */}
            <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="text-slate-500">
                  Routing to:{' '}
                  <strong className="text-slate-800">{activePatient?.doctor || '--'}</strong>
                </span>

                <div className="inline-flex items-center bg-[#f5f2eb] p-0.5 rounded-full border border-stone-200/80">
                  {(['Normal', 'Urgent', 'Critical'] as const).map((lvl) => {
                    const active = acuity === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => syncAcuityPriority(lvl)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer ${
                          active
                            ? lvl === 'Critical'
                              ? 'bg-rose-600 text-white'
                              : lvl === 'Urgent'
                              ? 'bg-amber-500 text-white'
                              : 'bg-emerald-100 text-emerald-800'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!activePatient}
                  onClick={handleSaveDraft}
                  className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-stone-100 disabled:opacity-50 disabled:cursor-not-allowed border border-stone-300 rounded-xl transition-colors cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="submit"
                  disabled={!activePatient}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Complete Triage & Send to Doctor</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Patient History Modal */}
      {activePatient && (
        <PatientHistoryModal
          patient={activePatient}
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
        />
      )}
    </div>
  );
};
