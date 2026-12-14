import {
  AppointmentHistoryEntry,
  AppointmentRecord,
  AppointmentStatus,
  NotificationItem,
  Patient,
  PatientStatus,
} from '../types/emr';
import {
  DEFAULT_HOSPITAL_TIMEZONE,
  formatTime12h,
  getTimezoneShortLabel,
  zonedDateTimeToUtcIso,
  zonedDateTimeToUtcMs,
} from '../utils/timezone';

export function buildAppointmentDueDedupeKey(
  appt: Pick<AppointmentRecord, 'id' | 'appointmentDate' | 'appointmentTime'>
): string {
  return `APPT_DUE::${appt.id}::${appt.appointmentDate}::${appt.appointmentTime}`;
}

export function canUserSeeFrontDeskNotifications(role?: string | null): boolean {
  return (
    role === 'Front Desk' ||
    role === 'Admin' ||
    role === 'Business Manager'
  );
}

export function mapPatientStatusToAppointmentStatus(
  patientStatus: PatientStatus,
  currentApptStatus?: AppointmentStatus
): AppointmentStatus | undefined {
  if (currentApptStatus === 'Cancelled' || currentApptStatus === 'No Show') {
    return currentApptStatus;
  }
  switch (patientStatus) {
    case 'REGISTERED':
      return 'Scheduled';
    case 'WAITING_FOR_NURSE':
    case 'TRIAGE_IN_PROGRESS':
    case 'WAITING_FOR_DOCTOR':
      return 'Checked In';
    case 'IN_CONSULTATION':
    case 'IN_LAB':
    case 'LAB_ORDERED':
    case 'LAB_PROCESSING':
    case 'LAB_REPORT_READY':
    case 'LAB_COMPLETED':
    case 'REFERRED_WAITING':
    case 'PHARMACY_PENDING':
    case 'PHARMACY_READY':
    case 'FOLLOW_UP_SCHEDULED':
    case 'CLINICAL_COMPLETE':
    case 'READY_FOR_CHECKOUT':
      return 'In Consultation';
    case 'DISCHARGED':
    case 'CHECKED_OUT':
    case 'COMPLETED':
      return 'Completed';
    default:
      return currentApptStatus;
  }
}

export function mapAppointmentStatusToPatientStatus(
  apptStatus: AppointmentStatus,
  existingPatientStatus?: PatientStatus
): PatientStatus {
  switch (apptStatus) {
    case 'Scheduled':
      return 'REGISTERED';
    case 'Checked In':
      return existingPatientStatus === 'TRIAGE_IN_PROGRESS' ||
        existingPatientStatus === 'WAITING_FOR_DOCTOR'
        ? existingPatientStatus
        : 'WAITING_FOR_NURSE';
    case 'In Consultation':
      return 'IN_CONSULTATION';
    case 'Completed':
      return existingPatientStatus === 'DISCHARGED' ? 'DISCHARGED' : 'COMPLETED';
    case 'Cancelled':
    case 'No Show':
      return 'DISCHARGED';
  }
}

