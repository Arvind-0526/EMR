import { Patient, PatientStatus, Doctor, TimelineEvent } from '../../types/emr';
import { Department, DoctorProfile, HospitalSettings } from '../../types/admin';
import { AppUser } from '../../types/auth';

export type DateRangePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

export interface ReportFilters {
  dateRange: DateRangePreset;
  customStart: string; // YYYY-MM-DD
  customEnd: string;   // YYYY-MM-DD
  department: string;  // '' = All Departments
  doctor: string;      // '' = All Doctors
}

export interface PeriodDelta {
  percent: number | null;
  previousValue: number;
  label: string;
}

export interface DepartmentSlice {
  id: string;
  name: string;
  code: string;
  count: number;
  percentage: number;
  color: string;
  patients: Patient[];
}

export interface DepartmentPerformanceRow {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  totalPatients: number;
  waiting: number;
  completed: number;
  completionRate: number;
  isHighQueue: boolean;
  patients: Patient[];
}

export interface DoctorPerformanceRow {
  id: string;
  name: string;
  department: string;
  specialization: string;
  room: string;
  status: 'Available' | 'In Consultation' | 'Busy' | 'Off Duty';
  totalPatients: number;
  waiting: number;
  completed: number;
  avgConsultationMinutes: number | null;
  consultationSampleCount: number;
  patients: Patient[];
}

export interface InpatientOverviewData {
  isConfigured: boolean;
  totalBeds: number;
  occupiedBeds: number;
  availableBeds: number;
  occupancyPercentage: number | null;
}

export interface OperationalInsight {
  id: string;
  tone: 'emerald' | 'purple' | 'amber' | 'red' | 'blue';
  icon: 'trend' | 'queue' | 'clock' | 'alert' | 'check';
  title: string;
  description: string;
  patients?: Patient[];
}

export interface ReportsDashboardData {
  filteredPatients: Patient[];
  allScopedPatients: Patient[];
  dateBoundsLabel: string;
  kpis: {
    totalOpd: number;
    totalOpdDelta: PeriodDelta | null;
    totalSparkline: number[];
    inPipeline: number;
    inPipelineDelta: PeriodDelta | null;
    pipelineSparkline: number[];
    completedVisits: number;
    completedRate: number;
    completedDelta: PeriodDelta | null;
    completedSparkline: number[];
    emergencyTotal: number;
    emergencyActiveWaiting: number;
    emergencyDelta: PeriodDelta | null;
    emergencySparkline: number[];
    emergencyPatients: Patient[];
    pipelinePatients: Patient[];
    completedPatients: Patient[];
  };
  patientsByDepartment: DepartmentSlice[];
  departmentPerformance: DepartmentPerformanceRow[];
  doctorPerformance: DoctorPerformanceRow[];
  inpatientOverview: InpatientOverviewData;
  keyInsights: OperationalInsight[];
  avgConsultationMinutes: number | null;
  avgConsultationDeltaMinutes: number | null;
}

// ============================================================================
// Status Classification (100% mutually exclusive across all EMR statuses)
// ============================================================================

export const COMPLETED_STATUSES: PatientStatus[] = [
  'DISCHARGED',
  'COMPLETED',
  'FOLLOW_UP_SCHEDULED',
];

export const PIPELINE_STATUSES: PatientStatus[] = [
  'REGISTERED',
  'WAITING_FOR_NURSE',
  'TRIAGE_IN_PROGRESS',
  'WAITING_FOR_DOCTOR',
  'IN_CONSULTATION',
  'LAB_ORDERED',
  'LAB_PROCESSING',
  'LAB_COMPLETED',
  'PHARMACY_PENDING',
  'PHARMACY_READY',
];

export const WAITING_QUEUE_STATUSES: PatientStatus[] = [
  'REGISTERED',
  'WAITING_FOR_NURSE',
  'TRIAGE_IN_PROGRESS',
  'WAITING_FOR_DOCTOR',
  'LAB_ORDERED',
  'LAB_PROCESSING',
  'PHARMACY_PENDING',
];

export const isCompletedStatus = (status: PatientStatus): boolean =>
  COMPLETED_STATUSES.includes(status);

export const isPipelineStatus = (status: PatientStatus): boolean =>
  PIPELINE_STATUSES.includes(status);

export const isEmergencyPatient = (p: Patient): boolean =>
  p.appointmentType === 'Emergency' || p.priority === 'Urgent';

