import React from 'react';
import { BellRing, CalendarClock, CheckCircle2, ExternalLink, UserX, X } from 'lucide-react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { canUserSeeFrontDeskNotifications } from '../../store/appointmentSync';
import { formatTime12h, getTimezoneShortLabel, zonedDateTimeToUtcMs } from '../../utils/timezone';
import { AppointmentRecord } from '../../types/emr';

export const DueAppointmentAlertDock: React.FC = () => {
  const { currentUser, effectiveRole, navigate } = useAuth();
  const {
    dueAppointmentAlerts,
    hospitalTimezone,
    setSelectedPatientId,
    setFocusedAppointmentId,
    updateAppointmentStatus,
    dismissAppointmentAlert,
    notifications,
    markNotificationRead,
  } = useEMR();

  if (!currentUser || currentUser.role === 'Super Admin') return null;
  if (!canUserSeeFrontDeskNotifications(effectiveRole)) return null;
  if (dueAppointmentAlerts.length === 0) return null;

  const markLinkedNotificationRead = (appt: AppointmentRecord) => {
    const matching = notifications.find(
      (n) => !n.read && (n.appointmentId === appt.id || n.linkPatientId === appt.patientId)
    );
    if (matching) {
      markNotificationRead(matching.id);
    }
  };

  const handleOpenAppointment = (appt: AppointmentRecord) => {
    markLinkedNotificationRead(appt);
    setSelectedPatientId(appt.patientId);
    setFocusedAppointmentId(appt.id);
    navigate('/front-desk/appointments');
  };

  const handleCheckIn = (appt: AppointmentRecord) => {
    markLinkedNotificationRead(appt);
    updateAppointmentStatus(appt.id, 'Checked In', 'Checked in from Front Desk arrival notification');
    setSelectedPatientId(appt.patientId);
  };

  const handleNoShow = (appt: AppointmentRecord) => {
    markLinkedNotificationRead(appt);
    updateAppointmentStatus(appt.id, 'No Show', 'Marked No Show from Front Desk arrival notification');
  };

  const nowMs = Date.now();

  return (
    <div
      className="mx-4 lg:mx-5 mt-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/80 to-rose-50/70 shadow-sm overflow-hidden no-print"
      role="region"
      aria-label="Front Desk Appointment Arrival Notifications"
    >
      <div className="px-4 py-2.5 bg-amber-100/80 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-950">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-600 text-white animate-pulse">
            <BellRing className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-bold tracking-wide uppercase">
            Appointment Time Arrived ({dueAppointmentAlerts.length})
          </span>
          <span className="text-[11px] font-medium text-amber-800 hidden sm:inline">
            Front Desk Arrival & Check-In Alerts
          </span>
        </div>
        <span className="text-[11px] font-mono font-semibold text-amber-900">
          TZ: {getTimezoneShortLabel(hospitalTimezone)}
        </span>
      </div>

      <div className="divide-y divide-amber-200/70 max-h-60 overflow-y-auto">
        {dueAppointmentAlerts.map((appt) => {
          const tz = appt.timezone || hospitalTimezone;
          const tzLabel = getTimezoneShortLabel(tz);
          const schedMs = zonedDateTimeToUtcMs(appt.appointmentDate, appt.appointmentTime, tz);
          const diffMin = schedMs ? Math.max(0, Math.floor((nowMs - schedMs) / 60_000)) : 0;

          return (
            <div
              key={appt.id}
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-white/75 hover:bg-white transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{appt.patientName}</span>
                  <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 rounded">
                    {appt.patientNumber || appt.patientId}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-bold bg-rose-100 text-rose-800 rounded">
                    <CalendarClock className="w-3 h-3" />
                    <span>
                      {appt.appointmentDate} · {formatTime12h(appt.appointmentTime)} ({tzLabel})
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-amber-800">
                    {diffMin <= 0 ? 'Due now' : `${diffMin}m overdue`}
                  </span>
                </div>

                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800">{appt.doctor}</span>
                  <span className="text-slate-300">·</span>
                  <span>{appt.department}</span>
                  {appt.symptoms && appt.symptoms.length > 0 && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="truncate">{appt.symptoms.slice(0, 3).join(', ')}</span>
                    </>
                  )}
                  {appt.phone && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono">{appt.phone}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenAppointment(appt)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Appointment</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCheckIn(appt)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Check In</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNoShow(appt)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer"
                  title="Mark No Show"
                >
                  <UserX className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">No Show</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    markLinkedNotificationRead(appt);
                    dismissAppointmentAlert(appt.id);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Dismiss notification banner"
                  aria-label={`Dismiss notification for ${appt.patientName}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
