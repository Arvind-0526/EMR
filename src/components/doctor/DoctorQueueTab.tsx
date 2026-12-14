import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  FlaskConical,
  Search,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Patient } from '../../types/emr';

type QueueFilterKey = 'ALL_WAITING' | 'URGENT' | 'FOLLOW_UPS' | 'COMPLETED_TODAY';

interface DoctorQueueTabProps {
  patients: Patient[];
  doctorId?: string;
  doctorName?: string;
  filterMyPatientsOnly: boolean;
  onToggleMyPatients: (mineOnly: boolean) => void;
  onStartConsultation: (patient: Patient) => void;
  onViewHistory: (patient: Patient) => void;
}

const WAITING_DOCTOR_STATUSES: Patient['status'][] = [
  'WAITING_FOR_DOCTOR',
  'IN_CONSULTATION',
  'LAB_REPORT_READY',
  'LAB_COMPLETED',
  'REFERRED_WAITING',
];

const COMPLETED_TODAY_STATUSES: Patient['status'][] = [
  'READY_FOR_CHECKOUT',
  'DISCHARGED',
  'CLINICAL_COMPLETE',
  'CHECKED_OUT',
  'COMPLETED',
  'PHARMACY_PENDING',
  'PHARMACY_READY',
  'FOLLOW_UP_SCHEDULED',
];