// Consistent key normalization so "Dr. Arvind" and "Arvind" or casing/spacing never mismatch
export function normalizeDeptKey(name?: string | null): string {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeDoctorKey(name?: string | null): string {
  return (name || '')
    .trim()
    .replace(/^dr\.?\s+/i, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

// Curated palette for dynamic department doughnut slices
const DEPARTMENT_COLORS = [
  '#2563eb', // Blue
  '#8b5cf6', // Violet
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#06b6d4', // Cyan
  '#ec4899', // Pink
  '#6366f1', // Indigo
  '#94a3b8', // Slate
];

// ============================================================================
// Robust Timestamp Parsers for Existing NexeraWe EMR Formats
// ============================================================================

const MONTH_MAP: Record<string, number> = {
  january: 0, jan: 0,
  february: 1, feb: 1,
  march: 2, mar: 2,
  april: 3, apr: 3,
  may: 4,
  june: 5, jun: 5,
  july: 6, jul: 6,
  august: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9,
  november: 10, nov: 10,
  december: 11, dec: 11,
};

function parseTime12Or24(timeStr: string): { hours: number; minutes: number; seconds: number } | null {
  const cleaned = timeStr.trim();
  const m = cleaned.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let hours = parseInt(m[1], 10);
  const minutes = parseInt(m[2], 10);
  const seconds = m[3] ? parseInt(m[3], 10) : 0;
  const meridiem = m[4]?.toLowerCase();

  if (meridiem) {
    if (hours === 12) hours = meridiem === 'am' ? 0 : 12;
    else if (meridiem === 'pm') hours += 12;
  }
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes, seconds };
}

export function parseEmrTimestamp(raw?: string | null, referenceDate?: Date | null): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const timeOnly = parseTime12Or24(trimmed);
  if (timeOnly) {
    const base = referenceDate ? new Date(referenceDate.getTime()) : new Date();
    base.setHours(timeOnly.hours, timeOnly.minutes, timeOnly.seconds, 0);
    return base;
  }

  const ymdMatch = trimmed.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?))?/i
  );
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const t = ymdMatch[4] ? parseTime12Or24(ymdMatch[4]) : null;
    return new Date(year, month, day, t?.hours ?? 0, t?.minutes ?? 0, t?.seconds ?? 0, 0);
  }

  const dmyText = trimmed.match(
    /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?))?$/i
  );
  if (dmyText) {
    const day = parseInt(dmyText[1], 10);
    const monthIdx = MONTH_MAP[dmyText[2].toLowerCase()];
    const year = parseInt(dmyText[3], 10);
    if (monthIdx !== undefined) {
      const t = dmyText[4] ? parseTime12Or24(dmyText[4]) : null;
      return new Date(year, monthIdx, day, t?.hours ?? 0, t?.minutes ?? 0, t?.seconds ?? 0, 0);
    }
  }

  const native = new Date(trimmed);
  if (!Number.isNaN(native.getTime())) return native;

  return null;
}