export function applyAppointmentEditWithHistory(
  existing: AppointmentRecord,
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
  },
  actorName: string,
  nowIso: string = new Date().toISOString()
): AppointmentRecord {
  const nextDate = updates.appointmentDate ?? existing.appointmentDate;
  const nextTime = updates.appointmentTime ?? existing.appointmentTime;
  const nextTz = updates.timezone ?? existing.timezone ?? DEFAULT_HOSPITAL_TIMEZONE;
  const nextDoctor = updates.doctor ?? existing.doctor;
  const nextDept = updates.department ?? existing.department;
  const nextStatus = updates.status ?? existing.status;

  const scheduleOrStatusChanged =
    nextDate !== existing.appointmentDate ||
    nextTime !== existing.appointmentTime ||
    nextDoctor !== existing.doctor ||
    nextDept !== existing.department ||
    nextStatus !== existing.status;

  const history: AppointmentHistoryEntry[] = [...(existing.previousScheduleHistory || [])];
  if (scheduleOrStatusChanged) {
    history.push({
      changedAt: nowIso,
      changedBy: actorName,
      previousDate: existing.appointmentDate,
      previousTime: existing.appointmentTime,
      previousDoctor: existing.doctor,
      previousDepartment: existing.department,
      previousStatus: existing.status,
      reason: updates.changeReason || 'Appointment updated by Front Desk',
    });
  }

  const timeChanged =
    nextDate !== existing.appointmentDate ||
    nextTime !== existing.appointmentTime ||
    nextTz !== existing.timezone;

  const scheduledAtUtc =
    zonedDateTimeToUtcIso(nextDate, nextTime, nextTz) || existing.scheduledAtUtc || nowIso;

  return {
    ...existing,
    appointmentDate: nextDate,
    appointmentTime: nextTime,
    timezone: nextTz,
    scheduledAtUtc,
    doctor: nextDoctor,
    department: nextDept,
    status: nextStatus,
    priority: updates.priority ?? existing.priority,
    symptoms: updates.symptoms ?? existing.symptoms,
    notes: updates.notes ?? existing.notes,
    previousScheduleHistory: history,
    notificationGeneratedAt: timeChanged ? null : existing.notificationGeneratedAt ?? null,
    updatedAt: nowIso,
    updatedBy: actorName,
  };
}

export interface DueEvaluationResult {
  dueAppointments: AppointmentRecord[];
  newlyDueNotifications: NotificationItem[];
  newNotifiedKeys: string[];
  obsoleteNotificationIds: string[];
}

/**
 * Pure deterministic evaluator for scheduled appointments due against the hospital's timezone.
 * - Triggers for `Scheduled` appointments where current time >= scheduled time in hospital timezone.
 * - Deduplicates strictly using `APPT_DUE::<id>::<date>::<time>`.
 * - Handles missed appointments (after refresh/offline) and multiple appointments at the exact same slot.
 * - Flags stale unread due notifications when an appointment is rescheduled, cancelled, checked in, completed, or no-show.
 */
export function evaluateDueAppointmentsAndNotifications(params: {
  appointments: AppointmentRecord[];
  hospitalTimezone?: string;
  nowMs: number;
  notifiedKeys: string[];
  dismissedKeys: string[];
  existingNotifications: NotificationItem[];
  hospitalId: string;
}): DueEvaluationResult {
  const {
    appointments,
    hospitalTimezone,
    nowMs,
    notifiedKeys,
    dismissedKeys,
    existingNotifications,
    hospitalId,
  } = params;

  const activeScheduleKeyByApptId = new Map<string, string>();
  const dueAppointments: AppointmentRecord[] = [];
  const newlyDueNotifications: NotificationItem[] = [];
  const newNotifiedKeys: string[] = [];

  for (const appt of appointments) {
    if (!appt.id || !appt.appointmentDate || !appt.appointmentTime) continue;

    const tz = appt.timezone || hospitalTimezone || DEFAULT_HOSPITAL_TIMEZONE;
    const key = buildAppointmentDueDedupeKey(appt);

    if (appt.status === 'Scheduled') {
      activeScheduleKeyByApptId.set(appt.id, key);
    }

    if (appt.status !== 'Scheduled') continue;

    const scheduledMs =
      zonedDateTimeToUtcMs(appt.appointmentDate, appt.appointmentTime, tz) ??
      (appt.scheduledAtUtc ? Date.parse(appt.scheduledAtUtc) : NaN);

    if (!Number.isFinite(scheduledMs)) continue;
    if (nowMs < scheduledMs) continue;

    if (!dismissedKeys.includes(key)) {
      dueAppointments.push(appt);
    }

    const alreadyNotifiedInKeys = notifiedKeys.includes(key);
    const alreadyExistsInNotifs = existingNotifications.some((n) => n.dedupeKey === key);
    if (!alreadyNotifiedInKeys && !alreadyExistsInNotifs) {
      newNotifiedKeys.push(key);
      const time12h = formatTime12h(appt.appointmentTime);
      const tzLabel = getTimezoneShortLabel(tz);
      const pNum = appt.patientNumber || appt.patientId;
      const symptomsText =
        appt.symptoms && appt.symptoms.length > 0 ? ` · ${appt.symptoms.slice(0, 2).join(', ')}` : '';
      const details = `${appt.doctor} (${appt.department})${symptomsText} · ${appt.priority} Priority`;

      newlyDueNotifications.push({
        id: `NOTIF-APPT-${appt.id}-${nowMs}-${newlyDueNotifications.length + 1}`,
        time: `${time12h} ${tzLabel}`,
        title: 'Appointment Time Arrived',
        message: `${appt.patientName} (ID: ${pNum}) is scheduled for ${appt.appointmentDate} at ${time12h} (${tzLabel}) — ${details}.`,
        type: 'urgent',
        read: false,
        linkPatientId: appt.patientId,
        patientNumber: pNum,
        appointmentId: appt.id,
        appointmentDate: appt.appointmentDate,
        appointmentTime: appt.appointmentTime,
        appointmentDetails: details,
        targetRole: 'Front Desk',
        dedupeKey: key,
        createdAtMs: nowMs,
        hospitalId: appt.hospitalId || hospitalId,
      });
    }
  }

  // Mark obsolete unread due alerts when an appointment was cancelled, checked in, completed, no-show, or rescheduled
  const obsoleteNotificationIds: string[] = [];
  for (const notif of existingNotifications) {
    if (notif.read) continue;
    if (!notif.dedupeKey || !notif.dedupeKey.startsWith('APPT_DUE::')) continue;
    if (!notif.appointmentId) continue;

    const activeKey = activeScheduleKeyByApptId.get(notif.appointmentId);
    if (!activeKey || activeKey !== notif.dedupeKey) {
      obsoleteNotificationIds.push(notif.id);
    }
  }

  return {
    dueAppointments,
    newlyDueNotifications,
    newNotifiedKeys,
    obsoleteNotificationIds,
  };
}

