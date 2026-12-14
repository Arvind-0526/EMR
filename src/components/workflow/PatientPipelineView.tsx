import React, { useState } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { Patient, PatientStatus } from '../../types/emr';
import { isAdminPortalRole } from '../../types/auth';
import {
  ClipboardList,
  Activity,
  Stethoscope,
  Home,
  Pill,
  FlaskConical,
  Calendar,
  ArrowRight,
  ArrowDown,
  User,
  Clock,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

export const PatientPipelineView: React.FC = () => {
  const { navigate, currentUser, startRolePreview } = useAuth();
  const {
    patients,
    setSelectedPatientId,
    setPrintDoc,
  } = useEMR();

  const [activeStageFilter, setActiveStageFilter] = useState<string | null>(null);

  // Group patients by workflow stages according to user's handwritten flowchart
  const fdPatients = patients.filter(
    (p) => p.status === 'REGISTERED' || p.status === 'WAITING_FOR_NURSE'
  );

  const nursePatients = patients.filter(
    (p) => p.status === 'TRIAGE_IN_PROGRESS' || p.status === 'WAITING_FOR_DOCTOR'
  );

  const doctorPatients = patients.filter(
    (p) =>
      p.status === 'IN_CONSULTATION' ||
      p.status === 'REFERRED_WAITING' ||
      p.status === 'LAB_REPORT_READY'
  );

  const readyCheckoutPatients = patients.filter(
    (p) => p.status === 'READY_FOR_CHECKOUT' || p.visitStatus === 'READY_FOR_CHECKOUT'
  );

  const dischargePatients = patients.filter(
    (p) =>
      p.status === 'DISCHARGED' ||
      p.status === 'CLINICAL_COMPLETE' ||
      p.status === 'CHECKED_OUT' ||
      p.status === 'COMPLETED'
  );

  const pharmacyPatients = patients.filter(
    (p) =>
      p.pharmacyStatus === 'PHARMACY_PENDING' ||
      p.pharmacyStatus === 'PHARMACY_READY' ||
      (!p.pharmacyStatus && (p.status === 'PHARMACY_PENDING' || p.status === 'PHARMACY_READY'))
  );

  const labPatients = patients.filter(
    (p) =>
      p.status === 'IN_LAB' ||
      p.status === 'LAB_ORDERED' ||
      p.status === 'LAB_PROCESSING' ||
      p.status === 'LAB_REPORT_READY' ||
      p.status === 'LAB_COMPLETED'
  );

  const followUpPatients = patients.filter(
    (p) => p.status === 'FOLLOW_UP_SCHEDULED'
  );

  const handleOpenPatientInModule = (patient: Patient, targetRoute: string, previewRoleName?: any) => {
    setSelectedPatientId(patient.id);
    if (isAdminPortalRole(currentUser?.role) && previewRoleName) {
      startRolePreview(previewRoleName);
    } else {
      navigate(targetRoute);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Hospital Workflow Pipeline
            </h1>
            <span className="text-xs px-2 py-0.5 rounded font-medium bg-blue-50 text-blue-800 border border-blue-200">
              Patient-In to Patient-Out
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Visual tracking of patient journey from registration through triage, doctor consultation, and downstream fulfillment.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (isAdminPortalRole(currentUser?.role)) startRolePreview('Front Desk');
              else navigate('/front-desk/register');
            }}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-sm"
          >
            + Register Patient
          </button>
        </div>
      </div>

      {/* Visual Flow Architecture (matching user's handwritten diagram) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm">
        <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center justify-between">
          <span>Active Pipeline Stages</span>
          <span className="text-[11px] font-normal text-slate-500 font-mono">
            Total In System: {patients.length} patients
          </span>
        </div>

        {/* Sequential 1 -> 2 -> 3 */}
        <div className="space-y-4">
          {/* Step 1: Front Desk */}
          <div className="border border-slate-300 rounded-md p-4 bg-slate-50/50 hover:bg-white transition-colors">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                  FD
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>1. Registration & Front Desk Module</span>
                    <span className="text-xs px-2 py-0.2 bg-blue-100 text-blue-800 rounded font-semibold">
                      {fdPatients.length} Waiting
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Patient Arrival · Demographic & Contact Intake · Smart Problem Autocomplete · Doctor Assignment
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  if (isAdminPortalRole(currentUser?.role)) startRolePreview('Front Desk');
                  else navigate('/front-desk/dashboard');
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1"
              >
                <span>Open Front Desk</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Patients Waiting */}
            {fdPatients.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {fdPatients.map((p, idx) => (
                  <div
                    key={`${p.id || 'p'}-${idx}`}
                    onClick={() => handleOpenPatientInModule(p, '/nurse/dashboard', 'Nurse')}
                    className="p-2 bg-white border border-slate-200 rounded hover:border-blue-400 hover:shadow-xs cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span className="px-1.5 py-0.2 bg-slate-100 font-mono text-[10px] rounded font-bold">
                          {p.token}
                        </span>
                        <span>{p.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                        {p.symptoms.join(', ')}
                      </div>
                    </div>
                    <span className="text-[10px] text-blue-600 font-medium hover:underline">
                      Start Triage →
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Directional Connector */}
          <div className="flex justify-center text-slate-400">
            <ArrowDown className="w-5 h-5" />
          </div>

          {/* Step 2: Nurse Module */}
          <div className="border border-slate-300 rounded-md p-4 bg-slate-50/50 hover:bg-white transition-colors">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-xs">
                  N
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>2. Nursing & Triage Module</span>
                    <span className="text-xs px-2 py-0.2 bg-amber-100 text-amber-800 rounded font-semibold">
                      {nursePatients.length} In Queue
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Pre-Doctor Assessment · Clinical Vitals Entry (BP, Pulse, Temp, SpO2, BMI) · Triage Routing
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  if (isAdminPortalRole(currentUser?.role)) startRolePreview('Nurse');
                  else navigate('/nurse/dashboard');
                }}
                className="text-xs font-medium text-amber-700 hover:text-amber-900 flex items-center gap-1"
              >
                <span>Open Nurse Station</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Patients Waiting */}
            {nursePatients.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {nursePatients.map((p, idx) => (
                  <div
                    key={`${p.id || 'p'}-${idx}`}
                    onClick={() => handleOpenPatientInModule(p, '/doctor/dashboard', 'Doctor')}
                    className="p-2 bg-white border border-slate-200 rounded hover:border-amber-400 hover:shadow-xs cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span className="px-1.5 py-0.2 bg-slate-100 font-mono text-[10px] rounded font-bold">
                          {p.token}
                        </span>
                        <span>{p.name}</span>
                        {p.priority === 'Urgent' && (
                          <span className="px-1 py-0.2 bg-red-100 text-red-800 text-[9px] rounded font-bold">
                            URGENT
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.vitals ? `BP ${p.vitals.bpSystolic}/${p.vitals.bpDiastolic} · SpO2 ${p.vitals.spO2}%` : 'Vitals Pending'}
                      </div>
                    </div>
                    <span className="text-[10px] text-indigo-600 font-medium hover:underline">
                      Consult →
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Directional Connector */}
          <div className="flex justify-center text-slate-400">
            <ArrowDown className="w-5 h-5" />
          </div>

          {/* Step 3: Doctor Consultation Module */}
          <div className="border border-slate-300 rounded-md p-4 bg-slate-50/50 hover:bg-white transition-colors">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center text-xs">
                  D
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>3. Doctor Consultation Module</span>
                    <span className="text-xs px-2 py-0.2 bg-indigo-100 text-indigo-800 rounded font-semibold">
                      {doctorPatients.length} In Progress
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Clinical Examination · ICD Diagnosis Autocomplete · Treatment Plan · Action Routing to 4 Paths
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  if (isAdminPortalRole(currentUser?.role)) startRolePreview('Doctor');
                  else navigate('/doctor/dashboard');
                }}
                className="text-xs font-medium text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
              >
                <span>Open Doctor EMR</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {doctorPatients.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {doctorPatients.map((p, idx) => (
                  <div
                    key={`${p.id || 'p'}-${idx}`}
                    onClick={() => handleOpenPatientInModule(p, '/doctor/dashboard', 'Doctor')}
                    className="p-2 bg-white border border-slate-200 rounded hover:border-indigo-400 cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span className="px-1.5 py-0.2 bg-slate-100 font-mono text-[10px] rounded font-bold">
                          {p.token}
                        </span>
                        <span>{p.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Dr. {p.doctor} · {p.department}
                      </div>
                    </div>
                    <span className="text-[10px] text-indigo-600 font-medium">
                      Open EMR →
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Branching Connectors to 4 Downstream Modules */}
          <div className="pt-2">
            <div className="text-[11px] font-bold text-slate-400 text-center uppercase tracking-wider mb-2">
              Decision & Action Routing (Doctor's Choices)
            </div>
            <div className="hidden md:flex items-center justify-around text-slate-400 px-6">
              <ArrowDown className="w-4 h-4" />
              <ArrowDown className="w-4 h-4" />
              <ArrowDown className="w-4 h-4" />
              <ArrowDown className="w-4 h-4" />
            </div>
          </div>

          {/* 4 Downstream Branches: Send Home, Medical Shop, Test, Next Checkup */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {/* Path A: Send Home (Discharge) */}
            <div className="border border-emerald-300 bg-emerald-50/40 rounded-md p-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-900">
                    <Home className="w-4 h-4 text-emerald-600" />
                    <span>Send Home (Discharge)</span>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded font-bold">
                    {dischargePatients.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Treatment complete. Prescription & advice finalized. Printable discharge summary.
                </p>
              </div>

              <div className="mt-3 pt-2 border-t border-emerald-200/60 space-y-1">
                {dischargePatients.slice(0, 2).map((p, idx) => (
                  <div
                    key={`${p.id || 'p'}-${idx}`}
                    onClick={() => {
                      setSelectedPatientId(p.id);
                      setPrintDoc({ type: 'dischargeSummary', patientId: p.id });
                    }}
                    className="p-1.5 bg-white/80 rounded border border-emerald-200 text-[11px] flex items-center justify-between cursor-pointer hover:bg-white"
                  >
                    <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                    <span className="text-[10px] text-emerald-700 underline font-medium">Summary</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Path B: Medical Shop (Pharmacy) */}
            <div className="border border-purple-300 bg-purple-50/40 rounded-md p-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-purple-900">
                    <Pill className="w-4 h-4 text-purple-600" />
                    <span>Medical Shop (Pharmacy)</span>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.2 bg-purple-100 text-purple-800 rounded font-bold">
                    {pharmacyPatients.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Prescribes medicines for patient pickup. Packaging, stock verification & dispensing.
                </p>
              </div>

              <div className="mt-3 pt-2 border-t border-purple-200/60">
                <button
                  onClick={() => {
                    if (isAdminPortalRole(currentUser?.role)) startRolePreview('Pharmacy');
                    else navigate('/pharmacy/dashboard');
                  }}
                  className="w-full text-center py-1 text-[11px] font-semibold text-purple-800 bg-purple-100 hover:bg-purple-200 rounded transition-colors"
                >
                  View Pharmacy Orders ({pharmacyPatients.length}) →
                </button>
              </div>
            </div>

            {/* Path C: Test (Laboratory / Diagnostics) */}
            <div className="border border-teal-300 bg-teal-50/40 rounded-md p-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-teal-900">
                    <FlaskConical className="w-4 h-4 text-teal-600" />
                    <span>Test (Laboratory)</span>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.2 bg-teal-100 text-teal-800 rounded font-bold">
                    {labPatients.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Orders diagnostic blood, urine, or imaging investigations. Sample collection & result reporting.
                </p>
              </div>

              <div className="mt-3 pt-2 border-t border-teal-200/60">
                <button
                  onClick={() => {
                    if (isAdminPortalRole(currentUser?.role)) startRolePreview('Laboratory');
                    else navigate('/laboratory/dashboard');
                  }}
                  className="w-full text-center py-1 text-[11px] font-semibold text-teal-800 bg-teal-100 hover:bg-teal-200 rounded transition-colors"
                >
                  View Lab Worklist ({labPatients.length}) →
                </button>
              </div>
            </div>

            {/* Path D: Next Checkup (Follow-up) */}
            <div className="border border-blue-300 bg-blue-50/40 rounded-md p-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-blue-900">
                    <Calendar className="w-4 h-4 text-blue-600" />
                    <span>Next Checkup (Follow-up)</span>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.2 bg-blue-100 text-blue-800 rounded font-bold">
                    {followUpPatients.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Schedules subsequent consultation visit with instructions and reminder notes.
                </p>
              </div>

              <div className="mt-3 pt-2 border-t border-blue-200/60 space-y-1">
                {followUpPatients.slice(0, 2).map((p, idx) => (
                  <div
                    key={`${p.id || 'p'}-${idx}`}
                    onClick={() => handleOpenPatientInModule(p, '/doctor/dashboard', 'Doctor')}
                    className="p-1.5 bg-white/80 rounded border border-blue-200 text-[11px] flex items-center justify-between cursor-pointer hover:bg-white"
                  >
                    <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                    <span className="text-[10px] font-mono text-blue-700">
                      {p.consultation?.followUp?.date || 'Scheduled'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 4: Universal Loop Convergence -> Front Desk Exit & Consolidated Billing */}
          <div className="flex justify-center text-slate-400 pt-1">
            <ArrowDown className="w-5 h-5" />
          </div>

          <div className="border-2 border-blue-300 rounded-md p-4 bg-blue-50/40">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded bg-blue-600 text-white font-bold flex items-center justify-center text-xs">
                  FD
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>4. Front Desk Exit Queue, Billing &amp; Records Handover</span>
                    <span className="text-xs px-2 py-0.2 bg-blue-100 text-blue-800 rounded font-semibold">
                      {readyCheckoutPatients.length} Ready for Check-Out
                    </span>
                    <span className="text-xs px-2 py-0.2 bg-emerald-100 text-emerald-800 rounded font-semibold">
                      {dischargePatients.length} Checked Out / Discharged
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Every clinical path (Consultation, Lab, Pharmacy, Specialist Referral, Follow-Up) converges here to settle consolidated bills, print reports, and complete Check-Out.
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  if (isAdminPortalRole(currentUser?.role)) startRolePreview('Front Desk');
                  else navigate('/front-desk/queue');
                }}
                className="text-xs font-semibold text-blue-700 hover:text-blue-900 flex items-center gap-1"
              >
                <span>Open Front Desk Exit Queue</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {readyCheckoutPatients.length > 0 && (
              <div className="mt-3 pt-3 border-t border-blue-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {readyCheckoutPatients.map((p, idx) => (
                  <div
                    key={`${p.id || 'rco'}-${idx}`}
                    onClick={() => handleOpenPatientInModule(p, '/front-desk/queue', 'Front Desk')}
                    className="p-2 bg-white border border-blue-200 rounded hover:border-blue-500 cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span className="px-1.5 py-0.2 bg-blue-50 font-mono text-[10px] rounded font-bold text-blue-800">
                          {p.token}
                        </span>
                        <span>{p.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Dr. {p.doctor} · {p.department}
                      </div>
                    </div>
                    <span className="text-[10px] text-blue-700 font-bold">
                      Billing &amp; Exit →
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
