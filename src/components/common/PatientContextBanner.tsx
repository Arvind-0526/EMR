import React, { useState } from 'react';
import { Patient } from '../../types/emr';
import { useEMR } from '../../store/emrContext';
import {
  User,
  Phone,
  Droplet,
  Clock,
  AlertTriangle,
  History,
  Users,
  CheckCircle2,
  Calendar,
  X,
  FileText,
  Stethoscope,
  Pill,
  Activity,
  ChevronRight,
} from 'lucide-react';
import { PatientHistoryModal } from './PatientHistoryModal';
import { formatTime12h, getTimezoneShortLabel } from '../../utils/timezone';

interface PatientContextBannerProps {
  patient: Patient;
  onOpenHistory?: () => void;
  showSticky?: boolean;
}

export const PatientContextBanner: React.FC<PatientContextBannerProps> = ({
  patient,
  onOpenHistory,
  showSticky = false,
}) => {
  const { findPatientsByPhone, setSelectedPatientId, hospitalTimezone } = useEMR();
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [showFamilyDropdown, setShowFamilyDropdown] = useState(false);

  // Check if other family members share this mobile number
  const familyMembers = React.useMemo(() => {
    if (!patient.phone) return [];
    return findPatientsByPhone(patient.phone).filter((p) => p.id !== patient.id);
  }, [patient.phone, findPatientsByPhone, patient.id]);

  const priorityColor = {
    Urgent: 'bg-rose-50 text-rose-700 border-rose-200 ring-rose-500/20',
    Priority: 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-500/20',
    Normal: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-500/20',
  }[patient.priority || 'Normal'];

  const statusLabel = (patient.status || 'WAITING_FOR_NURSE').replace(/_/g, ' ');

  return (
    <>
      <div
        className={`bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden transition-all ${
          showSticky ? 'sticky top-16 z-20 shadow-sm backdrop-blur-md bg-white/95' : ''
        }`}
      >
        {/* Top Identification Stripe */}
        <div className="bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-slate-400 font-medium">PATIENT ID:</span>
            <span className="font-mono font-bold text-sm tracking-wide bg-blue-600/30 text-blue-300 px-2.5 py-0.5 rounded border border-blue-400/40">
              {patient.patientNumber || patient.id}
            </span>
            <span className="text-slate-400 font-mono">Token: {patient.token}</span>
            <span className="hidden md:inline-block text-slate-500">•</span>
            <span className="hidden md:inline-block text-slate-300">
              Registered: {patient.registeredAt}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${
                patient.priority === 'Urgent'
                  ? 'bg-rose-500 text-white animate-pulse'
                  : patient.priority === 'Priority'
                  ? 'bg-amber-400 text-amber-950 font-bold'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {patient.priority === 'Urgent' && <AlertTriangle className="w-3 h-3" />}
              {patient.priority}
            </span>

            <span className="text-slate-400 font-medium capitalize bg-slate-800 px-2 py-0.5 rounded text-[11px]">
              {statusLabel}
            </span>
          </div>
        </div>

        {/* Primary Patient Context Card */}
        <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0 font-bold text-lg font-mono">
              {(patient.name || 'P')[0]?.toUpperCase()}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 leading-tight">
                  {patient.name}
                </h2>
                <span className="text-xs font-mono font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                  {patient.age} Y · {patient.gender}
                </span>
                {patient.bloodGroup && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-100">
                    <Droplet className="w-3 h-3 fill-rose-500 text-rose-500" />
                    {patient.bloodGroup}
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                {/* Mobile Number with Multi-Family Member Indicator */}
                <div className="relative inline-block">
                  <div className="flex items-center gap-1.5 font-mono text-slate-700 font-medium">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{patient.phone}</span>

                    {familyMembers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowFamilyDropdown(!showFamilyDropdown)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer transition-colors"
                        title="Multiple family members registered with this mobile number"
                      >
                        <Users className="w-3 h-3" />
                        <span>+{familyMembers.length} Family Member{familyMembers.length > 1 ? 's' : ''}</span>
                      </button>
                    )}
                  </div>

                  {/* Family Dropdown */}
                  {showFamilyDropdown && (
                    <div className="absolute left-0 top-full mt-1.5 w-72 bg-white rounded-lg shadow-xl border border-slate-200 p-2 z-30">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 px-1">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                          Family Shared Mobile ({patient.phone})
                        </span>
                        <button
                          onClick={() => setShowFamilyDropdown(false)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="mt-1 space-y-1">
                        <div className="p-1.5 rounded bg-blue-50/60 border border-blue-100 text-xs">
                          <span className="font-bold text-blue-900">{patient.name}</span>
                          <span className="ml-1 text-blue-700 font-mono text-[11px]">({patient.patientNumber || patient.id})</span>
                          <span className="ml-1 text-slate-400 font-medium">(Active)</span>
                        </div>
                        {familyMembers.map((fm, idx) => (
                          <div
                            key={`${fm.id || 'fm'}-${idx}`}
                            onClick={() => {
                              setSelectedPatientId(fm.id);
                              setShowFamilyDropdown(false);
                            }}
                            className="p-1.5 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 text-xs cursor-pointer flex items-center justify-between group transition-colors"
                          >
                            <div>
                              <div className="font-semibold text-slate-800 group-hover:text-blue-600">
                                {fm.name}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {fm.patientNumber || fm.id} · {fm.age}Y/{fm.gender}
                              </div>
                            </div>
                            <span className="text-[11px] text-blue-600 font-medium opacity-0 group-hover:opacity-100 flex items-center">
                              Select <ChevronRight className="w-3 h-3" />
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <span className="text-slate-300">•</span>
                <span>Dept: <strong className="text-slate-800">{patient.department}</strong></span>
                <span className="text-slate-300">•</span>
                <span>Doctor: <strong className="text-slate-800">{patient.doctor}</strong></span>
                <span className="text-slate-300">•</span>
                <span>Type: <strong className="text-slate-800">{patient.appointmentType}</strong></span>
                {patient.appointmentType === 'Appointment' &&
                  patient.appointmentDate &&
                  patient.appointmentTime && (
                    <>
                      <span className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
                        <Calendar className="w-3 h-3" />
                        <span>
                          {patient.appointmentDate} · {formatTime12h(patient.appointmentTime)} (
                          {getTimezoneShortLabel(patient.appointmentTimezone || hospitalTimezone)})
                        </span>
                        {patient.appointmentStatus && (
                          <span className="ml-1 text-[10px] uppercase tracking-wide text-indigo-700">
                            · {patient.appointmentStatus}
                          </span>
                        )}
                      </span>
                    </>
                  )}
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onOpenHistory) onOpenHistory();
                else setIsHistoryModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition-colors shadow-2xs"
            >
              <History className="w-4 h-4 text-blue-600" />
              <span>Medical History</span>
              {((patient.encounters && patient.encounters.length > 0) || (patient.pastVisits && patient.pastVisits.length > 0)) && (
                <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                  {patient.encounters?.length || patient.pastVisits?.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* History Modal */}
      {isHistoryModalOpen && (
        <PatientHistoryModal
          patient={patient}
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
        />
      )}
    </>
  );
};
