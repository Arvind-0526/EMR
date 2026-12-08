import React, { useState } from 'react';
import { useSuperAdmin } from '../../store/superAdminContext';
import { HospitalInstance, HospitalInstanceStatus } from '../../types/superAdmin';
import { ProvisionHospitalModal } from './ProvisionHospitalModal';
import { HospitalDetailsModal } from './HospitalDetailsModal';
import { ResetPasswordModal } from './ResetPasswordModal';
import {
  Building2,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Key,
  ShieldAlert,
  Lock,
  Layers,
  ArrowUpRight,
  Server,
  Activity,
  FileText,
  Clock,
  MoreVertical,
  Trash2,
  ExternalLink,
  ShieldCheck,
  BadgeCheck,
  ChevronRight,
  UserCheck,
  RotateCcw,
  X,
} from 'lucide-react';

export const SuperAdminDashboard: React.FC = () => {
  const {
    hospitals,
    auditLogs,
    suspendHospital,
    activateHospital,
    deleteHospital,
    factoryResetPlatform,
  } = useSuperAdmin();

  // Modals state
  const [isProvisionOpen, setIsProvisionOpen] = useState(false);
  const [selectedHospital, setSelectedHospital] = useState<HospitalInstance | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDeleteModalMode, setIsDeleteModalMode] = useState(false);
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [passwordTargetHospital, setPasswordTargetHospital] = useState<HospitalInstance | null>(null);
  const [isFactoryResetOpen, setIsFactoryResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  // Filter & Search state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | HospitalInstanceStatus>('ALL');

  // Metrics
  const totalHospitals = hospitals.length;
  const activeCount = hospitals.filter((h) => h.status === 'ACTIVE').length;
  const suspendedCount = hospitals.filter((h) => h.status === 'SUSPENDED').length;

  const filteredHospitals = hospitals.filter((h) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      h.hospitalName.toLowerCase().includes(term) ||
      h.hospitalCode.toLowerCase().includes(term) ||
      h.city.toLowerCase().includes(term) ||
      h.country.toLowerCase().includes(term) ||
      h.adminUsername.toLowerCase().includes(term) ||
      h.adminEmail.toLowerCase().includes(term);

    const matchesStatus = statusFilter === 'ALL' || h.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleOpenDetails = (h: HospitalInstance) => {
    setSelectedHospital(h);
    setIsDeleteModalMode(false);
    setIsDetailsOpen(true);
  };

  const handleOpenDelete = (h: HospitalInstance) => {
    setSelectedHospital(h);
    setIsDeleteModalMode(true);
    setIsDetailsOpen(true);
  };

  const handleOpenResetPassword = (h: HospitalInstance) => {
    setPasswordTargetHospital(h);
    setIsResetPasswordOpen(true);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Banner: Master Control & Scoped Access Notice */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950/40 to-slate-900 border border-purple-900/40 rounded-xl p-5 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-80 bg-radial-gradient from-purple-500/10 to-transparent pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase bg-purple-500/20 text-purple-300 border border-purple-500/30">
                Master Governance Layer
              </span>
              <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                Zero PHI Scope Enforced
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Hospital EMR Instance Registry & Global Governance
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Provision, monitor, and manage independent hospital tenants. Super Administrator permissions are strictly scoped to organizational governance, licensing, and credentials—patient charts and clinical data remain isolated within individual hospital instances.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setIsFactoryResetOpen(true);
              }}
              className="px-3.5 py-2.5 rounded-lg text-xs font-semibold text-rose-300 bg-rose-950/40 hover:bg-rose-950/70 border border-rose-800/60 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Factory Reset</span>
            </button>
            <button
              type="button"
              onClick={() => setIsProvisionOpen(true)}
              className="px-4 py-2.5 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 transition-all flex items-center gap-2 shadow-lg shadow-purple-950/50 hover:shadow-purple-900/60 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Provision New Hospital</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Instances */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-slate-400 block mb-1">
              Registered Hospital Instances
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">{totalHospitals}</span>
              <span className="text-[11px] text-slate-500">Tenants</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        {/* Active Instances */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-slate-400 block mb-1">
              Active EMR Instances
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-emerald-400">{activeCount}</span>
              <span className="text-[11px] text-emerald-500/80">Online & Serving</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Suspended Instances */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-slate-400 block mb-1">
              Suspended Instances
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-400">{suspendedCount}</span>
              <span className="text-[11px] text-amber-500/80">Login Blocked</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        {/* Scoped Privacy Compliance */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-slate-400 block mb-1">
              Clinical PHI Access
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-purple-400">0%</span>
              <span className="text-[11px] text-purple-300">Quarantined</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
            <Lock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Hospital Instances Directory Section */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        {/* Controls Bar: Search & Status Filters */}
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/60">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search hospitals by name, code, city, admin..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto overflow-x-auto w-full sm:w-auto">
            {(['ALL', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'] as const).map((st) => {
              const count = st === 'ALL' ? hospitals.length : hospitals.filter((h) => h.status === st).length;
              const isSelected = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span>{st}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${isSelected ? 'bg-purple-700 text-white' : 'bg-slate-700 text-slate-300'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hospital Instances Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Hospital Entity & Accreditations</th>
                <th className="py-3 px-4">Administrator Account</th>
                <th className="py-3 px-4">Location & Emergency</th>
                <th className="py-3 px-4">Billing & Timezone</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredHospitals.map((h, hIdx) => {
                const isActive = h.status === 'ACTIVE';
                const isSuspended = h.status === 'SUSPENDED';

                return (
                  <tr key={`${h.id || 'h'}-${hIdx}`} className="hover:bg-slate-800/40 transition-colors">
                    {/* Entity Details */}
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-bold text-white text-xs hover:text-purple-300 cursor-pointer" onClick={() => handleOpenDetails(h)}>
                        {h.hospitalName}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="font-mono text-[10px] text-purple-300 bg-purple-950/60 border border-purple-900/60 px-1.5 py-0.5 rounded font-semibold">
                          {h.hospitalCode}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          Reg: {h.registrationNumber}
                        </span>
                      </div>
                      {h.accreditations.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {h.accreditations.slice(0, 2).map((acc) => (
                            <span
                              key={acc}
                              className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1"
                            >
                              <BadgeCheck className="w-2.5 h-2.5 text-purple-400" />
                              <span>{acc}</span>
                            </span>
                          ))}
                          {h.accreditations.length > 2 && (
                            <span className="text-[10px] text-slate-500">
                              +{h.accreditations.length - 2} more
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Administrator Account */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-200">{h.adminName}</div>
                      <div className="font-mono text-[11px] text-purple-300 mt-0.5">
                        Username: <strong>{h.adminUsername}</strong>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                        {h.adminEmail}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Phone: {h.adminPhone || '—'}
                      </div>
                    </td>

                    {/* Location */}
                    <td className="py-3 px-4">
                      <div className="text-slate-200 font-medium">
                        {h.city}, {h.country}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[200px] mt-0.5" title={h.address}>
                        {h.address}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Tel: {h.contactPhone}
                      </div>
                    </td>

                    {/* Operational Defaults */}
                    <td className="py-3 px-4">
                      <div className="text-slate-300 font-medium">
                        Currency: <strong className="text-white">{h.currencyCode} ({h.currencySymbol})</strong>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Prefix: <code className="text-purple-300 font-mono">{h.invoicePrefix}</code>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Grace: {h.consultationGracePeriodDays} Days
                      </div>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider font-mono border ${
                          isActive
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : isSuspended
                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                            : 'bg-red-500/10 text-red-400 border-red-500/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isActive ? 'bg-emerald-400 animate-pulse' : isSuspended ? 'bg-amber-400' : 'bg-red-400'
                          }`}
                        />
                        <span>{h.status}</span>
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenDetails(h)}
                          title="View Full Dossier"
                          className="px-2.5 py-1.5 rounded text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 transition-colors flex items-center gap-1"
                        >
                          <span>Dossier</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>

                        {isActive ? (
                          <button
                            type="button"
                            onClick={() => suspendHospital(h.id, 'Global Super Admin administrative suspension')}
                            title="Suspend Hospital Instance (Blocks staff logins)"
                            className="px-2 py-1.5 rounded text-xs font-medium text-amber-400 hover:bg-amber-950/40 border border-amber-900/60 transition-colors"
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => activateHospital(h.id)}
                            title="Activate Hospital Instance"
                            className="px-2 py-1.5 rounded text-xs font-medium text-emerald-400 hover:bg-emerald-950/40 border border-emerald-900/60 transition-colors"
                          >
                            Activate
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleOpenResetPassword(h)}
                          title="Reset Admin Password"
                          className="p-1.5 rounded text-purple-400 hover:bg-purple-950/40 border border-purple-900/60 transition-colors"
                        >
                          <Key className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenDelete(h)}
                          title="Delete Hospital Business"
                          className="p-1.5 rounded text-rose-400 hover:text-white hover:bg-rose-950/60 border border-rose-900/60 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredHospitals.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Building2 className="w-9 h-9 mx-auto mb-2.5 opacity-40 text-slate-500" />
                    <p className="text-sm font-semibold text-slate-300">
                      {hospitals.length === 0 ? 'No Hospital Businesses Provisioned Yet' : 'No hospital instances match your filter'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      {hospitals.length === 0
                        ? 'Your platform is in a clean brand-new state. Provision your first hospital business to generate administrator credentials.'
                        : 'Try clearing the search query or switching the status filter above.'}
                    </p>
                    {hospitals.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setIsProvisionOpen(true)}
                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Provision First Hospital</span>
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Global Super Admin Audit Trail */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-tight">
                Global Super Administration Audit Logs
              </h2>
              <p className="text-[11px] text-slate-400">
                Immutable event stream of hospital provisioning, suspensions, activations, and security actions
              </p>
            </div>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            {auditLogs.length} Recorded Events
          </span>
        </div>

        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {auditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-lg">
              No platform governance events recorded yet. Provisioning, suspension, or password actions will appear here.
            </div>
          ) : (
            auditLogs.map((log, lIdx) => (
              <div
                key={`${log.id || 'log'}-${lIdx}`}
                className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-purple-950/80 text-purple-300 border border-purple-900/80">
                      {log.action}
                    </span>
                    <span className="font-semibold text-slate-200">
                      {log.hospitalName}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      ({log.hospitalId})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-normal">
                    {log.details}
                  </p>
                </div>

                <div className="shrink-0 text-right sm:text-right">
                  <div className="font-mono text-[10px] text-slate-500">
                    {log.timestamp}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Actor: <strong className="text-purple-300">{log.actor}</strong>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Global Interactive Modals */}
      <ProvisionHospitalModal
        isOpen={isProvisionOpen}
        onClose={() => setIsProvisionOpen(false)}
        onSuccess={(id) => {
          const created = hospitals.find((h) => h.id === id);
          if (created) setSelectedHospital(created);
        }}
      />

      <HospitalDetailsModal
        hospital={selectedHospital}
        isOpen={isDetailsOpen}
        initialDeleteMode={isDeleteModalMode}
        onClose={() => {
          setIsDetailsOpen(false);
          setIsDeleteModalMode(false);
          setSelectedHospital(null);
        }}
        onResetPassword={(h) => {
          setIsDetailsOpen(false);
          setIsDeleteModalMode(false);
          handleOpenResetPassword(h);
        }}
      />

      <ResetPasswordModal
        hospital={passwordTargetHospital}
        isOpen={isResetPasswordOpen}
        onClose={() => {
          setIsResetPasswordOpen(false);
          setPasswordTargetHospital(null);
        }}
      />

      {/* Factory Reset Confirmation Modal */}
      {isFactoryResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-rose-400 font-bold text-sm">
                <AlertTriangle className="w-5 h-5" />
                <span>Factory Reset Platform</span>
              </div>
              <button
                type="button"
                onClick={() => setIsFactoryResetOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-300">
              <p className="leading-relaxed">
                This will permanently remove all hospital businesses, business administrators, doctors, staff, departments, services, patient charts, and audit logs from this browser, leaving only the <code className="font-mono text-purple-300">superadmin</code> account.
              </p>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                  Type <code className="font-mono text-rose-300">RESET</code> to confirm:
                </label>
                <input
                  type="text"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESET"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 focus:border-rose-500 rounded-lg text-xs text-white font-mono outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsFactoryResetOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetConfirmText !== 'RESET'}
                onClick={() => {
                  setIsFactoryResetOpen(false);
                  factoryResetPlatform();
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Wipe &amp; Reset Platform
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