const getQueueBadge = (status: Patient['status']): { label: string; cls: string } => {
  switch (status) {
    case 'WAITING_FOR_DOCTOR':
      return { label: 'Ready for Doctor', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
    case 'IN_CONSULTATION':
      return { label: 'In Consultation', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    case 'LAB_REPORT_READY':
    case 'LAB_COMPLETED':
      return { label: 'Lab Report Ready', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'REFERRED_WAITING':
      return { label: 'Referred Waiting', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    case 'IN_LAB':
    case 'LAB_ORDERED':
    case 'LAB_PROCESSING':
      return { label: 'In Lab', cls: 'bg-teal-50 text-teal-700 border-teal-200' };
    case 'READY_FOR_CHECKOUT':
      return { label: 'Ready for FD Check-Out', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'PHARMACY_PENDING':
    case 'PHARMACY_READY':
    case 'DISCHARGED':
    case 'CLINICAL_COMPLETE':
    case 'CHECKED_OUT':
    case 'COMPLETED':
      return { label: 'Seen / Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'FOLLOW_UP_SCHEDULED':
      return { label: 'Follow-Up', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    default:
      return { label: status.replace(/_/g, ' '), cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
};

const getVitalsSummaryBadge = (p: Patient): { label: string; isAlert: boolean; cls: string } => {
  if (!p.vitals) {
    return {
      label: 'Vitals Pending',
      isAlert: false,
      cls: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }
  const { bpSystolic, bpDiastolic, temperature, spO2 } = p.vitals;
  const alerts: string[] = [];
  if ((temperature ?? 0) >= 100.4) alerts.push(`${temperature}°F`);
  if ((bpSystolic ?? 0) >= 140 || (bpDiastolic ?? 0) >= 90) {
    alerts.push(`${bpSystolic}/${bpDiastolic} mmHg`);
  }
  if ((spO2 ?? 100) < 95) alerts.push(`SpO2 ${spO2}%`);

  if (alerts.length > 0) {
    return {
      label: `Vitals Alert (${alerts.join(', ')})`,
      isAlert: true,
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    label: 'Vitals Normal',
    isAlert: false,
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
};

export const DoctorQueueTab: React.FC<DoctorQueueTabProps> = ({
  patients,
  doctorId,
  doctorName,
  filterMyPatientsOnly,
  onToggleMyPatients,
  onStartConsultation,
  onViewHistory,
}) => {
  const [activeFilter, setActiveFilter] = useState<QueueFilterKey>('ALL_WAITING');
  const [searchQuery, setSearchQuery] = useState('');

  // Scope patients to the signed-in doctor when filterMyPatientsOnly is enabled
  const scopedList = useMemo(() => {
    if (!filterMyPatientsOnly || (!doctorName && !doctorId)) return patients;
    const normalized = (doctorName || '').trim().toLowerCase();
    return patients.filter((p) => {
      if (doctorId && p.assignedDoctorId && p.assignedDoctorId === doctorId) {
        return true;
      }
      if (normalized && (p.doctor || '').trim().toLowerCase() === normalized) {
        return true;
      }
      return false;
    });
  }, [patients, filterMyPatientsOnly, doctorName, doctorId]);

  const waitingPatients = useMemo(() => {
    const filtered = scopedList.filter((p) => {
      const effectiveVisitStatus = p.visitStatus || p.status;
      return (
        WAITING_DOCTOR_STATUSES.includes(p.status) &&
        !COMPLETED_TODAY_STATUSES.includes(effectiveVisitStatus) &&
        effectiveVisitStatus !== 'IN_LAB'
      );
    });
    const priorityRank = (p: Patient): number => {
      if (p.status === 'LAB_REPORT_READY' || p.status === 'LAB_COMPLETED') return 0;
      if (p.status === 'REFERRED_WAITING') return 1;
      if (p.status === 'IN_CONSULTATION') return 2;
      return 3;
    };
    return [...filtered].sort((a, b) => priorityRank(a) - priorityRank(b));
  }, [scopedList]);

  const seenTodayCount = useMemo(
    () => scopedList.filter((p) => COMPLETED_TODAY_STATUSES.includes(p.visitStatus || p.status)).length,
    [scopedList]
  );

  const labReadyCount = useMemo(
    () =>
      scopedList.filter(
        (p) =>
          p.status === 'LAB_REPORT_READY' ||
          p.status === 'LAB_COMPLETED' ||
          Boolean(p.consultation?.labOrders?.some((l) => l.status === 'Completed'))
      ).length,
    [scopedList]
  );

  const urgentPatients = useMemo(
    () =>
      waitingPatients.filter(
        (p) => p.priority === 'Urgent' || p.priority === 'Priority' || getVitalsSummaryBadge(p).isAlert
      ),
    [waitingPatients]
  );

  const followUpPatients = useMemo(
    () =>
      scopedList.filter(
        (p) =>
          p.status === 'FOLLOW_UP_SCHEDULED' ||
          p.appointmentType === 'Appointment' ||
          Boolean(p.pastVisits && p.pastVisits.length > 0) ||
          Boolean(p.encounters && p.encounters.length > 0)
      ),
    [scopedList]
  );

  const completedPatients = useMemo(
    () => scopedList.filter((p) => COMPLETED_TODAY_STATUSES.includes(p.status)),
    [scopedList]
  );

  const displayedPatients = useMemo(() => {
    let base: Patient[] = waitingPatients;
    if (activeFilter === 'URGENT') base = urgentPatients;
    else if (activeFilter === 'FOLLOW_UPS') base = followUpPatients;
    else if (activeFilter === 'COMPLETED_TODAY') base = completedPatients;

    if (!searchQuery.trim()) return base;
    const q = searchQuery.trim().toLowerCase();
    return base.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.patientNumber && p.patientNumber.toLowerCase().includes(q)) ||
        p.token.toLowerCase().includes(q) ||
        (p.phone && p.phone.toLowerCase().includes(q)) ||
        p.symptoms.some((s) => s.toLowerCase().includes(q))
    );
  }, [activeFilter, waitingPatients, urgentPatients, followUpPatients, completedPatients, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Top 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Waiting in Queue</div>
            <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {waitingPatients.length}
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Seen Today</div>
            <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {seenTodayCount}
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
            <Check className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Lab Return / Reports Ready</div>
            <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {labReadyCount}
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
            <FlaskConical className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Pills + Doctor Scope & Search Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'ALL_WAITING', label: `All Waiting (${waitingPatients.length})` },
              { id: 'URGENT', label: `Urgent (${urgentPatients.length})` },
              { id: 'FOLLOW_UPS', label: `Follow-Ups (${followUpPatients.length})` },
              { id: 'COMPLETED_TODAY', label: `Completed Today (${completedPatients.length})` },
            ] as const
          ).map((pill) => {
            const active = activeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveFilter(pill.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {doctorName && (
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onToggleMyPatients(true)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  filterMyPatientsOnly
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Patients
              </button>
              <button
                type="button"
                onClick={() => onToggleMyPatients(false)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  !filterMyPatientsOnly
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Doctors
              </button>
            </div>
          )}

          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search patient ID, token, or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 outline-none focus:border-teal-600"
            />
          </div>
        </div>
      </div>

      {/* Waiting Room Patient Cards */}
      <div className="space-y-3">
        {displayedPatients.length > 0 ? (
          displayedPatients.map((pat, idx) => {
            const statusBadge = getQueueBadge(pat.status);
            const vitalsBadge = getVitalsSummaryBadge(pat);
            const allergies = pat.vitals?.allergies || [];
            const hasDrugAllergy =
              allergies.length > 0 && !(allergies.length === 1 && allergies[0] === 'NKDA');
            const isLabReturn =
              pat.status === 'LAB_REPORT_READY' || pat.status === 'LAB_COMPLETED';
            const isReferredWaiting = pat.status === 'REFERRED_WAITING';
            const leftBorderCls =
              pat.priority === 'Urgent' || vitalsBadge.isAlert
                ? 'border-l-rose-500'
                : isLabReturn
                ? 'border-l-amber-500'
                : isReferredWaiting
                ? 'border-l-purple-500'
                : 'border-l-teal-600';
            const nurseNoteText =
              pat.vitals?.nurseNotes ||
              pat.hpi ||
              pat.vitals?.historyOfPresentIllness ||
              'No nurse triage note recorded.';
            const medicalHistoryText =
              pat.vitals?.medicalHistory && pat.vitals.medicalHistory.length > 0
                ? pat.vitals.medicalHistory.join(', ')
                : pat.pastVisits && pat.pastVisits.length > 0
                ? pat.pastVisits.map((v) => v.diagnosis).slice(0, 2).join(', ')
                : 'No chronic conditions recorded';

            return (
              <div
                key={`${pat.id || 'pat'}-${idx}`}
                className={`bg-white border border-slate-200/90 border-l-4 ${leftBorderCls} rounded-2xl p-4 shadow-2xs hover:shadow-xs transition-all grid grid-cols-1 lg:grid-cols-12 gap-4 items-center`}
              >
                {/* Token & UHID Tile */}
                <div className="lg:col-span-1 flex lg:flex-col items-center lg:justify-center gap-2 bg-slate-50 border border-slate-200/80 rounded-xl py-2.5 px-3 text-center">
                  <span className="text-base font-extrabold font-mono text-teal-800 leading-none">
                    {pat.token}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 truncate max-w-[90px]">
                    {pat.patientNumber || pat.id}
                  </span>
                </div>

                {/* Patient Info + Chief Complaint + Allergy/Vitals */}
                <div className="lg:col-span-4 space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 truncate">{pat.name}</span>
                    <span className="text-xs font-medium text-slate-500">
                      {pat.age}y / {pat.gender ? pat.gender.charAt(0).toUpperCase() : '-'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 leading-snug">
                    <strong className="text-slate-800">Chief Complaint:</strong>{' '}
                    {pat.symptoms && pat.symptoms.length > 0
                      ? pat.symptoms.join(', ')
                      : pat.consultation?.chiefComplaint || 'General assessment'}
                  </div>

                  {isReferredWaiting && pat.consultation?.referral && (
                    <div className="text-[11px] bg-purple-50 border border-purple-200/80 text-purple-900 rounded-lg px-2 py-1 leading-snug">
                      <strong>Referred to {pat.consultation.referral.department}:</strong>{' '}
                      {pat.consultation.referral.reasons?.join(', ') || 'Specialist evaluation'}
                      {pat.consultation.referral.notes
                        ? ` — ${pat.consultation.referral.notes}`
                        : ''}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        hasDrugAllergy
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {hasDrugAllergy && <AlertTriangle className="w-3 h-3" />}
                      <span>
                        Allergy: {hasDrugAllergy ? allergies.join(', ') : 'NKDA'}
                      </span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${vitalsBadge.cls}`}
                    >
                      <span>{vitalsBadge.label}</span>
                    </span>
                  </div>
                </div>

                {/* Nurse Note & Check-in / Assigned Time */}
                <div className="lg:col-span-4 space-y-1.5 text-xs text-slate-600">
                  <div className="leading-snug line-clamp-2">
                    <strong className="text-slate-800">Nurse Note:</strong> {nurseNoteText}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>
                        Checked in: <strong className="text-slate-700">{pat.checkedInAt || pat.registeredAt}</strong>
                      </span>
                    </span>
                    {pat.doctor && (
                      <span>
                        Doctor: <strong className="text-slate-700">{pat.doctor}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Chronic History + Start Consultation CTA */}
                <div className="lg:col-span-3 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1 text-xs">
                    <div className="text-slate-600 truncate max-w-[180px]" title={medicalHistoryText}>
                      <strong className="text-slate-800">History:</strong> {medicalHistoryText}
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewHistory(pat)}
                      className="text-teal-700 hover:text-teal-900 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>View History</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartConsultation(pat)}
                    className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {pat.status === 'IN_CONSULTATION' ||
                    pat.status === 'LAB_REPORT_READY' ||
                    pat.status === 'LAB_COMPLETED'
                      ? 'Continue Consultation'
                      : COMPLETED_TODAY_STATUSES.includes(pat.visitStatus || pat.status)
                      ? 'Open Record'
                      : 'Start Consultation'}
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl py-16 px-6 text-center space-y-2.5">
            <div className="w-11 h-11 mx-auto rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div className="text-sm font-bold text-slate-800">
              No patients in {activeFilter.replace(/_/g, ' ').toLowerCase()}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {filterMyPatientsOnly && doctorName
                ? `No patients assigned to ${doctorName} matching this view. Patients routed after Nurse Triage appear here automatically.`
                : 'Patients routed to Doctor consultation after Nurse Triage appear here automatically.'}
            </p>
            {filterMyPatientsOnly && doctorName && (
              <button
                type="button"
                onClick={() => onToggleMyPatients(false)}
                className="mt-1 px-3.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer"
              >
                Show All Doctors Queue
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
