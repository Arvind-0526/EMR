import React, { useState } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import {
  AppUser,
  ADMIN_STAFF_ROLES,
  MAX_BUSINESS_MANAGERS,
  getRoleDisplayLabel,
} from '../../types/auth';
import { SearchableSelect } from '../common/SearchableSelect';
import { PasswordStrengthMeter, evaluatePasswordStrength } from './PasswordStrengthMeter';
import {
  ShieldCheck,
  ShieldAlert,
  UserPlus,
  Search,
  Key,
  Ban,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  X,
  Lock,
  ArrowRight,
  Users,
  Crown,
  UserCog,
} from 'lucide-react';

export const AdminManagementView: React.FC = () => {
  const {
    users,
    currentUser,
    addUser,
    deactivateUser,
    activateUser,
    resetUserPassword,
  } = useAuth();
  const { addAuditLog, addNotification } = useEMR();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Add Business Manager Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91 98401 ');
  const [department, setDepartment] = useState('Executive Operations');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Deactivate Confirmation Modal State
  const [deactivatingAdmin, setDeactivatingAdmin] = useState<AppUser | null>(null);

  // Reset Password Modal State
  const [resettingAdmin, setResettingAdmin] = useState<AppUser | null>(null);
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const tenantHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const isBusinessAdmin = currentUser?.role === 'Admin';

  // Strictly scope Admin Staff ONLY (Business Admin + Business Manager) for the active hospital business
  const adminStaffUsers = users
    .filter((u) => {
      if (!ADMIN_STAFF_ROLES.includes(u.role)) return false;
      if (u.hospitalId) return u.hospitalId === tenantHospitalId;
      return tenantHospitalId === 'HOSP-001';
    })
    .sort((a, b) => {
      if (a.role === 'Admin' && b.role !== 'Admin') return -1;
      if (a.role !== 'Admin' && b.role === 'Admin') return 1;
      return a.name.localeCompare(b.name);
    });

  const businessAdminCount = adminStaffUsers.filter((u) => u.role === 'Admin').length;
  const businessManagers = adminStaffUsers.filter((u) => u.role === 'Business Manager');
  const managerCount = businessManagers.length;
  const remainingManagerSlots = Math.max(0, MAX_BUSINESS_MANAGERS - managerCount);
  const canAddBusinessManager = isBusinessAdmin && remainingManagerSlots > 0;

  const filteredAdmins = adminStaffUsers.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employeeId.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        getRoleDisplayLabel(u.role).toLowerCase().includes(q)
      );
    }
    return true;
  });

  const resetAddForm = () => {
    setFullName('');
    setUsername('');
    setEmail('');
    setPhone('+91 98401 ');
    setDepartment('Executive Operations');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormError(null);
    setFormSuccess(null);
  };

  const handleOpenAddModal = () => {
    resetAddForm();
    setIsAddModalOpen(true);
  };

  const handleCreateBusinessManager = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!isBusinessAdmin) {
      setFormError('Only the Business Admin can create Business Manager accounts.');
      return;
    }
    if (managerCount >= MAX_BUSINESS_MANAGERS) {
      setFormError(`Maximum limit reached: Each hospital business can have up to ${MAX_BUSINESS_MANAGERS} Business Managers.`);
      return;
    }
    if (!fullName.trim() || !username.trim()) {
      setFormError('Full Name and Username are required.');
      return;
    }
    if (!password) {
      setFormError('Password is required.');
      return;
    }

    const strength = evaluatePasswordStrength(password);
    if (strength.score < 8) {
      setFormError(
        `Password strength must be at least 8 out of 10 points (currently ${strength.score}/10). Include uppercase, lowercase, numbers, and special characters.`
      );
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await addUser({
        name: fullName.trim(),
        username: username.trim(),
        email: email.trim() || `${username.trim().toLowerCase()}@hospital.demo`,
        phone: phone.trim(),
        password,
        role: 'Business Manager',
        department: department.trim() || 'Executive Operations',
      });

      if (!res.success || !res.user) {
        setFormError(res.error || 'Failed to create Business Manager account.');
        setIsSubmitting(false);
        return;
      }

      addAuditLog(
        'Business Manager Created',
        `${getRoleDisplayLabel(currentUser?.role)} created Business Manager account: ${res.user.name} (${res.user.username}) · Slot ${managerCount + 1}/${MAX_BUSINESS_MANAGERS}.`
      );
      addNotification(
        'Business Manager Provisioned',
        `${res.user.name} (${res.user.username}) has been assigned full Business Manager privileges.`,
        'success'
      );

      setFormSuccess(
        `Business Manager "${res.user.name}" created successfully! They can sign in with username "${res.user.username}".`
      );

      setTimeout(() => {
        setIsAddModalOpen(false);
        resetAddForm();
      }, 1500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivatingAdmin || !isBusinessAdmin || deactivatingAdmin.role === 'Admin') return;
    const targetKey = deactivatingAdmin.username || deactivatingAdmin.id;
    await deactivateUser(targetKey);
    addAuditLog(
      'Business Manager Deactivated',
      `${getRoleDisplayLabel(currentUser?.role)} deactivated Business Manager account: ${deactivatingAdmin.name} (${deactivatingAdmin.username}).`
    );
    setDeactivatingAdmin(null);
  };

  const handleActivateManager = async (manager: AppUser) => {
    if (!isBusinessAdmin || manager.role === 'Admin') return;
    const targetKey = manager.username || manager.id;
    await activateUser(targetKey);
    addAuditLog(
      'Business Manager Activated',
      `${getRoleDisplayLabel(currentUser?.role)} reactivated Business Manager account: ${manager.name} (${manager.username}).`
    );
  };

  const handleConfirmResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingAdmin || !isBusinessAdmin || resettingAdmin.role === 'Admin') return;
    setResetError(null);

    const strength = evaluatePasswordStrength(resetNewPass);
    if (strength.score < 8) {
      setResetError(`Password strength must be at least 8/10 points (currently ${strength.score}/10).`);
      return;
    }
    if (resetNewPass !== resetConfirmPass) {
      setResetError('Passwords do not match.');
      return;
    }

    resetUserPassword(resettingAdmin.id, resetNewPass.trim());
    addAuditLog(
      'Business Manager Password Reset',
      `${getRoleDisplayLabel(currentUser?.role)} reset password for Business Manager: ${resettingAdmin.name} (${resettingAdmin.username}).`
    );
    setResetSuccess(`Password for ${resettingAdmin.username} has been updated.`);
    setTimeout(() => {
      setResettingAdmin(null);
      setResetNewPass('');
      setResetConfirmPass('');
      setResetSuccess(null);
    }, 1400);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <UserCog className="w-5 h-5 text-blue-600" />
            <span>Admin Management Directory</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-rose-50 text-rose-700 border border-rose-200">
              {adminStaffUsers.length} Admin Staff
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage hospital executive governance accounts (Business Admin &amp; up to {MAX_BUSINESS_MANAGERS} Business Managers). Clinical &amp; operational staff are managed under Staff User Management.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <span
            className={`px-2.5 py-1.5 rounded text-[11px] font-mono font-bold border ${
              remainingManagerSlots > 0
                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            Business Managers: {managerCount} / {MAX_BUSINESS_MANAGERS}
          </span>

          {isBusinessAdmin ? (
            <button
              type="button"
              onClick={handleOpenAddModal}
              disabled={!canAddBusinessManager}
              className="px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed rounded transition-colors shadow-xs flex items-center gap-1.5"
              title={
                canAddBusinessManager
                  ? 'Create a new Business Manager account'
                  : `Maximum of ${MAX_BUSINESS_MANAGERS} Business Managers reached for this business`
              }
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>
                {canAddBusinessManager
                  ? '+ Add Business Manager'
                  : `Limit Reached (${managerCount}/${MAX_BUSINESS_MANAGERS})`}
              </span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>Business Admin Manages Manager Seats</span>
            </span>
          )}
        </div>
      </div>

      {/* 3-Tier Governance Hierarchy Strip */}
      <div className="bg-slate-900 text-white rounded-lg p-4 shadow-xs">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Hospital Governance Hierarchy</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
          <div className="bg-slate-800/80 border border-slate-700 rounded-md p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                TIER 1
              </span>
              <Crown className="w-4 h-4 text-purple-300" />
            </div>
            <div className="mt-2">
              <div className="text-xs font-bold text-white">1. Super Admin</div>
              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Global platform owner. Provisions hospital businesses, sets locked currency, and creates the Business Admin.
              </div>
            </div>
          </div>

          <div className="bg-slate-800/80 border border-rose-500/40 rounded-md p-3 flex flex-col justify-between relative">
            <div className="hidden md:flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 border border-slate-700 text-slate-300 absolute -left-4 top-1/2 -translate-y-1/2 z-10">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                TIER 2
              </span>
              <ShieldAlert className="w-4 h-4 text-rose-300" />
            </div>
            <div className="mt-2">
              <div className="text-xs font-bold text-white">2. Business Admin</div>
              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Hospital owner account. Creates &amp; manages all Hospital Staff and can appoint up to {MAX_BUSINESS_MANAGERS} Business Managers.
              </div>
            </div>
          </div>

          <div className="bg-slate-800/80 border border-indigo-500/40 rounded-md p-3 flex flex-col justify-between relative">
            <div className="hidden md:flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 border border-slate-700 text-slate-300 absolute -left-4 top-1/2 -translate-y-1/2 z-10">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                TIER 3 · MAX {MAX_BUSINESS_MANAGERS}
              </span>
              <UserCog className="w-4 h-4 text-indigo-300" />
            </div>
            <div className="mt-2">
              <div className="text-xs font-bold text-white">3. Business Manager</div>
              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Acts directly below Business Admin with full administrative authority across Staff, Doctors, Services, Pricing, Settings &amp; Audit Logs.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Total Admin Staff</span>
            <Users className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono mt-1">{adminStaffUsers.length}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Business Admin + Managers</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Business Admin</span>
            <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-700 font-mono mt-1">{businessAdminCount}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Super Admin Provisioned</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Business Managers</span>
            <UserCog className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-700 font-mono mt-1">
            {managerCount} <span className="text-sm font-normal text-slate-400">/ {MAX_BUSINESS_MANAGERS}</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Full Operational Admin Rights</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>Available Manager Slots</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-mono mt-1">{remainingManagerSlots}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {remainingManagerSlots > 0 ? 'Ready to assign' : 'Quota fully utilized'}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            placeholder="Search Admin Staff by name, username, email, ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded outline-none focus:bg-white focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Admin Role:</span>
            <SearchableSelect
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'ALL', label: `All Admin Staff (${adminStaffUsers.length})` },
                { value: 'Admin', label: 'Business Admin' },
                { value: 'Business Manager', label: 'Business Manager' },
              ]}
              placeholder="Filter role..."
              className="w-44 px-2.5 py-1.5 bg-white border border-slate-200 rounded outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Status:</span>
            <SearchableSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
                { value: 'SUSPENDED', label: 'Suspended' },
              ]}
              placeholder="Filter status..."
              className="w-36 px-2.5 py-1.5 bg-white border border-slate-200 rounded outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Admin Staff Directory Table */}
      <div className="bg-white border border-slate-200 rounded-md shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Admin Name &amp; ID</th>
                <th className="py-2.5 px-3">Username &amp; Email</th>
                <th className="py-2.5 px-3">Governance Tier / Role</th>
                <th className="py-2.5 px-3">Department &amp; Phone</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Last Login</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAdmins.length > 0 ? (
                filteredAdmins.map((adminUser) => {
                  const isActive = adminUser.status === 'ACTIVE';
                  const isRowBusinessAdmin = adminUser.role === 'Admin';
                  const isCurrentSelf = currentUser?.id === adminUser.id;
                  return (
                    <tr key={adminUser.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{adminUser.name}</span>
                          {isCurrentSelf && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">{adminUser.employeeId}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-slate-800 font-medium">{adminUser.username}</div>
                        <div className="text-[10px] text-slate-400">{adminUser.email}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        {isRowBusinessAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <ShieldAlert className="w-3 h-3" />
                            <span>Business Admin (Tier 2)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                            <UserCog className="w-3 h-3" />
                            <span>Business Manager (Tier 3)</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{adminUser.department || 'Executive Operations'}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{adminUser.phone || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {adminUser.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">
                        {adminUser.lastLogin || 'Never'}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {isRowBusinessAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded">
                            <Lock className="w-3 h-3" />
                            <span>Primary Owner</span>
                          </span>
                        ) : isBusinessAdmin ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setResettingAdmin(adminUser);
                                setResetNewPass('');
                                setResetConfirmPass('');
                                setResetError(null);
                                setResetSuccess(null);
                              }}
                              className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded"
                              title="Reset Business Manager Password"
                            >
                              Reset Pass
                            </button>
                            {isActive ? (
                              <button
                                type="button"
                                onClick={() => setDeactivatingAdmin(adminUser)}
                                className="px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 border border-red-200 rounded"
                                title="Deactivate Business Manager"
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleActivateManager(adminUser)}
                                className="px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 border border-emerald-300 rounded"
                                title="Activate Business Manager"
                              >
                                Activate
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">View Only</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 text-xs">
                    No admin staff accounts match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Business Manager Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCog className="w-4 h-4 text-indigo-400" />
                <span className="font-bold text-sm">
                  Create Business Manager Account ({managerCount + 1}/{MAX_BUSINESS_MANAGERS})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              <div className="mb-4 p-3 bg-indigo-50 border border-indigo-200 rounded text-[11px] text-indigo-900 leading-relaxed">
                <strong>Delegated Authority:</strong> Business Managers sit directly below the Business Admin and can perform all administrative actions across Hospital Staff, Doctors, Departments, Service Catalogue, Pricing, Roles, Settings, and Audit Logs.
              </div>

              {formError && (
                <div className="mb-4 p-2.5 bg-red-50 text-red-700 border border-red-200 rounded text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div className="mb-4 p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{formSuccess}</span>
                </div>
              )}

              <form onSubmit={handleCreateBusinessManager} className="space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Priya Menon"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Username <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. priya.manager"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Official Email</label>
                    <input
                      type="email"
                      placeholder="e.g. manager@hospital.org"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Phone Number</label>
                    <input
                      type="tel"
                      placeholder="+91 98401 00000"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Department / Division</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Executive Operations"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full pl-3 pr-9 py-2 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Confirm Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          placeholder="••••••••"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full pl-3 pr-9 py-2 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <PasswordStrengthMeter password={password} confirmPassword={confirmPassword} />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded border border-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded shadow-xs flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Creating...' : 'Create Business Manager'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Deactivate Business Manager Modal */}
      {deactivatingAdmin && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-sm w-full p-5 border border-slate-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto">
              <Ban className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Deactivate {deactivatingAdmin.name}?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                This Business Manager will be blocked from signing in while preserving all Administrative System Audit Log history.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeactivatingAdmin(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-300 rounded"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeactivate}
                className="px-4 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded shadow-xs"
              >
                Confirm Deactivate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Business Manager Password Modal */}
      {resettingAdmin && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-5 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Key className="w-4 h-4 text-blue-600" />
                <span>Reset Business Manager Password</span>
              </h3>
              <button
                type="button"
                onClick={() => setResettingAdmin(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetSuccess ? (
              <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{resetSuccess}</span>
              </div>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="space-y-3 text-xs">
                <div>
                  <span className="text-slate-500">Target Manager: </span>
                  <strong className="text-slate-900">{resettingAdmin.name}</strong> ({resettingAdmin.username})
                </div>

                {resetError && (
                  <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{resetError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">New Password *</label>
                    <div className="relative">
                      <input
                        type={showResetPass ? 'text' : 'password'}
                        required
                        value={resetNewPass}
                        onChange={(e) => setResetNewPass(e.target.value)}
                        className="w-full pl-3 pr-8 py-1.5 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPass((v) => !v)}
                        className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600"
                      >
                        {showResetPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Confirm Password *</label>
                    <input
                      type={showResetPass ? 'text' : 'password'}
                      required
                      value={resetConfirmPass}
                      onChange={(e) => setResetConfirmPass(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <PasswordStrengthMeter password={resetNewPass} confirmPassword={resetConfirmPass} />

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setResettingAdmin(null)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 border border-slate-300 rounded font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-white bg-blue-600 hover:bg-blue-700 rounded font-bold shadow-xs"
                  >
                    Save New Password
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