export function backfillAppointmentsFromPatients(
  patients: Patient[],
  existingAppointments: AppointmentRecord[],
  defaultTimezone: string = DEFAULT_HOSPITAL_TIMEZONE
): AppointmentRecord[] {
  const byPatientOrId = new Set<string>();
  existingAppointments.forEach((a) => {
    byPatientOrId.add(a.id);
    if (a.patientId) byPatientOrId.add(`${a.patientId}::${a.appointmentDate}::${a.appointmentTime}`);
  });

  const additions: AppointmentRecord[] = [];
  for (const p of patients) {
    if (p.appointmentType !== 'Appointment' || !p.appointmentDate || !p.appointmentTime) continue;
    const apptId = p.appointmentId || `APT-${p.id}`;
    const composite = `${p.id}::${p.appointmentDate}::${p.appointmentTime}`;
    if (byPatientOrId.has(apptId) || byPatientOrId.has(composite)) continue;

    const tz = p.appointmentTimezone || defaultTimezone;
    const status =
      p.appointmentStatus ||
      mapPatientStatusToAppointmentStatus(p.status) ||
      'Scheduled';

    additions.push({
      id: apptId,
      hospitalId: p.hospitalId || 'HOSP-001',
      patientId: p.id,
      patientNumber: p.patientNumber || p.id,
      patientName: p.name,
      phone: p.phone,
      department: p.department,
      doctor: p.doctor,
      appointmentDate: p.appointmentDate,
      appointmentTime: p.appointmentTime,
      timezone: tz,
      scheduledAtUtc: zonedDateTimeToUtcIso(p.appointmentDate, p.appointmentTime, tz) || new Date().toISOString(),
      status,
      priority: p.priority || 'Normal',
      symptoms: p.symptoms || [],
      notes: '',
      previousScheduleHistory: [],
      createdAt: p.registeredAt || new Date().toISOString(),
      createdBy: p.registeredBy || 'Front Desk Staff',
    });
  }

  return additions.length > 0 ? [...existingAppointments, ...additions] : existingAppointments;
}
