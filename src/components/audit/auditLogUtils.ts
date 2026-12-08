import { AuditLog, Patient, TimelineEvent } from '../../types/emr';
import { Department, HospitalSettings, LoginEvent } from '../../types/admin';
import { AppUser } from '../../types/auth';

export type AuditCategory = 'software' | 'clinical';
export type AuditDatePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

export interface UnifiedAuditRecord {
  id: string;
  category: AuditCategory;
  timestamp: Date | null;
  timeDisplay: string;
  user: string;
  role: string;
  action: string;
  details: string;
  ipAddress: string;
  patientId?: string;
  patientNumber?: string;
  patientName?: string;
  patientDisplay?: string;
  department?: string;
}

export interface SoftwareAuditFilters {
  dateRange: AuditDatePreset;
  customStart: string;
  customEnd: string;
  user: string;
  role: string;
  action: string;
  search: string;
}

export interface ClinicalAuditFilters {
  dateRange: AuditDatePreset;
  customStart: string;
  customEnd: string;
  user: string;
  role: string;
  department: string;
  patient: string;
  action: string;
  search: string;
}

export const AUDIT_DATE_OPTIONS: { value: AuditDatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

export function normalizeAuditRole(role?: string | null): string {
  if (!role) return 'Staff';
  const trimmed = role.trim();
  if (trimmed === 'Admin' || trimmed === 'Hospital Admin') return 'Business Admin';
  return trimmed;
}

export function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatAuditTimestamp(date: Date | null, fallback?: string): string {
  if (!date || Number.isNaN(date.getTime())) {
    return fallback || '—';
  }
  const monthDay = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeStr = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${monthDay}, ${timeStr}`;
}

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

export function extractEpochFromId(id?: string | null): Date | null {
  if (!id || typeof id !== 'string') return null;
  const msMatch = id.match(/^(?:LOG|TL|evt|NOTIF)-(\d{13})(?:-|$)/i);
  if (msMatch) {
    const d = new Date(Number(msMatch[1]));
    if (!Number.isNaN(d.getTime())) return d;
  }
  const secMatch = id.match(/^(?:LOG|TL|evt|NOTIF)-(\d{10})(?:-|$)/i);
  if (secMatch) {
    const d = new Date(Number(secMatch[1]) * 1000);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

export function parseAuditDateTime(raw?: string | null, idHint?: string | null): Date | null {
  const fromId = extractEpochFromId(idHint);
  if (fromId) return fromId;

  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD HH:MM(:SS) or ISO
  const ymd = trimmed.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?))?/i
  );
  if (ymd) {
    const y = parseInt(ymd[1], 10);
    const mo = parseInt(ymd[2], 10) - 1;
    const day = parseInt(ymd[3], 10);
    const t = ymd[4] ? parseTime12Or24(ymd[4]) : null;
    return new Date(y, mo, day, t?.hours ?? 0, t?.minutes ?? 0, t?.seconds ?? 0, 0);
  }

  // Time only ("12:11 PM") -> anchor to today
  const tOnly = parseTime12Or24(trimmed);
  if (tOnly) {
    const base = new Date();
    base.setHours(tOnly.hours, tOnly.minutes, tOnly.seconds, 0);
    return base;
  }

  const native = new Date(trimmed);
  if (!Number.isNaN(native.getTime())) return native;

  return null;
}

/**
 * Classifies an audit event into either:
 * - 'software': Login, logout, role switching, user/admin/department/doctor/service/pricing management,
 *   settings changes, exports, prints, and system/account activities.
 * - 'clinical': Patient record views, intake/registration, vitals/triage, diagnoses, consultations,
 *   prescriptions, medication dispensing, lab orders/results, radiology, follow-ups, discharges.
 */
export function classifyAuditCategory(
  action?: string | null,
  details?: string | null,
  hasPatientContext = false
): AuditCategory {
  const act = (action || '').toLowerCase();
  const det = (details || '').toLowerCase();

  // Explicitly Software / System / Administrative actions (always Software Access Logs)
  const softwareKeywords = [
    'login',
    'logout',
    'sign in',
    'sign out',
    'account locked',
    'session revoked',
    'role switch',
    'role created',
    'role permission',
    'user added',
    'user created',
    'user updated',
    'user deactivated',
    'user activated',
    'user deleted',
    'staff account',
    'staff profile',
    'business manager',
    'admin account',
    'doctor profile',
    'department ',
    'service ',
    'price ',
    'pricing',
    'settings',
    'updated profile',
    'password',
    'system initialized',
    'export',
    'report print',
    'printed report',
    'csv',
  ];

  if (softwareKeywords.some((kw) => act.includes(kw))) {
    return 'software';
  }

  // Explicitly Clinical / Patient Care actions
  const clinicalKeywords = [
    'vital',
    'triage',
    'hpi',
    'consultation',
    'diagnosis',
    'diagnoses',
    'prescription',
    'medication',
    'dispens',
    'pharmacy',
    'lab ',
    'lab order',
    'lab test',
    'laboratory',
    'radiology',
    'follow-up',
    'follow up',
    'discharge',
    'checked out',
    'new visit',
    'care plan',
    'viewed patient',
    'patient record',
    'patient chart',
    'registered patient',
    'patient intake',
    'clinical',
  ];

  if (clinicalKeywords.some((kw) => act.includes(kw))) {
    return 'clinical';
  }

  if (hasPatientContext) {
    return 'clinical';
  }

  if (det.includes('patient') && (det.includes('vitals') || det.includes('prescription') || det.includes('lab'))) {
    return 'clinical';
  }

  return 'software';
}

function isSuperAdminEntry(role?: string | null, user?: string | null, action?: string | null): boolean {
  if (role === 'Super Admin') return true;
  if (user && user.toLowerCase().includes('superadmin')) return true;
  if (user && user.toLowerCase().includes('super admin')) return true;
  if (action && action.startsWith('SUPER_ADMIN_')) return true;
  return false;
}

function mapLoginEventAction(eventType: LoginEvent['eventType']): string {
  switch (eventType) {
    case 'LOGIN_SUCCESS':
      return 'User Login';
    case 'LOGOUT':
      return 'User Logout';
    case 'LOGIN_FAILURE':
      return 'Failed Login Attempt';
    case 'ACCOUNT_LOCKED':
      return 'Account Locked';
    case 'SESSION_REVOKED':
      return 'Session Revoked';
    default:
      return 'User Login';
  }
}

function mapTimelineClinicalAction(ev: TimelineEvent): string {
  const t = (ev.title || '').toLowerCase();
  if (t.includes('vitals') || t.includes('triage')) return 'Recorded Vitals & HPI';
  if (t.includes('consultation updated')) return 'Updated Consultation';
  if (t.includes('consultation started') || t.includes('new visit')) return 'New Visit Started';
  if (t.includes('discharged')) return 'Patient Discharged';
  if (t.includes('follow-up')) return 'Follow-up Booked';
  if (t.includes('pharmacy')) return ev.title.replace(/^Pharmacy:\s*/i, '');
  if (t.includes('lab test')) return ev.title.replace(/^Lab Test:\s*/i, 'Lab Order ');
  if (t.includes('intake') || t.includes('registered')) return 'Registered Patient';
  if (t.includes('in consultation')) return 'Viewed Patient Record';
  return ev.title || 'Clinical Activity';
}

function getClinicalStageBucket(action: string): string {
  const a = action.toLowerCase();
  if (a.includes('register') || a.includes('intake')) return 'register';
  if (a.includes('vital') || a.includes('triage')) return 'vitals';
  if (a.includes('new visit')) return 'new_visit';
  if (a.includes('consult')) return 'consult';
  if (a.includes('prescription') || a.includes('dispens') || a.includes('pharmacy')) return 'pharmacy';
  if (a.includes('lab')) return 'lab';
  if (a.includes('follow')) return 'followup';
  if (a.includes('discharge')) return 'discharge';
  if (a.includes('checked out')) return 'checkout';
  return a;
}

/**
 * Unifies real EMR auditLogs, loginEvents (for IP address enrichment & historical logins),
 * and clinical patient timeline milestones (non-duplicate fallback) into Software Access
 * and Clinical Access lists strictly scoped to the current hospital business.
 */
export function buildUnifiedAuditRecords(params: {
  auditLogs: AuditLog[];
  loginEvents: LoginEvent[];
  patients: Patient[];
  users: AppUser[];
  departments: Department[];
}): {
  softwareLogs: UnifiedAuditRecord[];
  clinicalLogs: UnifiedAuditRecord[];
} {
  const { auditLogs, loginEvents, patients, users } = params;

  // Lookup maps for Patient ID -> Patient and User Name -> AppUser
  const patientById = new Map<string, Patient>();
  const patientByNum = new Map<string, Patient>();
  patients.forEach((p) => {
    if (p.id) patientById.set(p.id, p);
    if (p.patientNumber) patientByNum.set(p.patientNumber.toLowerCase(), p);
  });

  const userByName = new Map<string, AppUser>();
  users.forEach((u) => {
    if (u.name) userByName.set(u.name.trim().toLowerCase(), u);
    if (u.username) userByName.set(u.username.trim().toLowerCase(), u);
  });

  // Prepare tenant-safe login events for IP matching + deduplication
  const safeLoginEvents = loginEvents
    .filter((ev) => !isSuperAdminEntry(ev.role, ev.userName || ev.identifierSubmitted, ev.eventType))
    .map((ev) => ({
      ev,
      action: mapLoginEventAction(ev.eventType),
      date: parseAuditDateTime(ev.occurredAt, ev.id),
      userLower: (ev.userName || ev.identifierSubmitted || '').trim().toLowerCase(),
    }));

  const matchedLoginEventIds = new Set<string>();

  const findMatchingLoginIp = (
    user: string,
    action: string,
    date: Date | null
  ): string => {
    const actLower = action.toLowerCase();
    if (!actLower.includes('login') && !actLower.includes('logout') && !actLower.includes('locked')) {
      return 'Local Workstation';
    }
    const uLower = user.trim().toLowerCase();
    const matched = safeLoginEvents.find((item) => {
      if (matchedLoginEventIds.has(item.ev.id)) return false;
      const sameAction = item.action.toLowerCase() === actLower;
      if (!sameAction) return false;
      const sameUser =
        item.userLower === uLower ||
        (item.ev.identifierSubmitted || '').trim().toLowerCase() === uLower;
      if (!sameUser) return false;
      if (date && item.date) {
        return Math.abs(date.getTime() - item.date.getTime()) <= 180_000;
      }
      return true;
    });

    if (matched) {
      matchedLoginEventIds.add(matched.ev.id);
      return matched.ev.ipAddress || '127.0.0.1 (Workstation)';
    }
    return '127.0.0.1 (Workstation)';
  };

  const resolvePatientMeta = (patientId?: string, patientName?: string, role?: string, action?: string) => {
    const matchedPatient =
      (patientId ? patientById.get(patientId) : undefined) ||
      (patientId ? patientByNum.get(patientId.toLowerCase()) : undefined);

    const pNum = matchedPatient?.patientNumber || patientId || '';
    const pName = matchedPatient?.name || patientName || '';
    const patientDisplay =
      pNum && pName ? `${pNum} - ${pName}` : pName || pNum || '';

    // Determine department cleanly from patient or clinical specialty
    const actLower = (action || '').toLowerCase();
    let dept = matchedPatient?.department || '';
    if (!dept) {
      if (actLower.includes('pharmacy') || actLower.includes('prescription') || role === 'Pharmacy') {
        dept = 'Pharmacy';
      } else if (actLower.includes('lab') || role === 'Laboratory') {
        dept = 'Laboratory';
      }
    }

    return {
      patientId: matchedPatient?.id || patientId,
      patientNumber: pNum || undefined,
      patientName: pName || undefined,
      patientDisplay: patientDisplay || undefined,
      department: dept || 'General OPD',
    };
  };

  const softwareLogs: UnifiedAuditRecord[] = [];
  const clinicalLogs: UnifiedAuditRecord[] = [];
  const clinicalDedupeKeys = new Set<string>();

  // 1. Process all existing EMR auditLogs
  auditLogs.forEach((log, idx) => {
    if (isSuperAdminEntry(log.role, log.user, log.action)) return;

    const role = normalizeAuditRole(log.role);
    const user = (log.user || 'Staff Member').trim();
    const action = (log.action || 'System Activity').trim();
    const details = (log.details || '').trim();
    const date = parseAuditDateTime(log.time, log.id);
    const hasPatient = Boolean(log.patientId || log.patientName);
    const category = classifyAuditCategory(action, details, hasPatient);

    if (category === 'software') {
      const ipAddress = findMatchingLoginIp(user, action, date);
      softwareLogs.push({
        id: log.id || `sw-${idx}`,
        category: 'software',
        timestamp: date,
        timeDisplay: formatAuditTimestamp(date, log.time),
        user,
        role,
        action,
        details,
        ipAddress,
      });
    } else {
      const pMeta = resolvePatientMeta(log.patientId, log.patientName, role, action);
      const userObj = userByName.get(user.toLowerCase());
      const resolvedDept =
        pMeta.department !== 'General OPD'
          ? pMeta.department
          : userObj?.department && userObj.department !== 'Executive Operations'
          ? userObj.department
          : pMeta.department;

      const minuteBucket = date ? Math.floor(date.getTime() / 90_000) : 0;
      if (pMeta.patientId) {
        clinicalDedupeKeys.add(`${pMeta.patientId}|${getClinicalStageBucket(action)}|${minuteBucket}`);
        clinicalDedupeKeys.add(`${pMeta.patientId}|${getClinicalStageBucket(action)}|${minuteBucket - 1}`);
        clinicalDedupeKeys.add(`${pMeta.patientId}|${getClinicalStageBucket(action)}|${minuteBucket + 1}`);
      }

      clinicalLogs.push({
        id: log.id || `cl-${idx}`,
        category: 'clinical',
        timestamp: date,
        timeDisplay: formatAuditTimestamp(date, log.time),
        user,
        role,
        action,
        details,
        ipAddress: 'Local Workstation',
        patientId: pMeta.patientId,
        patientNumber: pMeta.patientNumber,
        patientName: pMeta.patientName,
        patientDisplay: pMeta.patientDisplay,
        department: resolvedDept,
      });
    }
  });

  // 2. Include any historical tenant LoginEvents not already represented in auditLogs
  safeLoginEvents.forEach(({ ev, action, date }) => {
    if (matchedLoginEventIds.has(ev.id)) return;
    const role = normalizeAuditRole(ev.role);
    const user = (ev.userName || ev.identifierSubmitted || 'Staff Member').trim();
    const details =
      ev.eventType === 'LOGIN_SUCCESS'
        ? `${user} (${role}) signed in to the hospital EMR portal.`
        : ev.eventType === 'LOGOUT'
        ? `${user} (${role}) signed out of the hospital EMR portal.`
        : `Authentication event (${ev.eventType.replace(/_/g, ' ')})${
            ev.failureReasonCode ? ` — ${ev.failureReasonCode}` : ''
          }.`;

    softwareLogs.push({
      id: `login-${ev.id}`,
      category: 'software',
      timestamp: date,
      timeDisplay: formatAuditTimestamp(date, ev.occurredAt),
      user,
      role,
      action,
      details,
      ipAddress: ev.ipAddress || '127.0.0.1 (Workstation)',
    });
  });

  // 3. Supplement clinical patient timeline milestones not already covered in auditLogs (zero duplicates)
  patients.forEach((p) => {
    (p.timeline || []).forEach((ev) => {
      const action = mapTimelineClinicalAction(ev);
      const date = parseAuditDateTime(ev.time, ev.id);
      const minuteBucket = date ? Math.floor(date.getTime() / 90_000) : 0;
      const dedupeKey = `${p.id}|${getClinicalStageBucket(action)}|${minuteBucket}`;
      if (clinicalDedupeKeys.has(dedupeKey)) return;
      clinicalDedupeKeys.add(dedupeKey);

      const role = normalizeAuditRole(ev.role || ev.stage);
      const pNum = p.patientNumber || p.id;
      const patientDisplay = `${pNum} - ${p.name}`;

      clinicalLogs.push({
        id: `tl-${p.id}-${ev.id}`,
        category: 'clinical',
        timestamp: date,
        timeDisplay: formatAuditTimestamp(date, ev.time),
        user: (ev.actor || role || 'Clinical Staff').trim(),
        role,
        action,
        details: (ev.description || ev.title || '').trim(),
        ipAddress: 'Local Workstation',
        patientId: p.id,
        patientNumber: pNum,
        patientName: p.name,
        patientDisplay,
        department: p.department || (ev.stage === 'Pharmacy' ? 'Pharmacy' : ev.stage === 'Laboratory' ? 'Laboratory' : 'General OPD'),
      });
    });
  });

  // Sort newest first
  const sortNewestFirst = (a: UnifiedAuditRecord, b: UnifiedAuditRecord) => {
    const ta = a.timestamp ? a.timestamp.getTime() : 0;
    const tb = b.timestamp ? b.timestamp.getTime() : 0;
    return tb - ta;
  };

  softwareLogs.sort(sortNewestFirst);
  clinicalLogs.sort(sortNewestFirst);

  return { softwareLogs, clinicalLogs };
}

export function isWithinAuditDateRange(
  date: Date | null,
  preset: AuditDatePreset,
  customStart: string,
  customEnd: string,
  now = new Date()
): boolean {
  if (preset === 'all') return true;
  if (!date) return false;

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (preset === 'today') {
    return date.getTime() >= startOfToday.getTime() && date.getTime() <= endOfToday.getTime();
  }
  if (preset === '7d') {
    const start = new Date(startOfToday.getTime() - 6 * 86_400_000);
    return date.getTime() >= start.getTime() && date.getTime() <= endOfToday.getTime();
  }
  if (preset === '30d') {
    const start = new Date(startOfToday.getTime() - 29 * 86_400_000);
    return date.getTime() >= start.getTime() && date.getTime() <= endOfToday.getTime();
  }
  if (preset === 'custom' && customStart && customEnd) {
    const s = parseAuditDateTime(customStart) || startOfToday;
    const eRaw = parseAuditDateTime(customEnd) || endOfToday;
    const start = new Date(s.getFullYear(), s.getMonth(), s.getDate(), 0, 0, 0, 0);
    const end = new Date(eRaw.getFullYear(), eRaw.getMonth(), eRaw.getDate(), 23, 59, 59, 999);
    const safeStart = start <= end ? start : end;
    const safeEnd = start <= end ? end : start;
    return date.getTime() >= safeStart.getTime() && date.getTime() <= safeEnd.getTime();
  }
  return true;
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAuditLogsCsv(
  category: AuditCategory,
  rows: UnifiedAuditRecord[],
  settings?: HospitalSettings
): void {
  const dateStamp = toLocalDateKey(new Date());
  const hospitalSlug = (settings?.hospitalName || 'nexerawe-emr')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const headers =
    category === 'software'
      ? ['Time', 'User', 'Role', 'Action', 'IP Address', 'Details']
      : ['Time', 'User', 'Role', 'Patient', 'Action / Clinical Activity', 'Department', 'Details'];

  const dataRows =
    category === 'software'
      ? rows.map((r) => [
          r.timeDisplay,
          r.user,
          r.role,
          r.action,
          r.ipAddress,
          r.details,
        ])
      : rows.map((r) => [
          r.timeDisplay,
          r.user,
          r.role,
          r.patientDisplay || '—',
          r.action,
          r.department || '—',
          r.details,
        ]);

  const csvContent =
    '\uFEFF' +
    [
      headers.map(escapeCsvCell).join(','),
      ...dataRows.map((row) => row.map(escapeCsvCell).join(',')),
    ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `${hospitalSlug}-${category === 'software' ? 'software-access-logs' : 'clinical-access-logs'}-${dateStamp}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
