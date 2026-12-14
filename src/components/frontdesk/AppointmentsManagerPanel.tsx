import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Globe,
  History,
  Pencil,
  Phone,
  Plus,
  Search,
  UserCheck,
  UserX,
  X,
  Ban,
} from 'lucide-react';
import { useEMR } from '../../store/emrContext';
import { AppointmentRecord, AppointmentStatus } from '../../types/emr';
import {
  formatTime12h,
  getHospitalDateTimeParts,
  getTimezoneShortLabel,
  validateAppointmentDateTime,
  zonedDateTimeToUtcMs,
} from '../../utils/timezone';
import { DEPARTMENTS_LIST } from '../../data/doctors';

export const APPOINTMENT_STATUS_OPTIONS: AppointmentStatus[] = [
  'Scheduled',
  'Checked In',
  'In Consultation',
  'Completed',
  'Cancelled',
  'No Show',
];

export const getAppointmentStatusBadgeClass = (status: AppointmentStatus): string => {
  switch (status) {
    case 'Scheduled':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'Checked In':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'In Consultation':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'No Show':
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
};

interface AppointmentsManagerPanelProps {
  onNewAppointmentClick?: () => void;
}

export const AppointmentsManagerPanel: React.FC<AppointmentsManagerPanelProps> = ({
  onNewAppointmentClick,
}) => {
  const {
    appointments,
    doctors,
    hospitalTimezone,
    focusedAppointmentId,
    setFocusedAppointmentId,
    setSelectedPatientId,
    updateAppointment,
    updateAppointmentStatus,
    updatePatientStatus,
  } = useEMR();

  const [statusFilter, setStatusFilter] = useState<'ALL' | AppointmentStatus>('ALL');
  const [dateScope, setDateScope] = useState<'ALL' | 'TODAY' | 'UPCOMING' | 'CUSTOM'>('ALL');
  const [customDate, setCustomDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingAppt, setEditingAppt] = useState<AppointmentRecord | null>(null);

  // Edit modal state
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editDoctor, setEditDoctor] = useState('');
  const [editStatus, setEditStatus] = useState<AppointmentStatus>('Scheduled');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});

  const hospNow = getHospitalDateTimeParts(Date.now(), hospitalTimezone);
  const tzLabel = getTimezoneShortLabel(hospitalTimezone);

  const openEditorForAppointment = (appt: AppointmentRecord) => {
    setEditingAppt(appt);
    setSelectedPatientId(appt.patientId);
    setEditDate(appt.appointmentDate);
    setEditTime(appt.appointmentTime);
    setEditDept(appt.department);
    setEditDoctor(appt.doctor);
    setEditStatus(appt.status);
    setEditNotes(appt.notes || '');
    setEditReason('');
    setEditError(null);
  };

  // Auto-open appointment record when navigated directly from a Front Desk notification
  useEffect(() => {
    if (!focusedAppointmentId) return;
    const match = appointments.find((a) => a.id === focusedAppointmentId);
    if (match) {
      openEditorForAppointment(match);
    }
  }, [focusedAppointmentId, appointments]);

  const allDepartments = useMemo(() => {
    const set = new Set<string>(DEPARTMENTS_LIST);
    doctors.forEach((d) => {
      if (d.department) set.add(d.department);
    });
    return Array.from(set);
  }, [doctors]);

  const statusCounts = useMemo(() => {
    const counts: Record<'ALL' | AppointmentStatus, number> = {
      ALL: appointments.length,
      Scheduled: 0,
      'Checked In': 0,
      'In Consultation': 0,
      Completed: 0,
      Cancelled: 0,
      'No Show': 0,
    };
    appointments.forEach((a) => {
      counts[a.status] = (counts[a.status] || 0) + 1;
    });
    return counts;
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    let list = [...appointments];
    if (statusFilter !== 'ALL') {
      list = list.filter((a) => a.status === statusFilter);
    }
    if (dateScope === 'TODAY') {
      list = list.filter((a) => a.appointmentDate === hospNow.dateStr);
    } else if (dateScope === 'UPCOMING') {
      list = list.filter((a) => a.appointmentDate >= hospNow.dateStr);
    } else if (dateScope === 'CUSTOM' && customDate) {
      list = list.filter((a) => a.appointmentDate === customDate);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.patientName.toLowerCase().includes(q) ||
          a.patientNumber.toLowerCase().includes(q) ||
          a.patientId.toLowerCase().includes(q) ||
          a.doctor.toLowerCase().includes(q) ||
          a.phone.toLowerCase().includes(q)
      );
    }

    return list.sort((a, b) => {
      const keyA = `${a.appointmentDate} ${a.appointmentTime}`;
      const keyB = `${b.appointmentDate} ${b.appointmentTime}`;
      return keyA.localeCompare(keyB);
    });
  }, [appointments, statusFilter, dateScope, customDate, searchQuery, hospNow.dateStr]);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAppt) return;

    const scheduleChanged =
      editDate !== editingAppt.appointmentDate || editTime !== editingAppt.appointmentTime;

    const validation = validateAppointmentDateTime(
      editDate,
      editTime,
      hospitalTimezone,
      { allowPast: !scheduleChanged }
    );
    if (!validation.valid) {
      setEditError(validation.combinedError || 'Invalid appointment date or time.');
      return;
    }

    updateAppointment(editingAppt.id, {
      appointmentDate: editDate,
      appointmentTime: editTime,
      timezone: hospitalTimezone,
      department: editDept,
      doctor: editDoctor,
      status: editStatus,
      notes: editNotes,
      changeReason:
        editReason.trim() ||
        (scheduleChanged ? 'Rescheduled at Front Desk' : 'Appointment record updated'),
    });

    setEditingAppt(null);
    setFocusedAppointmentId(null);
    setEditError(null);
  };

  const nowMs = Date.now();

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Scheduled Appointments & Status Management
            </h2>
            <span className="px-2 py-0.5 text-xs font-mono font-bold bg-slate-100 text-slate-700 rounded-md">
              {filteredAppointments.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-blue-600" />
              <span>
                Hospital Timezone: <strong className="text-slate-700">{hospitalTimezone}</strong>
              </span>
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-slate-600">Now: {hospNow.formattedDateTime}</span>
          </p>
        </div>

        {onNewAppointmentClick && (
          <button
            type="button"
            onClick={onNewAppointmentClick}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Book New Appointment</span>
          </button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', ...APPOINTMENT_STATUS_OPTIONS] as const).map((statusKey) => {
            const active = statusFilter === statusKey;
            return (
              <button
                key={statusKey}
                type="button"
                onClick={() => setStatusFilter(statusKey)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {statusKey === 'ALL' ? 'All' : statusKey} ({statusCounts[statusKey] || 0})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search patient name, ID, phone, or doctor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'All Dates' },
                { id: 'TODAY', label: 'Today' },
                { id: 'UPCOMING', label: 'Upcoming' },
                { id: 'CUSTOM', label: 'Pick Date' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateScope(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  dateScope === opt.id
                    ? 'bg-blue-50 border-blue-400 text-blue-700 font-semibold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {dateScope === 'CUSTOM' && (
              <input
                type="date"
                aria-label="Filter appointments by date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
              />
            )}
          </div>
        </div>
      </div>

      {/* Appointments List */}
      <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
        {filteredAppointments.length > 0 ? (
          filteredAppointments.map((appt) => {
            const apptTzLabel = getTimezoneShortLabel(appt.timezone || hospitalTimezone);
            const schedMs = zonedDateTimeToUtcMs(
              appt.appointmentDate,
              appt.appointmentTime,
              appt.timezone || hospitalTimezone
            );
            const isDueNow = appt.status === 'Scheduled' && schedMs !== null && nowMs >= schedMs;
            const isHighlighted = focusedAppointmentId === appt.id;
            const historyList = appt.previousScheduleHistory || [];
            const showHistory = Boolean(expandedHistoryIds[appt.id]);

            return (
              <div
                key={appt.id}
                className={`px-5 py-3.5 transition-colors ${
                  isHighlighted
                    ? 'bg-blue-50/70 ring-1 ring-inset ring-blue-300'
                    : isDueNow
                    ? 'bg-amber-50/40 hover:bg-amber-50/70'
                    : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-slate-900 text-white">
                        <Calendar className="w-3 h-3" />
                        <span>{appt.appointmentDate}</span>
                        <span className="text-slate-400">·</span>
                        <Clock className="w-3 h-3" />
                        <span>
                          {formatTime12h(appt.appointmentTime)} ({apptTzLabel})
                        </span>
                      </span>

                      <span
                        className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${getAppointmentStatusBadgeClass(
                          appt.status
                        )}`}
                      >
                        {appt.status}
                      </span>

                      {isDueNow && (
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-rose-600 text-white rounded-md animate-pulse">
                          Appointment Time Arrived
                        </span>
                      )}

                      {historyList.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => ({
                              ...prev,
                              [appt.id]: !prev[appt.id],
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                        >
                          <History className="w-3 h-3" />
                          <span>Audit Trail ({historyList.length})</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="text-sm font-bold text-slate-900">{appt.patientName}</span>
                      <span className="px-2 py-0.5 text-[11px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded">
                        {appt.patientNumber || appt.patientId}
                      </span>
                      {appt.phone && (
                        <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-600">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {appt.phone}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-blue-700">{appt.doctor}</span>
                      <span className="text-slate-300">·</span>
                      <span>{appt.department}</span>
                      {appt.symptoms && appt.symptoms.length > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>{appt.symptoms.join(', ')}</span>
                        </>
                      )}
                      {appt.notes && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="italic text-slate-500">"{appt.notes}"</span>
                        </>
                      )}
                    </div>

                    {showHistory && historyList.length > 0 && (
                      <div className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 space-y-1">
                        <div className="font-bold text-slate-700 uppercase tracking-wide text-[10px]">
                          Previous Appointment Audit History
                        </div>
                        {historyList.map((entry, idx) => (
                          <div key={idx} className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-slate-500">
                              {entry.changedAt.replace('T', ' ').slice(0, 16)}
                            </span>
                            <span>·</span>
                            <span>
                              Previous: <strong>{entry.previousDate}</strong> at{' '}
                              <strong>{formatTime12h(entry.previousTime)}</strong> ({entry.previousDoctor}) [
                              {entry.previousStatus}]
                            </span>
                            {entry.reason && <span className="text-slate-500">— {entry.reason}</span>}
                            <span className="text-slate-400">by {entry.changedBy}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      aria-label={`Appointment status for ${appt.patientName}`}
                      value={appt.status}
                      onChange={(e) =>
                        updateAppointmentStatus(
                          appt.id,
                          e.target.value as AppointmentStatus,
                          `Status updated to ${e.target.value} at Front Desk`
                        )
                      }
                      className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-800 outline-none focus:border-blue-600 cursor-pointer"
                    >
                      {APPOINTMENT_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    {appt.status === 'Scheduled' && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateAppointmentStatus(appt.id, 'Checked In')}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Check In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateAppointmentStatus(appt.id, 'Checked In', 'Appointment checked in directly to Doctor');
                            updatePatientStatus(appt.patientId, 'WAITING_FOR_DOCTOR', 'Appointment routed directly to Doctor queue');
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          title="Skip Triage & Send Scheduled Appointment Directly to Doctor Queue"
                        >
                          <span>Direct to Doctor</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditorForAppointment(appt)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit / Reschedule</span>
                    </button>

                    {(appt.status === 'Scheduled' || appt.status === 'Checked In') && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateAppointmentStatus(appt.id, 'Cancelled')}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 border border-slate-200 rounded-lg cursor-pointer"
                          title="Cancel Appointment"
                          aria-label={`Cancel appointment for ${appt.patientName}`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateAppointmentStatus(appt.id, 'No Show')}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                          title="Mark No Show"
                          aria-label={`Mark No Show for ${appt.patientName}`}
                        >
                          <UserX className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-14 px-6 text-center space-y-2">
            <div className="text-sm font-semibold text-slate-700">
              {appointments.length === 0
                ? 'No appointments scheduled.'
                : 'No appointments matching current filter'}
            </div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Switch to Appointment mode in Rapid Patient Intake or click &ldquo;Book New Appointment&rdquo; to schedule an appointment with an exact date and time.
            </p>
          </div>
        )}
      </div>

      {/* Edit / Reschedule Appointment Modal */}
      {editingAppt && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">
                  Edit / Reschedule Appointment · {editingAppt.patientName}
                </h3>
                <p className="text-[11px] text-slate-300 font-mono">
                  {editingAppt.patientNumber || editingAppt.patientId} · ID: {editingAppt.id} · TZ: {tzLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingAppt(null);
                  setFocusedAppointmentId(null);
                }}
                className="p-1 text-slate-300 hover:text-white rounded"
                aria-label="Close appointment editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              {editError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg font-medium">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Appointment Date ({tzLabel})
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => {
                      setEditDate(e.target.value);
                      setEditError(null);
                    }}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Appointment Time ({tzLabel})
                  </label>
                  <input
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => {
                      setEditTime(e.target.value);
                      setEditError(null);
                    }}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Department</label>
                  <select
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                  >
                    {allDepartments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Doctor</label>
                  <select
                    value={editDoctor}
                    onChange={(e) => setEditDoctor(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                  >
                    {doctors.map((doc) => (
                      <option key={doc.id} value={doc.name}>
                        {doc.name} ({doc.department})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Appointment Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as AppointmentStatus)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                  >
                    {APPOINTMENT_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Audit Reason (if rescheduled/updated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Patient requested afternoon slot"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Appointment Notes
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional reception / preparation notes..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingAppt(null);
                    setFocusedAppointmentId(null);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save Appointment Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
