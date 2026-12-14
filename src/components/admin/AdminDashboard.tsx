import React, { useState } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { useAdmin } from '../../store/adminContext';
import { getHospitalDateTimeParts } from '../../utils/timezone';
import { UserRole, HOSPITAL_STAFF_ROLES, ADMIN_STAFF_ROLES, getRoleDisplayLabel } from '../../types/auth';
import { AddUserModal } from './AddUserModal';
import { HostingerHostingGuideModal } from './HostingerHostingGuideModal';
import {
  ShieldAlert,
  Users,
  Stethoscope,
  UserCog,
  Activity,
  Pill,
  FlaskConical,
  UserPlus,
  ScrollText,
  Building,
  BarChart3,
  Shuffle,
  ChevronRight,
  TrendingUp,
  Database,
  Lock,
  Tag,
  Settings,
  History,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { users, currentUser, navigate, startRolePreview } = useAuth();
  const { patients, auditLogs, backendStatus, pharmacyInventory, hospitalTimezone } = useEMR();
  const { departments, services, labTests, priceVersions, staffProfiles, loginEvents, isSyncing, syncWithBackend } = useAdmin();

  const todayYmd = getHospitalDateTimeParts(Date.now(), hospitalTimezone).dateStr;
  const activeStockBatches = pharmacyInventory.filter(
    (item) => item.expiryDate >= todayYmd && item.availableStock > 0
  );
  const totalSellableUnits = activeStockBatches.reduce((sum, item) => sum + item.availableStock, 0);
  const lowOrOutStockCount = pharmacyInventory.filter(
    (item) => item.expiryDate >= todayYmd && item.availableStock <= 10
  ).length;

  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [defaultAddRole, setDefaultAddRole] = useState<UserRole>('Front Desk');
  const [isHostingModalOpen, setIsHostingModalOpen] = useState(false);

  const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const tenantUsers = users.filter((u) => {
    if (u.role === 'Super Admin' || (u.username && u.username.toLowerCase() === 'superadmin')) return false;
    if (u.hospitalId) return u.hospitalId === currentHospitalId;
    return currentHospitalId === 'HOSP-001';
  });

  // Counts strictly scoped to this business (Hospital Staff vs Admin Staff)
  const hospitalStaffCount = tenantUsers.filter((u) => HOSPITAL_STAFF_ROLES.includes(u.role)).length;
  const adminStaffCount = tenantUsers.filter((u) => ADMIN_STAFF_ROLES.includes(u.role)).length;
  const activeDoctors = tenantUsers.filter((u) => u.role === 'Doctor' && u.status === 'ACTIVE').length;
  const activeNurses = tenantUsers.filter((u) => u.role === 'Nurse' && u.status === 'ACTIVE').length;
  const activeFD = tenantUsers.filter((u) => u.role === 'Front Desk' && u.status === 'ACTIVE').length;
  const activeServicesCount = services.filter((s) => s.isActive).length;
  const activeDeptCount = departments.filter((d) => d.isActive).length;

  const handleOpenAddRole = (role: UserRole) => {
    setDefaultAddRole(role);
    setIsAddUserOpen(true);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Administration Console</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-blue-900 text-white">
              {getRoleDisplayLabel(currentUser?.role)}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Hospital EMR Administration & Unified Clinical Operations
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => navigate('/admin/doctors')}
            className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Add Doctor</span>
          </button>

          <button
            onClick={() => navigate('/admin/pricing')}
            className="px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded transition-colors shadow-2xs flex items-center gap-1.5"
          >
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            <span>Pricing Engine</span>
          </button>

          <button
            onClick={() => setIsHostingModalOpen(true)}
            className={`px-3 py-1.5 text-xs font-bold rounded transition-colors shadow-xs flex items-center gap-1.5 ${
              backendStatus === 'connected'
                ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300'
                : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300'
            }`}
            title="Hostinger PHP + MySQL Setup & Diagnostics"
          >
            <Database className="w-3.5 h-3.5 text-emerald-600" />
            <span>{backendStatus === 'connected' ? 'MySQL Live' : 'Database Status'}</span>
            <span
              className={`w-2 h-2 rounded-full ${
                backendStatus === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Fresh Hospital Getting Started Checklist */}
      {activeDoctors === 0 && activeNurses === 0 && activeFD === 0 && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-5 text-xs shadow-xs">
          <div className="font-bold text-blue-950 text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>Fresh Hospital Installation — Phase 1 Administrative Getting Started Checklist</span>
          </div>
          <p className="text-slate-600 mt-1 max-w-3xl leading-relaxed">
            The platform is running cleanly with 0 mock patient transactions. Complete these 3 administrative steps to activate outpatient clinic admissions:
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              onClick={() => navigate('/admin/doctors')}
              className="px-3.5 py-2 bg-indigo-600 text-white rounded font-bold hover:bg-indigo-700 transition-colors shadow-xs flex items-center gap-1.5"
            >
              <span>1. + Add First Doctor</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => handleOpenAddRole('Front Desk')}
              className="px-3.5 py-2 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 transition-colors shadow-xs flex items-center gap-1.5"
            >
              <span>2. + Add Front Desk Staff</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => handleOpenAddRole('Nurse')}
              className="px-3.5 py-2 bg-amber-600 text-white rounded font-bold hover:bg-amber-700 transition-colors shadow-xs flex items-center gap-1.5"
            >
              <span>3. + Add Nurse</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => navigate('/admin/pricing')}
              className="px-3.5 py-2 bg-emerald-600 text-white rounded font-bold hover:bg-emerald-700 transition-colors shadow-xs flex items-center gap-1.5"
            >
              <span>4. Review Tariff Prices ({priceVersions.length})</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards: Phase 1 Admin Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => navigate('/admin/users')}
          className="bg-white border border-slate-200 rounded-md p-3.5 hover:border-blue-400 cursor-pointer transition-all shadow-xs"
        >
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Hospital Staff</span>
            <Users className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono mt-1">{hospitalStaffCount}</div>
          <div className="text-[10px] text-blue-600 font-semibold mt-1">Manage Staff &rarr;</div>
        </div>

        <div
          onClick={() => navigate('/admin/doctors')}
          className="bg-white border border-slate-200 rounded-md p-3.5 hover:border-indigo-400 cursor-pointer transition-all shadow-xs"
        >
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Doctors</span>
            <Stethoscope className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-700 font-mono mt-1">{activeDoctors}</div>
          <div className="text-[10px] text-indigo-600 font-semibold mt-1">Doctors Directory &rarr;</div>
        </div>

        <div
          onClick={() => navigate('/admin/departments')}
          className="bg-white border border-slate-200 rounded-md p-3.5 hover:border-slate-400 cursor-pointer transition-all shadow-xs"
        >
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Departments</span>
            <Building className="w-3.5 h-3.5 text-slate-500" />
          </div>
          <div className="text-2xl font-bold text-slate-800 font-mono mt-1">{activeDeptCount}</div>
          <div className="text-[10px] text-slate-500 font-semibold mt-1">OPD Wings &rarr;</div>
        </div>

        <div
          onClick={() => navigate('/admin/services')}
          className="bg-white border border-slate-200 rounded-md p-3.5 hover:border-teal-400 cursor-pointer transition-all shadow-xs"
        >
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Catalogue</span>
            <Tag className="w-3.5 h-3.5 text-teal-500" />
          </div>
          <div className="text-2xl font-bold text-teal-700 font-mono mt-1">{activeServicesCount}</div>
          <div className="text-[10px] text-teal-600 font-semibold mt-1">Active Services &rarr;</div>
        </div>

        <div
          onClick={() => navigate('/admin/pricing')}
          className="bg-white border border-slate-200 rounded-md p-3.5 hover:border-emerald-400 cursor-pointer transition-all shadow-xs"
        >
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Price Versions</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-mono mt-1">{priceVersions.length}</div>
          <div className="text-[10px] text-emerald-600 font-semibold mt-1">Pricing Engine &rarr;</div>
        </div>

        <div
          onClick={() => navigate('/admin/login-events')}
          className="bg-white border border-slate-200 rounded-md p-3.5 hover:border-purple-400 cursor-pointer transition-all shadow-xs"
        >
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Security Events</span>
            <Lock className="w-3.5 h-3.5 text-purple-500" />
          </div>
          <div className="text-2xl font-bold text-purple-700 font-mono mt-1">{loginEvents.length}</div>
          <div className="text-[10px] text-purple-600 font-semibold mt-1">Login History &rarr;</div>
        </div>
      </div>

      {/* Admin Modules Navigation Shortcuts */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <div>
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Phase 1 Administrative Modules & Synchronized Master Data
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Access and manage all foundational data structures specified in the technical architecture.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-200">
            Phase 1 Ready
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <button
            onClick={() => navigate('/admin/users')}
            className="p-3 border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 rounded-lg text-left transition-all group"
          >
            <Users className="w-5 h-5 text-blue-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Staff User Management</div>
            <div className="text-[10px] text-slate-500 mt-0.5">{hospitalStaffCount} Hospital Staff</div>
          </button>

          <button
            onClick={() => navigate('/admin/staff')}
            className="p-3 border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 rounded-lg text-left transition-all group"
          >
            <UserCog className="w-5 h-5 text-indigo-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Admin Management</div>
            <div className="text-[10px] text-slate-500 mt-0.5">{adminStaffCount} Admin &amp; Managers</div>
          </button>

          <button
            onClick={() => navigate('/admin/roles')}
            className="p-3 border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 rounded-lg text-left transition-all group"
          >
            <ShieldAlert className="w-5 h-5 text-rose-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Roles & RBAC</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Permission Matrix</div>
          </button>

          <button
            onClick={() => navigate('/admin/departments')}
            className="p-3 border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 rounded-lg text-left transition-all group"
          >
            <Building className="w-5 h-5 text-amber-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Departments</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Wings & HODs</div>
          </button>

          <button
            onClick={() => navigate('/admin/services')}
            className="p-3 border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 rounded-lg text-left transition-all group"
          >
            <Tag className="w-5 h-5 text-teal-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Service Catalogue</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Consultations &amp; General</div>
          </button>

          <button
            onClick={() => navigate('/admin/lab-tests')}
            className="p-3 border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 rounded-lg text-left transition-all group"
          >
            <FlaskConical className="w-5 h-5 text-teal-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Lab Tests</div>
            <div className="text-[10px] text-teal-700 font-semibold mt-0.5">
              {labTests.filter((lt) => lt.isActive).length} Active Diagnostics
            </div>
          </button>

          <button
            onClick={() => navigate('/admin/pricing')}
            className="p-3 border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 rounded-lg text-left transition-all group"
          >
            <TrendingUp className="w-5 h-5 text-emerald-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Pricing Engine</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Versioned Tariffs</div>
          </button>

          <button
            onClick={() => navigate('/admin/pharmacy-stock')}
            className="p-3 border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 rounded-lg text-left transition-all group"
          >
            <Pill className="w-5 h-5 text-teal-600 mb-2 group-hover:scale-110 transition-transform" />
            <div className="font-bold text-xs text-slate-900">Pharmacy Stock Import</div>
            <div className="text-[10px] text-teal-700 font-semibold mt-0.5">
              {totalSellableUnits} Units · {activeStockBatches.length} Batches
            </div>
          </button>
        </div>
      </div>

      {/* Live Pharmacy Stock Levels Overview */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
          <div className="flex items-center gap-2">
            <Pill className="w-4 h-4 text-teal-600" />
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Pharmacy Stock Import — Current Stock Levels
            </h2>
            <span className="text-[10px] font-mono font-bold bg-teal-50 text-teal-800 px-2 py-0.5 rounded border border-teal-200">
              {totalSellableUnits} Sellable Units · {activeStockBatches.length} Active Batches
            </span>
            {lowOrOutStockCount > 0 && (
              <span className="text-[10px] font-mono font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded border border-amber-200">
                {lowOrOutStockCount} Low / Out
              </span>
            )}
          </div>
          <button
            onClick={() => navigate('/admin/pharmacy-stock')}
            className="text-xs text-teal-700 hover:text-teal-900 font-semibold"
          >
            Manage &amp; Add Batches &rarr;
          </button>
        </div>

        {pharmacyInventory.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            No pharmacy stock batches synced yet. Open Pharmacy Stock Import to upload CSV or add a batch.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold text-[10px] uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2.5">Medicine</th>
                  <th className="py-2 px-2.5">Code</th>
                  <th className="py-2 px-2.5">Batch</th>
                  <th className="py-2 px-2.5">Expiry</th>
                  <th className="py-2 px-2.5 text-right">Current Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pharmacyInventory.slice(0, 8).map((item) => {
                  const isExp = item.expiryDate < todayYmd;
                  const isOut = item.availableStock <= 0;
                  const isLow = !isOut && item.availableStock <= 10;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-2.5 font-semibold text-slate-900">{item.medicineName}</td>
                      <td className="py-2 px-2.5 font-mono text-[11px] text-slate-500">{item.medicineCode}</td>
                      <td className="py-2 px-2.5 font-mono text-[11px] text-slate-700">{item.batchNumber}</td>
                      <td className={`py-2 px-2.5 text-[11px] ${isExp ? 'text-rose-600 font-semibold' : 'text-slate-600'}`}>
                        {item.expiryDate}
                      </td>
                      <td className="py-2 px-2.5 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            isExp || isOut
                              ? 'bg-rose-100 text-rose-700'
                              : isLow
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {item.availableStock} {item.unitType}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Two Column Layout: Recent Account Activity (Login Events) & Recent Administrative Changes (Audit Logs) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Account Activity: Login Events */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-blue-600" />
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Recent Account Activity (Login History)
              </h2>
            </div>
            <button
              onClick={() => navigate('/admin/login-events')}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold"
            >
              View All ({loginEvents.length}) &rarr;
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold text-[10px] uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2.5">Time</th>
                  <th className="py-2 px-2.5">User</th>
                  <th className="py-2 px-2.5">Event</th>
                  <th className="py-2 px-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loginEvents.slice(0, 6).map((evt, idx) => (
                  <tr key={`${evt.id || 'evt'}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-2 px-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {evt.occurredAt.slice(11, 16) || evt.occurredAt}
                    </td>
                    <td className="py-2 px-2.5">
                      <div className="font-bold text-slate-800">{evt.userName || evt.identifierSubmitted}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{evt.identifierSubmitted}</div>
                    </td>
                    <td className="py-2 px-2.5">
                      <span className="text-[10px] font-mono text-slate-600">
                        {evt.eventType.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2 px-2.5">
                      {evt.eventType === 'LOGIN_SUCCESS' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Success</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 px-1.5 py-0.2 rounded">
                          <AlertTriangle className="w-3 h-3 text-red-600" />
                          <span>Failed</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Administrative Changes: Audit Logs */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-purple-600" />
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Recent Administrative & Pricing Changes
              </h2>
            </div>
            <button
              onClick={() => navigate('/admin/audit')}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold"
            >
              View Full Audit Trail &rarr;
            </button>
          </div>

          <div className="space-y-2">
            {auditLogs.slice(0, 6).map((log, idx) => (
              <div
                key={`${log.id || 'log'}-${idx}`}
                className="p-2.5 bg-slate-50 hover:bg-slate-100/80 rounded border border-slate-200/80 text-xs transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    <span>{log.action}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{log.time}</span>
                </div>
                <div className="text-[11px] text-slate-600 line-clamp-1">{log.details}</div>
                <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between">
                  <span>Actor: {log.user} ({log.role})</span>
                  {log.patientId && <span className="font-mono">{log.patientId}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Role Impersonation / Preview Quick Access for Admin */}
      <div className="bg-slate-900 text-white rounded-md p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Shuffle className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold tracking-wide">
                Role Testing & Impersonation Sandbox
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Administrators can simulate any clinical role to inspect department dashboards and permission restrictions.
            </p>
          </div>

          <span className="text-[11px] font-mono px-2 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700">
            Admin Privilege Enabled
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <button
            onClick={() => startRolePreview('Front Desk')}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded text-left text-xs transition-colors flex items-center justify-between border border-slate-700"
          >
            <div>
              <div className="font-bold text-white">Front Desk</div>
              <div className="text-[10px] text-slate-400">View Intake Portal</div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          <button
            onClick={() => startRolePreview('Nurse')}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded text-left text-xs transition-colors flex items-center justify-between border border-slate-700"
          >
            <div>
              <div className="font-bold text-white">Nurse</div>
              <div className="text-[10px] text-slate-400">View Triage Vitals</div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          <button
            onClick={() => startRolePreview('Doctor')}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded text-left text-xs transition-colors flex items-center justify-between border border-slate-700"
          >
            <div>
              <div className="font-bold text-white">Doctor</div>
              <div className="text-[10px] text-slate-400">View EMR Workspace</div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          <button
            onClick={() => startRolePreview('Pharmacy')}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded text-left text-xs transition-colors flex items-center justify-between border border-slate-700"
          >
            <div>
              <div className="font-bold text-white">Pharmacy</div>
              <div className="text-[10px] text-slate-400">View Dispensary</div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          <button
            onClick={() => startRolePreview('Laboratory')}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded text-left text-xs transition-colors flex items-center justify-between border border-slate-700"
          >
            <div>
              <div className="font-bold text-white">Laboratory</div>
              <div className="text-[10px] text-slate-400">View Pathology</div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          <button
            onClick={() => navigate('/admin/users')}
            className="p-2.5 bg-blue-700 hover:bg-blue-600 rounded text-left text-xs transition-colors flex items-center justify-between"
          >
            <div>
              <div className="font-bold text-white">All Users</div>
              <div className="text-[10px] text-blue-200">Manage Directory</div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-white" />
          </button>
        </div>
      </div>

      <AddUserModal
        isOpen={isAddUserOpen}
        onClose={() => setIsAddUserOpen(false)}
        defaultRole={defaultAddRole}
      />

      <HostingerHostingGuideModal
        isOpen={isHostingModalOpen}
        onClose={() => setIsHostingModalOpen(false)}
      />
    </div>
  );
};
