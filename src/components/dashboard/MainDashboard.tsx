import React from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { isAdminPortalRole } from '../../types/auth';
import {
  Users,
  Clock,
  Stethoscope,
  CheckCircle2,
  FlaskConical,
  Pill,
  Calendar,
  ArrowRight,
  UserPlus,
  PlayCircle,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  Activity,
} from 'lucide-react';

export const MainDashboard: React.FC = () => {
  const { currentUser, navigate, startRolePreview, switchRole } = useAuth();
  const {
    patients,
    setSelectedPatientId,
    startDemoJourney,
  } = useEMR();

  const goToRoleView = (
    role: 'Front Desk' | 'Nurse' | 'Doctor' | 'Laboratory',
    path: string
  ) => {
    if (isAdminPortalRole(currentUser?.role)) {
      startRolePreview(role);
    } else {
      switchRole(role);
      navigate(path);
    }
  };

  // Metrics
  const totalPatients = patients.length;
  const waitingPatients = patients.filter(
    (p) =>
      p.status === 'WAITING_FOR_NURSE' ||
      p.status === 'WAITING_FOR_DOCTOR' ||
      p.status === 'LAB_REPORT_READY' ||
      p.status === 'LAB_COMPLETED' ||
      p.status === 'REFERRED_WAITING'
  ).length;
  const inConsultation = patients.filter((p) => p.status === 'IN_CONSULTATION').length;
  const readyForCheckoutCount = patients.filter(
    (p) => p.status === 'READY_FOR_CHECKOUT' || p.visitStatus === 'READY_FOR_CHECKOUT'
  ).length;
  const completedToday = patients.filter(
    (p) =>
      p.status === 'DISCHARGED' ||
      p.status === 'CLINICAL_COMPLETE' ||
      p.status === 'CHECKED_OUT' ||
      p.status === 'COMPLETED'
  ).length;
  const labPending = patients.filter(
    (p) =>
      p.status === 'IN_LAB' ||
      p.status === 'LAB_ORDERED' ||
      p.status === 'LAB_PROCESSING'
  ).length;
  const pharmacyPending = patients.filter(
    (p) =>
      p.pharmacyStatus === 'PHARMACY_PENDING' ||
      p.pharmacyStatus === 'PHARMACY_READY' ||
      p.status === 'PHARMACY_PENDING' ||
      p.status === 'PHARMACY_READY'
  ).length;
  const followUps = patients.filter((p) => p.status === 'FOLLOW_UP_SCHEDULED').length;

  // Pipeline counts
  const stageRegistered = patients.filter((p) => p.status === 'REGISTERED' || p.status === 'WAITING_FOR_NURSE').length;
  const stageNurse = patients.filter(
    (p) =>
      p.status === 'TRIAGE_IN_PROGRESS' ||
      p.status === 'WAITING_FOR_DOCTOR' ||
      p.status === 'REFERRED_WAITING'
  ).length;
  const stageDoctor = patients.filter((p) => p.status === 'IN_CONSULTATION').length;
  const stageServices = labPending + pharmacyPending;
  const stageDischarged = completedToday;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Banner with Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Hospital Operations & Clinical Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Real-time outpatient throughput, clinical stages, and department fulfillment metrics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => goToRoleView('Front Desk', '/front-desk/dashboard')}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Register Patient</span>
          </button>

          <button
            onClick={startDemoJourney}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded transition-colors flex items-center gap-1.5"
          >
            <PlayCircle className="w-3.5 h-3.5 text-blue-600" />
            <span>Demo Patient Journey</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-md p-3">
          <div className="text-[11px] font-medium text-slate-500">Total Patients</div>
          <div className="text-2xl font-bold text-slate-900 font-mono mt-0.5">{totalPatients}</div>
          <div className="text-[10px] text-slate-400 mt-1">Today's Census</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3">
          <div className="text-[11px] font-medium text-slate-500">Waiting</div>
          <div className="text-2xl font-bold text-amber-600 font-mono mt-0.5">{waitingPatients}</div>
          <div className="text-[10px] text-slate-400 mt-1">Nurse & Doctor</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3">
          <div className="text-[11px] font-medium text-slate-500">In Consult</div>
          <div className="text-2xl font-bold text-indigo-600 font-mono mt-0.5">{inConsultation}</div>
          <div className="text-[10px] text-slate-400 mt-1">With Doctor</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3">
          <div className="text-[11px] font-medium text-slate-500">Checked Out</div>
          <div className="text-2xl font-bold text-emerald-600 font-mono mt-0.5">{completedToday}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            {readyForCheckoutCount > 0 ? `${readyForCheckoutCount} at FD Billing` : 'Discharged Home'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3">
          <div className="text-[11px] font-medium text-slate-500">Lab Orders</div>
          <div className="text-2xl font-bold text-teal-600 font-mono mt-0.5">{labPending}</div>
          <div className="text-[10px] text-slate-400 mt-1">Active Tests</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3">
          <div className="text-[11px] font-medium text-slate-500">Pharmacy</div>
          <div className="text-2xl font-bold text-purple-600 font-mono mt-0.5">{pharmacyPending}</div>
          <div className="text-[10px] text-slate-400 mt-1">Rx to Dispense</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3">
          <div className="text-[11px] font-medium text-slate-500">Follow-ups</div>
          <div className="text-2xl font-bold text-blue-600 font-mono mt-0.5">{followUps}</div>
          <div className="text-[10px] text-slate-400 mt-1">Scheduled</div>
        </div>
      </div>

      {/* TODAY'S PATIENT FLOW PIPELINE CARD */}
      <div className="bg-white border border-slate-200 rounded-md p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Today's Patient Flow Pipeline
          </span>
          <button
            onClick={() => navigate('/workflow')}
            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
          >
            <span>View Full Pipeline Map</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-center">
          <div
            onClick={() => goToRoleView('Front Desk', '/front-desk/dashboard')}
            className="p-3 bg-blue-50/60 border border-blue-200 rounded-md cursor-pointer hover:bg-blue-50 transition-colors"
          >
            <div className="text-[11px] text-blue-800 font-semibold uppercase">1. Registered</div>
            <div className="text-xl font-bold text-slate-900 font-mono my-1">{stageRegistered}</div>
            <div className="text-[10px] text-slate-500">Awaiting Nurse</div>
          </div>

          <div
            onClick={() => goToRoleView('Nurse', '/nurse/dashboard')}
            className="p-3 bg-amber-50/60 border border-amber-200 rounded-md cursor-pointer hover:bg-amber-50 transition-colors"
          >
            <div className="text-[11px] text-amber-800 font-semibold uppercase">2. Nurse Triage</div>
            <div className="text-xl font-bold text-slate-900 font-mono my-1">{stageNurse}</div>
            <div className="text-[10px] text-slate-500">Vitals Queue</div>
          </div>

          <div
            onClick={() => goToRoleView('Doctor', '/doctor/dashboard')}
            className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-md cursor-pointer hover:bg-indigo-50 transition-colors"
          >
            <div className="text-[11px] text-indigo-800 font-semibold uppercase">3. Doctor</div>
            <div className="text-xl font-bold text-slate-900 font-mono my-1">{stageDoctor}</div>
            <div className="text-[10px] text-slate-500">In Consultation</div>
          </div>

          <div
            onClick={() => goToRoleView('Laboratory', '/laboratory/dashboard')}
            className="p-3 bg-purple-50/60 border border-purple-200 rounded-md cursor-pointer hover:bg-purple-50 transition-colors"
          >
            <div className="text-[11px] text-purple-800 font-semibold uppercase">4. Lab / Pharmacy</div>
            <div className="text-xl font-bold text-slate-900 font-mono my-1">{stageServices}</div>
            <div className="text-[10px] text-slate-500">Fulfillment</div>
          </div>

          <div
            onClick={() => navigate('/workflow')}
            className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-md cursor-pointer hover:bg-emerald-50 transition-colors"
          >
            <div className="text-[11px] text-emerald-800 font-semibold uppercase">5. Discharged</div>
            <div className="text-xl font-bold text-slate-900 font-mono my-1">{stageDischarged}</div>
            <div className="text-[10px] text-slate-500">Care Concluded</div>
          </div>
        </div>
      </div>

      {/* Recent Patients Table */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Recent Patients in Workflow ({patients.length})
          </span>
          <span className="text-xs text-slate-400">Click any row to open record</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Token</th>
                <th className="py-2.5 px-3">Patient Name & ID</th>
                <th className="py-2.5 px-3">Age / Gender</th>
                <th className="py-2.5 px-3">Primary Problem</th>
                <th className="py-2.5 px-3">Doctor</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Registration Time</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {patients.slice(0, 10).map((pat, idx) => (
                <tr
                  key={`${pat.id || 'pat'}-${idx}`}
                  onClick={() => {
                    setSelectedPatientId(pat.id);
                    goToRoleView('Doctor', '/doctor/dashboard');
                  }}
                  className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                >
                  <td className="py-2 px-3 font-mono font-bold text-blue-700">
                    {pat.token}
                  </td>
                  <td className="py-2 px-3">
                    <div className="font-semibold text-slate-900">{pat.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{pat.id}</div>
                  </td>
                  <td className="py-2 px-3">
                    {pat.age}y / {pat.gender}
                  </td>
                  <td className="py-2 px-3">
                    <div className="truncate max-w-[200px] text-slate-700 font-medium">
                      {pat.symptoms.join(', ')}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-slate-800">{pat.doctor}</td>
                  <td className="py-2 px-3">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {pat.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">
                    {pat.registeredAt.split(' ')[1]} {pat.registeredAt.split(' ')[2]}
                  </td>
                  <td className="py-2 px-3 text-right">
                    <span className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center justify-end gap-1">
                      <span>Open EMR</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