export function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDate(dateKey: string): string {
  const d = parseEmrTimestamp(dateKey);
  if (!d) return dateKey;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—';
  if (minutes < 1) return '< 1 min';
  if (minutes >= 60) {
    const hrs = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  return `${minutes.toFixed(1)} min`;
}

const PLACEHOLDER_LOCAL_DATE_RE = /^2026-10-05(?:\s|$|T)/i;

export function isPlaceholderEmrDate(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return PLACEHOLDER_LOCAL_DATE_RE.test(trimmed);
}

/**
 * Extracts exact real timestamp from a TimelineEvent.
 * NexeraWe EMR generates timeline IDs as:
 *  - JS/local mode: "TL-<13-digit-ms>-..." (exact Unix ms when the event occurred)
 *  - PHP/MySQL mode: "TL-<10-digit-sec>-..." (exact Unix seconds when the event occurred)
 * Falls back to parsing ev.time anchored to fallbackDate.
 */
export function extractTimelineEventDate(
  ev?: Partial<TimelineEvent> | null,
  fallbackDate?: Date | null
): Date | null {
  if (!ev) return null;
  if (typeof ev.id === 'string') {
    const msMatch = ev.id.match(/^TL-(\d{13})(?:-|$)/);
    if (msMatch) {
      const d = new Date(Number(msMatch[1]));
      if (!Number.isNaN(d.getTime())) return d;
    }
    const secMatch = ev.id.match(/^TL-(\d{10})(?:-|$)/);
    if (secMatch) {
      const d = new Date(Number(secMatch[1]) * 1000);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  return parseEmrTimestamp(ev.time, fallbackDate);
}

export function getPatientRegistrationDate(patient: Patient): Date | null {
  // 1. If registeredAt is a real non-placeholder date (e.g. MySQL DATETIME or explicit date), trust it directly
  if (patient.registeredAt && !isPlaceholderEmrDate(patient.registeredAt)) {
    const parsedReal = parseEmrTimestamp(patient.registeredAt);
    if (parsedReal) return parsedReal;
  }

  // 2. Local EMR writes placeholder "2026-10-05 <time>", while timeline[0].id stores exact real epoch ms!
  const timeline = patient.timeline || [];
  for (const ev of timeline) {
    if (typeof ev.id === 'string' && /^TL-(\d{10,13})(?:-|$)/.test(ev.id)) {
      const fromTl = extractTimelineEventDate(ev);
      if (fromTl) return fromTl;
    }
  }

  // 3. Fallback to real calendar date from encounters or consultation if present, preserving check-in time-of-day
  const realCalendarAnchor =
    (patient.encounters?.[0]?.createdAt && !isPlaceholderEmrDate(patient.encounters[0].createdAt)
      ? parseEmrTimestamp(patient.encounters[0].createdAt)
      : null) ||
    (patient.consultation?.consultedAt && !isPlaceholderEmrDate(patient.consultation.consultedAt)
      ? parseEmrTimestamp(patient.consultation.consultedAt)
      : null) ||
    (patient.consultation?.discharge?.dischargedAt &&
    !isPlaceholderEmrDate(patient.consultation.discharge.dischargedAt)
      ? parseEmrTimestamp(patient.consultation.discharge.dischargedAt)
      : null);

  if (realCalendarAnchor) {
    const timeOnly =
      parseEmrTimestamp(patient.checkedInAt, realCalendarAnchor) ||
      (timeline[0]?.time ? parseEmrTimestamp(timeline[0].time, realCalendarAnchor) : null);
    return timeOnly || realCalendarAnchor;
  }

  // 4. Final fallback: parse registeredAt / checkedInAt / timeline[0].time as-is
  const fromReg = parseEmrTimestamp(patient.registeredAt);
  if (fromReg) return fromReg;
  const fromCheckedIn = parseEmrTimestamp(patient.checkedInAt);
  if (fromCheckedIn) return fromCheckedIn;
  if (timeline.length > 0) {
    return parseEmrTimestamp(timeline[0].time);
  }
  return null;
}

/**
 * Formats a patient's true registration date & time for UI drill-downs and CSV exports.
 */
export function formatPatientRegisteredDisplay(patient: Patient): string {
  const realDate = getPatientRegistrationDate(patient);
  if (realDate) {
    const dateKey = toLocalDateKey(realDate);
    const timeStr = realDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `${dateKey} ${timeStr}`;
  }
  return patient.registeredAt || patient.checkedInAt || '—';
}

function diffMinutesSafe(start: Date | null, end: Date | null, maxMinutes = 720): number | null {
  if (!start || !end) return null;
  const diff = (end.getTime() - start.getTime()) / 60000;
  if (diff < 0 || diff > maxMinutes) return null;
  return diff;
}

/**
 * Computes actual completed consultation duration strictly from real EMR timestamps.
 * Supports both multi-step consultations (IN_CONSULTATION -> routed out) and single-step
 * DoctorView saves (WAITING_FOR_DOCTOR -> DISCHARGE / PHARMACY / LAB / FOLLOW_UP).
 * Returns null if consultation is not completed or no valid timestamps exist.
 */
export function extractConsultationDurationMinutes(patient: Patient): number | null {
  const isConsultationDone =
    patient.status !== 'REGISTERED' &&
    patient.status !== 'WAITING_FOR_NURSE' &&
    patient.status !== 'TRIAGE_IN_PROGRESS' &&
    patient.status !== 'WAITING_FOR_DOCTOR' &&
    patient.status !== 'IN_CONSULTATION';

  if (!isConsultationDone && !patient.consultation?.discharge && !patient.consultation?.followUp) {
    return null;
  }

  const regDate = getPatientRegistrationDate(patient);
  const timeline = patient.timeline || [];

  const timedEvents = timeline
    .map((ev, index) => ({
      ev,
      index,
      date: extractTimelineEventDate(ev, regDate),
    }))
    .filter((item): item is { ev: TimelineEvent; index: number; date: Date } => item.date !== null);

  const isDoctorStartEvent = (ev: TimelineEvent): boolean => {
    const t = (ev.title || '').toLowerCase();
    return (
      t.includes('in consultation') ||
      t.includes('consultation started') ||
      ev.stage === 'Doctor'
    );
  };

  const isDoctorEndEvent = (ev: TimelineEvent): boolean => {
    const t = (ev.title || '').toLowerCase();
    return (
      t.includes('doctor consultation updated') ||
      t.includes('follow-up scheduled') ||
      t.includes('discharged') ||
      t.includes('pharmacy pending') ||
      t.includes('lab ordered') ||
      ev.stage === 'Discharge' ||
      ev.stage === 'Follow-up'
    );
  };

  const isExplicitConsultStart = (ev: TimelineEvent): boolean => {
    const t = (ev.title || '').toLowerCase();
    return t.includes('in consultation') || t.includes('consultation started');
  };

  const firstExplicitStart = timedEvents.find((item) => isExplicitConsultStart(item.ev));
  const firstDoctorStart = firstExplicitStart || timedEvents.find((item) => isDoctorStartEvent(item.ev));
  const lastDoctorEnd = [...timedEvents].reverse().find((item) => isDoctorEndEvent(item.ev));

  // Priority 1: Distinct start & end events within the Doctor consultation stage
  // (Skip if both events were emitted synchronously in the same save+discharge click without an explicit start)
  if (firstDoctorStart && lastDoctorEnd && firstDoctorStart.index < lastDoctorEnd.index) {
    const multiStep = diffMinutesSafe(firstDoctorStart.date, lastDoctorEnd.date);
    if (multiStep !== null && (Boolean(firstExplicitStart) || multiStep >= 0.05)) {
      return multiStep;
    }
  }

  // Priority 2: Single-step DoctorView completion — measure from Nurse triage completion
  // (when patient entered Doctor queue) or Intake Registration to Doctor completion
  if (lastDoctorEnd) {
    const nurseDone = [...timedEvents]
      .reverse()
      .find(
        (item) =>
          item.index < lastDoctorEnd.index &&
          (item.ev.stage === 'Nurse' ||
            (item.ev.title || '').toLowerCase().includes('vitals recorded') ||
            (item.ev.title || '').toLowerCase().includes('waiting for doctor'))
      );
    if (nurseDone) {
      const fromTriage = diffMinutesSafe(nurseDone.date, lastDoctorEnd.date);
      if (fromTriage !== null) return fromTriage;
    }

    const firstEvent = timedEvents[0];
    if (firstEvent && firstEvent.index < lastDoctorEnd.index) {
      const fromReg = diffMinutesSafe(firstEvent.date, lastDoctorEnd.date);
      if (fromReg !== null) return fromReg;
    }
  }

  // Priority 3: Fallback to non-timeline clinical timestamps (e.g. MySQL records without timeline)
  const consultedAt =
    patient.consultation?.consultedAt && !isPlaceholderEmrDate(patient.consultation.consultedAt)
      ? parseEmrTimestamp(patient.consultation.consultedAt, regDate)
      : null;
  const closedAt =
    (patient.consultation?.discharge?.dischargedAt &&
    !isPlaceholderEmrDate(patient.consultation.discharge.dischargedAt)
      ? parseEmrTimestamp(patient.consultation.discharge.dischargedAt, regDate)
      : null) ||
    (patient.consultation?.followUp?.scheduledAt &&
    !isPlaceholderEmrDate(patient.consultation.followUp.scheduledAt)
      ? parseEmrTimestamp(patient.consultation.followUp.scheduledAt, regDate)
      : null);

  if (consultedAt && closedAt) {
    const direct = diffMinutesSafe(consultedAt, closedAt);
    if (direct !== null) return direct;
  }

  const vitalsAt = patient.vitals?.recordedAt
    ? isPlaceholderEmrDate(patient.vitals.recordedAt)
      ? parseEmrTimestamp(patient.vitals.recordedAt.replace(PLACEHOLDER_LOCAL_DATE_RE, '').trim(), regDate)
      : parseEmrTimestamp(patient.vitals.recordedAt, regDate)
    : null;

  if (vitalsAt && (closedAt || consultedAt)) {
    const fromVitals = diffMinutesSafe(vitalsAt, closedAt || consultedAt);
    if (fromVitals !== null) return fromVitals;
  }

  if (regDate && (closedAt || consultedAt)) {
    return diffMinutesSafe(regDate, closedAt || consultedAt);
  }

  return null;
}

function averageOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function computeDelta(current: number, previous: number, label: string): PeriodDelta | null {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) {
    return { percent: 100, previousValue: 0, label };
  }
  const pct = Math.round(((current - previous) / previous) * 1000) / 10;
  return { percent: pct, previousValue: previous, label };
}

// ============================================================================
// Date Bounds Resolution
// ============================================================================

export function resolveDateBounds(
  filters: ReportFilters,
  now: Date
): {
  start: Date | null;
  end: Date | null;
  prevStart: Date | null;
  prevEnd: Date | null;
  boundsLabel: string;
  comparisonLabel: string;
  periodNoun: string;
  prevPeriodNoun: string;
} {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (filters.dateRange === 'today') {
    return {
      start: startOfToday,
      end: endOfToday,
      prevStart: new Date(startOfToday.getTime() - 86400000),
      prevEnd: new Date(endOfToday.getTime() - 86400000),
      boundsLabel: `Today (${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})`,
      comparisonLabel: 'vs yesterday',
      periodNoun: 'today',
      prevPeriodNoun: 'yesterday',
    };
  }

  if (filters.dateRange === '7d') {
    const start = new Date(startOfToday.getTime() - 6 * 86400000);
    return {
      start,
      end: endOfToday,
      prevStart: new Date(start.getTime() - 7 * 86400000),
      prevEnd: new Date(start.getTime() - 1),
      boundsLabel: 'Last 7 Days',
      comparisonLabel: 'vs previous week',
      periodNoun: 'the last 7 days',
      prevPeriodNoun: 'the previous 7 days',
    };
  }

  if (filters.dateRange === '30d') {
    const start = new Date(startOfToday.getTime() - 29 * 86400000);
    return {
      start,
      end: endOfToday,
      prevStart: new Date(start.getTime() - 30 * 86400000),
      prevEnd: new Date(start.getTime() - 1),
      boundsLabel: 'Last 30 Days',
      comparisonLabel: 'vs previous 30 days',
      periodNoun: 'the last 30 days',
      prevPeriodNoun: 'the previous 30 days',
    };
  }

  if (filters.dateRange === 'custom' && filters.customStart && filters.customEnd) {
    const s = parseEmrTimestamp(filters.customStart) || startOfToday;
    const eRaw = parseEmrTimestamp(filters.customEnd) || endOfToday;
    const start = new Date(s.getFullYear(), s.getMonth(), s.getDate(), 0, 0, 0, 0);
    const end = new Date(eRaw.getFullYear(), eRaw.getMonth(), eRaw.getDate(), 23, 59, 59, 999);
    const safeStart = start <= end ? start : end;
    const safeEnd = start <= end ? end : start;
    const spanMs = safeEnd.getTime() - safeStart.getTime() + 1;
    const spanDays = Math.max(1, Math.round(spanMs / 86400000));
    return {
      start: safeStart,
      end: safeEnd,
      prevStart: new Date(safeStart.getTime() - spanMs),
      prevEnd: new Date(safeStart.getTime() - 1),
      boundsLabel: `${formatShortDate(toLocalDateKey(safeStart))} – ${formatShortDate(toLocalDateKey(safeEnd))}`,
      comparisonLabel: `vs prior ${spanDays}d`,
      periodNoun: 'the selected range',
      prevPeriodNoun: `the prior ${spanDays} days`,
    };
  }

  return {
    start: null,
    end: null,
    prevStart: null,
    prevEnd: null,
    boundsLabel: 'All Time',
    comparisonLabel: '',
    periodNoun: 'all recorded visits',
    prevPeriodNoun: '',
  };
}

// Build a 7-point real trend sparkline for each KPI card
function buildSparklineSeries(
  patients: Patient[],
  filters: ReportFilters,
  now: Date,
  predicate: (p: Patient) => boolean
): number[] {
  const matching = patients.filter(predicate);
  if (filters.dateRange === 'today') {
    // 7 two-hour buckets across the day (8AM - 10PM)
    const buckets = [0, 0, 0, 0, 0, 0, 0];
    matching.forEach((p) => {
      const d = getPatientRegistrationDate(p);
      if (!d) return;
      const idx = Math.min(6, Math.max(0, Math.floor((d.getHours() - 8) / 2)));
      buckets[idx] += 1;
    });
    return buckets;
  }

  // Last 7 days buckets ending at end date
  const endRef =
    filters.dateRange === 'custom' && filters.customEnd
      ? parseEmrTimestamp(filters.customEnd) || now
      : now;
  const keys: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(endRef.getFullYear(), endRef.getMonth(), endRef.getDate() - i);
    keys.push(toLocalDateKey(d));
  }
  const counts = new Map<string, number>();
  matching.forEach((p) => {
    const d = getPatientRegistrationDate(p);
    if (!d) return;
    const k = toLocalDateKey(d);
    counts.set(k, (counts.get(k) || 0) + 1);
  });
  return keys.map((k) => counts.get(k) || 0);
}

// ============================================================================
// Main Analytics Engine (Strictly 6 Requested Sections)
// ============================================================================

export function computeReportsDashboard(params: {
  patients: Patient[];
  doctors: Doctor[];
  departments: Department[];
  doctorProfiles: DoctorProfile[];
  doctorUsers?: AppUser[];
  filters: ReportFilters;
  now?: Date;
}): ReportsDashboardData {
  const { patients, doctors, departments, doctorProfiles, doctorUsers = [], filters } = params;
  const now = params.now || new Date();
  const bounds = resolveDateBounds(filters, now);

  // Deduplicate patients strictly by ID to prevent double-counting
  const uniquePatients: Patient[] = [];
  const seenIds = new Set<string>();
  for (const p of patients) {
    if (!p || !p.id || seenIds.has(p.id)) continue;
    seenIds.add(p.id);
    uniquePatients.push(p);
  }

  const filterDeptKey = normalizeDeptKey(filters.department);
  const filterDocKey = normalizeDoctorKey(filters.doctor);

  // Apply Department & Doctor filters using normalized keys
  const matchesDeptAndDoctor = (p: Patient): boolean => {
    if (filterDeptKey && normalizeDeptKey(p.department) !== filterDeptKey) {
      return false;
    }
    if (filterDocKey && normalizeDoctorKey(p.doctor) !== filterDocKey) {
      return false;
    }
    return true;
  };

  const allScopedPatients = uniquePatients.filter(matchesDeptAndDoctor);

  // Date-filtered patients
  const filteredPatients = allScopedPatients.filter((p) => {
    if (!bounds.start || !bounds.end) return true;
    const reg = getPatientRegistrationDate(p);
    if (!reg) return false;
    return reg.getTime() >= bounds.start.getTime() && reg.getTime() <= bounds.end.getTime();
  });

  // Previous equivalent period for comparison deltas
  const previousPatients =
    bounds.prevStart && bounds.prevEnd
      ? allScopedPatients.filter((p) => {
          const reg = getPatientRegistrationDate(p);
          if (!reg) return false;
          return reg.getTime() >= bounds.prevStart!.getTime() && reg.getTime() <= bounds.prevEnd!.getTime();
        })
      : [];

  const hasComparison = Boolean(bounds.prevStart && bounds.prevEnd);

  // ---- SECTION 2: 4 OVERVIEW KPI CARDS ----
  const totalOpd = filteredPatients.length;
  const pipelinePatients = filteredPatients.filter((p) => isPipelineStatus(p.status));
  const completedPatients = filteredPatients.filter((p) => isCompletedStatus(p.status));
  const emergencyPatients = filteredPatients.filter(isEmergencyPatient);
  const emergencyActiveWaiting = emergencyPatients.filter((p) => isPipelineStatus(p.status)).length;
  const completedRate =
    totalOpd > 0 ? Math.round((completedPatients.length / totalOpd) * 1000) / 10 : 0;

  const prevTotalOpd = previousPatients.length;
  const prevPipeline = previousPatients.filter((p) => isPipelineStatus(p.status)).length;
  const prevCompleted = previousPatients.filter((p) => isCompletedStatus(p.status)).length;
  const prevEmergency = previousPatients.filter(isEmergencyPatient).length;

  const sparklineSource = filters.dateRange === 'today' ? filteredPatients : allScopedPatients;

  // ---- SECTION 4B PREP: DYNAMIC DOCTORS UNIFICATION (Across doctorProfiles, emr.doctors, auth.users, patients) ----
  const doctorMap = new Map<
    string,
    {
      id: string;
      name: string;
      department: string;
      specialization: string;
      room: string;
      status: 'Available' | 'In Consultation' | 'Busy' | 'Off Duty';
    }
  >();

  doctorProfiles.forEach((dp) => {
    const key = normalizeDoctorKey(dp.name);
    if (!key) return;
    doctorMap.set(key, {
      id: dp.id,
      name: dp.name.trim(),
      department: (dp.department || '').trim() || 'Unassigned',
      specialization: (dp.specialization || '').trim() || 'Consultant',
      room: (dp.room || '').trim() || 'Unassigned',
      status: dp.status || 'Available',
    });
  });

  doctors.forEach((doc) => {
    const key = normalizeDoctorKey(doc.name);
    if (!key) return;
    const existing = doctorMap.get(key);
    if (!existing) {
      doctorMap.set(key, {
        id: doc.id,
        name: doc.name.trim(),
        department: (doc.department || '').trim() || 'Unassigned',
        specialization: (doc.specialization || '').trim() || 'Consultant',
        room: (doc.room || '').trim() || 'Unassigned',
        status: doc.status || 'Available',
      });
    } else {
      if (existing.department === 'Unassigned' && doc.department?.trim()) {
        existing.department = doc.department.trim();
      }
      if (existing.room === 'Unassigned' && doc.room?.trim()) {
        existing.room = doc.room.trim();
      }
      if (existing.specialization === 'Consultant' && doc.specialization?.trim()) {
        existing.specialization = doc.specialization.trim();
      }
    }
  });

  doctorUsers.forEach((u) => {
    const key = normalizeDoctorKey(u.name);
    if (!key) return;
    const existing = doctorMap.get(key);
    if (!existing) {
      doctorMap.set(key, {
        id: u.id,
        name: u.name.trim(),
        department: (u.department || '').trim() || 'Unassigned',
        specialization: (u.specialization || '').trim() || 'Consultant',
        room: (u.room || '').trim() || 'Unassigned',
        status: u.status === 'ACTIVE' ? 'Available' : 'Off Duty',
      });
    } else {
      if (existing.department === 'Unassigned' && u.department?.trim()) {
        existing.department = u.department.trim();
      }
      if (existing.room === 'Unassigned' && u.room?.trim()) {
        existing.room = u.room.trim();
      }
      if (existing.specialization === 'Consultant' && u.specialization?.trim()) {
        existing.specialization = u.specialization.trim();
      }
    }
  });

  filteredPatients.forEach((p) => {
    const dName = (p.doctor || '').trim();
    const key = normalizeDoctorKey(dName);
    if (!key) return;
    if (!doctorMap.has(key)) {
      doctorMap.set(key, {
        id: `doc-ref-${key}`,
        name: dName,
        department: (p.department || '').trim() || 'Unassigned',
        specialization: 'Consultant',
        room: 'Unassigned',
        status: 'Available',
      });
    }
  });

  // ---- SECTION 3 & 4A: DYNAMIC DEPARTMENTS (Never Hardcoded) ----
  const deptMap = new Map<string, { id: string; name: string; code: string; isActive: boolean }>();
  departments.forEach((d) => {
    const key = normalizeDeptKey(d.name);
    if (key && !deptMap.has(key)) {
      deptMap.set(key, { id: d.id, name: d.name.trim(), code: d.code, isActive: d.isActive });
    }
  });
  // Include departments referenced on doctors or patient records if not yet in master list
  Array.from(doctorMap.values()).forEach((doc) => {
    const dName = (doc.department || '').trim();
    const key = normalizeDeptKey(dName);
    if (key && key !== 'unassigned' && !deptMap.has(key)) {
      deptMap.set(key, {
        id: `dept-doc-${key}`,
        name: dName,
        code: dName.slice(0, 4).toUpperCase(),
        isActive: true,
      });
    }
  });
  filteredPatients.forEach((p) => {
    const dName = (p.department || '').trim() || 'Unassigned';
    const key = normalizeDeptKey(dName);
    if (!deptMap.has(key)) {
      deptMap.set(key, {
        id: `dept-ref-${key}`,
        name: dName,
        code: dName.slice(0, 4).toUpperCase(),
        isActive: true,
      });
    }
  });

  const selectedDoctorRecord = filterDocKey ? doctorMap.get(filterDocKey) : undefined;
  const selectedDoctorDeptKey = selectedDoctorRecord
    ? normalizeDeptKey(selectedDoctorRecord.department)
    : '';

  const departmentPerformance: DepartmentPerformanceRow[] = Array.from(deptMap.values())
    .filter((d) => !filterDeptKey || normalizeDeptKey(d.name) === filterDeptKey)
    .map((dept) => {
      const deptKey = normalizeDeptKey(dept.name);
      const deptPatients = filteredPatients.filter((p) => {
        const pDeptKey = normalizeDeptKey(p.department) || 'unassigned';
        return pDeptKey === deptKey;
      });
      const waitingCount = deptPatients.filter((p) => WAITING_QUEUE_STATUSES.includes(p.status)).length;
      const completedCount = deptPatients.filter((p) => isCompletedStatus(p.status)).length;
      const total = deptPatients.length;
      const completionRate = total > 0 ? Math.round((completedCount / total) * 1000) / 10 : 0;

      return {
        id: dept.id,
        name: dept.name,
        code: dept.code,
        isActive: dept.isActive,
        totalPatients: total,
        waiting: waitingCount,
        completed: completedCount,
        completionRate,
        isHighQueue: waitingCount >= 5,
        patients: deptPatients,
      };
    })
    .filter((row) => {
      // When filtering by a specific doctor, focus department breakdown on that doctor's department(s)
      if (!filterDocKey) return true;
      return row.totalPatients > 0 || normalizeDeptKey(row.name) === selectedDoctorDeptKey;
    })
    .sort((a, b) => b.totalPatients - a.totalPatients || b.waiting - a.waiting || a.name.localeCompare(b.name));

  // Doughnut slices (all configured departments dynamically)
  const patientsByDepartment: DepartmentSlice[] = departmentPerformance.map((dept, idx) => ({
    id: dept.id,
    name: dept.name,
    code: dept.code,
    count: dept.totalPatients,
    percentage: totalOpd > 0 ? Math.round((dept.totalPatients / totalOpd) * 1000) / 10 : 0,
    color: DEPARTMENT_COLORS[idx % DEPARTMENT_COLORS.length],
    patients: dept.patients,
  }));

  // ---- SECTION 4B: DYNAMIC DOCTORS PERFORMANCE ----
  const doctorPerformance: DoctorPerformanceRow[] = Array.from(doctorMap.values())
    .map((doc) => {
      const docKey = normalizeDoctorKey(doc.name);
      const docPatients = filteredPatients.filter((p) => normalizeDoctorKey(p.doctor) === docKey);
      const waiting = docPatients.filter((p) => WAITING_QUEUE_STATUSES.includes(p.status)).length;
      const completed = docPatients.filter((p) => isCompletedStatus(p.status)).length;
      const consultDurations = docPatients
        .map(extractConsultationDurationMinutes)
        .filter((v): v is number => v !== null);

      return {
        id: doc.id,
        name: doc.name,
        department: doc.department,
        specialization: doc.specialization,
        room: doc.room,
        status: doc.status,
        totalPatients: docPatients.length,
        waiting,
        completed,
        avgConsultationMinutes: averageOrNull(consultDurations),
        consultationSampleCount: consultDurations.length,
        patients: docPatients,
      };
    })
    .filter((doc) => {
      if (filterDocKey && normalizeDoctorKey(doc.name) !== filterDocKey) {
        return false;
      }
      if (
        filterDeptKey &&
        normalizeDeptKey(doc.department) !== filterDeptKey &&
        doc.totalPatients === 0
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.totalPatients - a.totalPatients || b.waiting - a.waiting || a.name.localeCompare(b.name));

  // ---- SECTION 5: INPATIENT OVERVIEW (Truthful Zero-Dummy State — No IPD Module in Phase 1 EMR) ----
  const inpatientOverview: InpatientOverviewData = {
    isConfigured: false,
    totalBeds: 0,
    occupiedBeds: 0,
    availableBeds: 0,
    occupancyPercentage: null,
  };

  // ---- SECTION 6: DATA-BACKED KEY INSIGHTS (Strictly Generated from Actual EMR Records) ----
  const currentConsultSamples = filteredPatients
    .map(extractConsultationDurationMinutes)
    .filter((v): v is number => v !== null);
  const prevConsultSamples = previousPatients
    .map(extractConsultationDurationMinutes)
    .filter((v): v is number => v !== null);

  const avgConsultationMinutes = averageOrNull(currentConsultSamples);
  const prevAvgConsultationMinutes = averageOrNull(prevConsultSamples);
  const avgConsultationDeltaMinutes =
    avgConsultationMinutes !== null && prevAvgConsultationMinutes !== null
      ? Math.round((avgConsultationMinutes - prevAvgConsultationMinutes) * 10) / 10
      : null;

  const keyInsights: OperationalInsight[] = [];

  // Insight 1: OPD Volume Trend vs Previous Period (only when records exist)
  if (totalOpd > 0) {
    if (hasComparison && prevTotalOpd > 0) {
      const diffPct = Math.round(((totalOpd - prevTotalOpd) / prevTotalOpd) * 1000) / 10;
      const direction = diffPct > 0 ? `increased by ${diffPct}%` : diffPct < 0 ? `decreased by ${Math.abs(diffPct)}%` : 'remained steady';
      keyInsights.push({
        id: 'insight-opd-trend',
        tone: diffPct >= 0 ? 'emerald' : 'blue',
        icon: 'trend',
        title: `OPD patients ${direction}`,
        description: `${totalOpd} visit${totalOpd === 1 ? '' : 's'} in ${bounds.periodNoun} vs ${prevTotalOpd} in ${bounds.prevPeriodNoun}.`,
        patients: filteredPatients,
      });
    } else {
      keyInsights.push({
        id: 'insight-opd-volume',
        tone: 'emerald',
        icon: 'trend',
        title: `${totalOpd} OPD visit${totalOpd === 1 ? '' : 's'} recorded in ${bounds.periodNoun}`,
        description: `${completedPatients.length} completed (${completedRate.toFixed(1)}%) and ${pipelinePatients.length} currently in pipeline.`,
        patients: filteredPatients,
      });
    }
  }

  // Insight 2: Highest Waiting Queue Department (only when waiting > 0)
  const busiestWaitingDept = [...departmentPerformance]
    .filter((d) => d.waiting > 0)
    .sort((a, b) => b.waiting - a.waiting)[0];

  if (busiestWaitingDept) {
    const deptWaitingPatients = busiestWaitingDept.patients.filter((p) =>
      WAITING_QUEUE_STATUSES.includes(p.status)
    );
    keyInsights.push({
      id: 'insight-dept-queue',
      tone: busiestWaitingDept.isHighQueue ? 'red' : 'purple',
      icon: 'queue',
      title: busiestWaitingDept.isHighQueue
        ? `${busiestWaitingDept.name} has a high waiting queue`
        : `${busiestWaitingDept.name} leads active waiting queue`,
      description: `${busiestWaitingDept.waiting} patient${busiestWaitingDept.waiting === 1 ? ' is' : 's are'} currently waiting in the OPD workflow.`,
      patients: deptWaitingPatients,
    });
  }

  // Insight 3: Average Consultation Time (only when real completed timestamps exist)
  if (avgConsultationMinutes !== null) {
    const deltaDesc =
      avgConsultationDeltaMinutes !== null
        ? avgConsultationDeltaMinutes > 0
          ? `Increased by ${avgConsultationDeltaMinutes.toFixed(1)} min compared to the previous period.`
          : avgConsultationDeltaMinutes < 0
          ? `Improved by ${Math.abs(avgConsultationDeltaMinutes).toFixed(1)} min compared to the previous period.`
          : `Unchanged compared to the previous period.`
        : `Calculated from ${currentConsultSamples.length} completed consultation record${currentConsultSamples.length === 1 ? '' : 's'}.`;

    keyInsights.push({
      id: 'insight-consult-time',
      tone: 'amber',
      icon: 'clock',
      title: `Average consultation time is ${formatDurationMinutes(avgConsultationMinutes)}`,
      description: deltaDesc,
      patients: completedPatients,
    });
  }

  // Insight 4: Active Emergency Cases OR Top Volume Department (backed strictly by actual data)
  if (emergencyActiveWaiting > 0) {
    const activeEmergPatients = emergencyPatients.filter((p) => isPipelineStatus(p.status));
    keyInsights.push({
      id: 'insight-emergency-active',
      tone: 'red',
      icon: 'alert',
      title: `${emergencyActiveWaiting} active emergency patient${emergencyActiveWaiting === 1 ? '' : 's'} waiting`,
      description: `${emergencyPatients.length} total emergency/urgent visit${emergencyPatients.length === 1 ? '' : 's'} in ${bounds.periodNoun}.`,
      patients: activeEmergPatients,
    });
  } else if (keyInsights.length < 4 && departmentPerformance.length > 0 && departmentPerformance[0].totalPatients > 0) {
    const topDept = departmentPerformance[0];
    keyInsights.push({
      id: 'insight-top-dept',
      tone: 'blue',
      icon: 'check',
      title: `${topDept.name} accounts for ${totalOpd > 0 ? Math.round((topDept.totalPatients / totalOpd) * 100) : 0}% of visits`,
      description: `${topDept.totalPatients} patient${topDept.totalPatients === 1 ? '' : 's'} seen with ${topDept.completionRate.toFixed(1)}% completion rate.`,
      patients: topDept.patients,
    });
  }

  return {
    filteredPatients,
    allScopedPatients,
    dateBoundsLabel: bounds.boundsLabel,
    kpis: {
      totalOpd,
      totalOpdDelta: hasComparison ? computeDelta(totalOpd, prevTotalOpd, bounds.comparisonLabel) : null,
      totalSparkline: buildSparklineSeries(sparklineSource, filters, now, () => true),
      inPipeline: pipelinePatients.length,
      inPipelineDelta: hasComparison
        ? computeDelta(pipelinePatients.length, prevPipeline, bounds.comparisonLabel)
        : null,
      pipelineSparkline: buildSparklineSeries(sparklineSource, filters, now, (p) =>
        isPipelineStatus(p.status)
      ),
      completedVisits: completedPatients.length,
      completedRate,
      completedDelta: hasComparison
        ? computeDelta(completedPatients.length, prevCompleted, bounds.comparisonLabel)
        : null,
      completedSparkline: buildSparklineSeries(sparklineSource, filters, now, (p) =>
        isCompletedStatus(p.status)
      ),
      emergencyTotal: emergencyPatients.length,
      emergencyActiveWaiting,
      emergencyDelta: hasComparison
        ? computeDelta(emergencyPatients.length, prevEmergency, bounds.comparisonLabel)
        : null,
      emergencySparkline: buildSparklineSeries(sparklineSource, filters, now, isEmergencyPatient),
      emergencyPatients,
      pipelinePatients,
      completedPatients,
    },
    patientsByDepartment,
    departmentPerformance,
    doctorPerformance,
    inpatientOverview,
    keyInsights: keyInsights.slice(0, 4),
    avgConsultationMinutes,
    avgConsultationDeltaMinutes,
  };
}

// ============================================================================
// CSV Export Generators (RFC 4180 Escaping, Respects Active Filters & Role)
// ============================================================================

export type CsvReportType =
  | 'full_census'
  | 'department_performance'
  | 'doctor_performance';

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvContent(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

export function triggerCsvDownload(
  reportType: CsvReportType,
  data: ReportsDashboardData,
  settings: HospitalSettings,
  includePii: boolean
): void {
  const dateStamp = toLocalDateKey(new Date());
  const hospitalSlug = (settings.hospitalName || 'nexerawe-emr')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  let csv = '';
  let filename = '';

  if (reportType === 'full_census') {
    const headers = includePii
      ? [
          'Patient ID',
          'Token',
          'Patient Name',
          'Age',
          'Gender',
          'Visit Type',
          'Priority',
          'Department',
          'Doctor',
          'Status',
          'Registered At',
        ]
      : [
          'Patient ID',
          'Token',
          'Age',
          'Gender',
          'Visit Type',
          'Priority',
          'Department',
          'Doctor',
          'Status',
          'Registered At',
        ];

    const rows = data.filteredPatients.map((p) =>
      includePii
        ? [
            p.patientNumber || p.id,
            p.token || '',
            p.name || '',
            p.age,
            p.gender || '',
            p.appointmentType || '',
            p.priority || '',
            p.department || '',
            p.doctor || '',
            (p.status || '').replace(/_/g, ' '),
            formatPatientRegisteredDisplay(p),
          ]
        : [
            p.patientNumber || p.id,
            p.token || '',
            p.age,
            p.gender || '',
            p.appointmentType || '',
            p.priority || '',
            p.department || '',
            p.doctor || '',
            (p.status || '').replace(/_/g, ' '),
            formatPatientRegisteredDisplay(p),
          ]
    );
    csv = buildCsvContent(headers, rows);
    filename = `${hospitalSlug}-opd-census-${dateStamp}.csv`;
  } else if (reportType === 'department_performance') {
    const headers = [
      'Department Code',
      'Department Name',
      'Total Patients',
      'Waiting Patients',
      'Completed Patients',
      'Completion %',
    ];
    const rows = data.departmentPerformance.map((d) => [
      d.code,
      d.name,
      d.totalPatients,
      d.waiting,
      d.completed,
      `${d.completionRate.toFixed(1)}%`,
    ]);
    csv = buildCsvContent(headers, rows);
    filename = `${hospitalSlug}-department-performance-${dateStamp}.csv`;
  } else {
    const headers = [
      'Doctor Name',
      'Department',
      'Assigned Room',
      'Total Patients',
      'Waiting Patients',
      'Completed Patients',
      'Avg. Consultation Time',
    ];
    const rows = data.doctorPerformance.map((doc) => [
      doc.name,
      doc.department,
      doc.room,
      doc.totalPatients,
      doc.waiting,
      doc.completed,
      formatDurationMinutes(doc.avgConsultationMinutes),
    ]);
    csv = buildCsvContent(headers, rows);
    filename = `${hospitalSlug}-doctor-performance-${dateStamp}.csv`;
  }

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
