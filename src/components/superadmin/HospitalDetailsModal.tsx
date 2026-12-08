import React, { useState } from 'react';
import { useSuperAdmin } from '../../store/superAdminContext';
import { HospitalInstance } from '../../types/superAdmin';
import {
  X,
  Building,
  UserCheck,
  MapPin,
  Settings,
  ShieldAlert,
  Key,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  RotateCcw,
  ExternalLink,
  Lock,
  Globe2,
  Clock,
  Phone,
  Mail,
  BadgeCheck,
} from 'lucide-react';

interface HospitalDetailsModalProps {
  hospital: HospitalInstance | null;
  isOpen: boolean;
  onClose: () => void;
  onResetPassword: (hospital: HospitalInstance) => void;
  initialDeleteMode?: boolean;
}

export const HospitalDetailsModal: React.FC<HospitalDetailsModalProps> = ({
  hospital,
  isOpen,
  onClose,
  onResetPassword,
  initialDeleteMode = false,
}) => {
  const {
    suspendHospital,
    activateHospital,
    deactivateHospital,
    deleteHospital,
    updateHospitalDetails,
  } = useSuperAdmin();

  const [activeTab, setActiveTab] = useState<'overview' | 'legal' | 'location' | 'operations'>('overview');
  const [isDeleting, setIsDeleting] = useState(initialDeleteMode);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setIsDeleting(initialDeleteMode);
      setDeleteConfirmText('');
      setActionMessage(null);
    }
  }, [isOpen, initialDeleteMode]);

  if (!isOpen || !hospital) return null;

  const handleToggleStatus = async () => {
    setIsActionLoading(true);
    setActionMessage(null);
    try {
      if (hospital.status === 'ACTIVE') {
        const res = await suspendHospital(
          hospital.id,
          'Administrative suspension initiated by Global Super Admin.'
        );
        if (!res.success) {
          setActionMessage(res.error || 'Failed to suspend hospital instance.');
        } else {
          setActionMessage(
            `Hospital instance "${hospital.hospitalName}" is now SUSPENDED. All staff logins are blocked.`
          );
        }
      } else {
        const res = await activateHospital(hospital.id);
        if (!res.success) {
          setActionMessage(res.error || 'Failed to reactivate hospital instance.');
        } else {
          setActionMessage(`Hospital instance "${hospital.hospitalName}" has been ACTIVATED.`);
        }
      }
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (deleteConfirmText !== hospital.hospitalCode) {
      setActionMessage(`Please type "${hospital.hospitalCode}" exactly to confirm deletion.`);
      return;
    }

    setIsActionLoading(true);
    setActionMessage(null);
    try {
      const res = await deleteHospital(hospital.id);
      if (!res.success) {
        setActionMessage(res.error || 'Failed to delete hospital instance.');
      } else {
        onClose();
      }
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">
                  {hospital.hospitalName}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-mono border ${
                    hospital.status === 'ACTIVE'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : hospital.status === 'SUSPENDED'
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      : 'bg-red-500/10 text-red-400 border-red-500/30'
                  }`}
                >
                  {hospital.status}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono">
                Instance Code: {hospital.hospitalCode} · ID: {hospital.id}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 py-2 bg-slate-950 border-b border-slate-800 flex items-center gap-2 text-xs">
          {[
            { id: 'overview', label: 'Overview & Admin', icon: UserCheck },
            { id: 'legal', label: 'Legal Entity & Badges', icon: BadgeCheck },
            { id: 'location', label: 'Location & Emergency', icon: MapPin },
            { id: 'operations', label: 'Operational Defaults', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-1.5 px-3 rounded flex items-center gap-2 font-medium transition-colors ${
                  isCurrent
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Action message banner */}
        {actionMessage && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-blue-950/40 border border-blue-800/60 text-blue-200 text-xs flex items-center justify-between">
            <span>{actionMessage}</span>
            <button
              onClick={() => setActionMessage(null)}
              className="text-blue-400 hover:text-blue-200 text-xs font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Administrator Identity Box */}
              <div className="bg-slate-950 rounded-lg border border-slate-800 p-4">
                <div className="flex items-center justify-between mb-3 border-b border-slate-800/80 pb-2">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-purple-400" />
                    <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                      Designated Hospital Administrator
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onResetPassword(hospital)}
                    className="text-xs text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-1.5 px-2.5 py-1 rounded bg-purple-950/60 border border-purple-800/60 hover:border-purple-700 transition-colors"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>Reset Password</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 block mb-0.5">Admin Full Name:</span>
                    <span className="font-semibold text-slate-200">{hospital.adminName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">Username:</span>
                    <span className="font-mono text-purple-300 font-semibold bg-purple-950/40 px-2 py-0.5 rounded border border-purple-900/60">
                      {hospital.adminUsername}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">Official Email:</span>
                    <span className="text-slate-200 font-mono">{hospital.adminEmail}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">Contact Phone:</span>
                    <span className="text-slate-200">{hospital.adminPhone || 'Not specified'}</span>
                  </div>
                </div>
              </div>

              {/* Instance Metrics & Health */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-400 block mb-1">Status</span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        hospital.status === 'ACTIVE'
                          ? 'bg-emerald-400 animate-pulse'
                          : hospital.status === 'SUSPENDED'
                          ? 'bg-amber-400'
                          : 'bg-red-400'
                      }`}
                    />
                    <span className="font-bold text-xs text-white">{hospital.status}</span>
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-400 block mb-1">Departments</span>
                  <span className="font-bold text-base text-blue-400">
                    {hospital.activeDepartmentsCount}
                  </span>
                </div>

                <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-400 block mb-1">Staff Accounts</span>
                  <span className="font-bold text-base text-purple-400">
                    {hospital.activeStaffCount}
                  </span>
                </div>

                <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-400 block mb-1">Provisioned On</span>
                  <span className="font-mono text-xs text-slate-300">
                    {hospital.createdAt.slice(0, 10)}
                  </span>
                </div>
              </div>

              {/* Scoped Access Guarantee Notice */}
              <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 text-xs flex items-start gap-3">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-slate-300 leading-relaxed text-[11px]">
                  <strong>Scoped Access Assurance:</strong> The Super Admin account manages instance lifecycle and credentials only. Patient medical records, doctor clinical notes, prescriptions, and lab test results residing in this instance are isolated to local hospital roles (Doctor, Nurse, Pharmacist, Lab Tech).
                </div>
              </div>
            </div>
          )}

          {activeTab === 'legal' && (
            <div className="space-y-4">
              <div className="bg-slate-950 rounded-lg border border-slate-800 p-4 space-y-4 text-xs">
                <div>
                  <span className="text-slate-500 block mb-0.5">Hospital Registered Entity:</span>
                  <span className="text-sm font-bold text-white">{hospital.hospitalName}</span>
                </div>
                {hospital.hospitalTagline && (
                  <div>
                    <span className="text-slate-500 block mb-0.5">Tagline / Mission:</span>
                    <span className="text-slate-300 italic">{hospital.hospitalTagline}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                  <div>
                    <span className="text-slate-500 block mb-0.5">Registration / License ID:</span>
                    <span className="font-mono text-slate-200 font-semibold">{hospital.registrationNumber}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">Tax Number / GSTIN:</span>
                    <span className="font-mono text-slate-200 font-semibold">{hospital.taxNumber}</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950 rounded-lg border border-slate-800 p-4">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">
                  Accreditation & Quality Badges
                </span>
                <div className="flex flex-wrap gap-2">
                  {hospital.accreditations.map((acc) => (
                    <span
                      key={acc}
                      className="px-2.5 py-1 rounded text-xs bg-purple-950/60 border border-purple-800/80 text-purple-200 flex items-center gap-1.5"
                    >
                      <BadgeCheck className="w-3.5 h-3.5 text-purple-400" />
                      <span>{acc}</span>
                    </span>
                  ))}
                  {hospital.accreditations.length === 0 && (
                    <span className="text-xs text-slate-500">No accreditations registered.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'location' && (
            <div className="bg-slate-950 rounded-lg border border-slate-800 p-4 space-y-4 text-xs">
              <div>
                <span className="text-slate-500 block mb-0.5">Physical Campus Address:</span>
                <span className="text-slate-200 font-medium">{hospital.address}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <span className="text-slate-500 block mb-0.5">City:</span>
                  <span className="text-slate-200 font-semibold">{hospital.city}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">State:</span>
                  <span className="text-slate-200">{hospital.state || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Postal Code:</span>
                  <span className="font-mono text-slate-200">{hospital.postalCode || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Country:</span>
                  <span className="text-slate-200 font-semibold">{hospital.country}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <span className="text-slate-500 block mb-0.5">Reception Phone:</span>
                  <span className="text-slate-200 font-mono">{hospital.contactPhone}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Emergency Hotline:</span>
                  <span className="text-red-400 font-mono font-semibold">{hospital.emergencyPhone || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Public Email:</span>
                  <span className="text-slate-200 font-mono">{hospital.officialEmail || '—'}</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'operations' && (
            <div className="bg-slate-950 rounded-lg border border-slate-800 p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-slate-500 block mb-0.5">Default Currency:</span>
                  <span className="text-slate-200 font-semibold">
                    {hospital.currencyCode} ({hospital.currencySymbol})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Regional Timezone:</span>
                  <span className="text-slate-200">{hospital.timezone}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Invoice & Billing Prefix:</span>
                  <span className="font-mono text-purple-300 font-semibold bg-purple-950/40 px-2 py-0.5 rounded border border-purple-900/60">
                    {hospital.invoicePrefix}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Consultation Grace Period:</span>
                  <span className="text-slate-200 font-semibold">
                    {hospital.consultationGracePeriodDays} Days
                  </span>
                </div>
              </div>

              <div className="p-3 rounded bg-slate-900 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Synchronized with the hospital’s internal system settings on first login.
                </span>
              </div>
            </div>
          )}

          {/* Instance Governance Actions */}
          <div className="border-t border-slate-800 pt-5">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
              Management & Governance Controls
            </h4>

            <div className="flex flex-wrap items-center gap-3">
              {/* Suspend / Activate Button */}
              {hospital.status === 'ACTIVE' ? (
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleToggleStatus}
                  className="px-3.5 py-2 rounded text-xs font-semibold text-amber-300 bg-amber-950/50 hover:bg-amber-900/60 border border-amber-800/80 transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Suspend Hospital Instance</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleToggleStatus}
                  className="px-3.5 py-2 rounded text-xs font-semibold text-emerald-300 bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-800/80 transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Reactivate Hospital Instance</span>
                </button>
              )}

              {/* Reset Password Button */}
              <button
                type="button"
                disabled={isActionLoading}
                onClick={() => onResetPassword(hospital)}
                className="px-3.5 py-2 rounded text-xs font-semibold text-purple-300 bg-purple-950/50 hover:bg-purple-900/60 border border-purple-800/80 transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Reset Admin Password</span>
              </button>

              {/* Delete Instance Trigger */}
              {!isDeleting ? (
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={() => setIsDeleting(true)}
                  className="px-3.5 py-2 rounded text-xs font-semibold text-red-400 hover:text-red-300 bg-red-950/30 hover:bg-red-950/60 border border-red-900/60 transition-colors flex items-center gap-1.5 ml-auto disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Instance</span>
                </button>
              ) : (
                <div className="w-full bg-red-950/40 border border-red-800/80 rounded-lg p-3 space-y-2 mt-2">
                  <div className="flex items-center gap-2 text-red-300 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4 text-red-400" />
                    <span>Confirm Irreversible Instance Deletion</span>
                  </div>
                  <p className="text-[11px] text-red-200">
                    To delete <strong>{hospital.hospitalName}</strong>, enter its instance code{' '}
                    <code className="bg-red-950 px-1 py-0.5 rounded text-white font-mono">
                      {hospital.hospitalCode}
                    </code>{' '}
                    below:
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={hospital.hospitalCode}
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      className="px-3 py-1.5 bg-slate-950 border border-red-800 rounded text-xs text-white placeholder-slate-600 focus:outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={isActionLoading || deleteConfirmText !== hospital.hospitalCode}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded text-xs font-bold transition-colors"
                    >
                      {isActionLoading ? 'Deleting...' : 'Permanently Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDeleting(false);
                        setDeleteConfirmText('');
                      }}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-900/90 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-mono">
            Last Updated: {hospital.updatedAt}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors"
          >
            Close Dossier
          </button>
        </div>
      </div>
    </div>
  );
};
