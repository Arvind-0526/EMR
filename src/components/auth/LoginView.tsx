import React, { useState } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { useSuperAdmin } from '../../store/superAdminContext';
import { UserRole, getRoleDisplayLabel } from '../../types/auth';
import * as api from '../../services/api';
import {
  Activity,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  ClipboardList,
  Stethoscope,
  Pill,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
  Building,
  ArrowRight,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  UserPlus,
  UserCog,
} from 'lucide-react';

export const LoginView: React.FC = () => {
  const { users, login, createInitialAdmin, activateUser } = useAuth();
  const { addAuditLog } = useEMR();
  const { hospitals } = useSuperAdmin();

  const activeHospitalIds = new Set(hospitals.map((h) => h.id));
  const activeHospitalUsernames = new Set(hospitals.map((h) => h.adminUsername.toLowerCase()));

  // Deleted tombstones from localStorage (used only in standalone local preview mode)
  let deletedHospIds = new Set<string>();
  let deletedUsernames = new Set<string>();
  if (!api.API_BASE_URL) {
    try {
      const rawH = localStorage.getItem('pulse_emr_deleted_hospitals_v5');
      if (rawH) {
        const arr = JSON.parse(rawH);
        if (Array.isArray(arr)) deletedHospIds = new Set(arr);
      }
      const rawU = localStorage.getItem('pulse_emr_deleted_usernames_v5');
      if (rawU) {
        const arr = JSON.parse(rawU);
        if (Array.isArray(arr)) deletedUsernames = new Set(arr.map((s: string) => s.toLowerCase()));
      }
    } catch (e) {}
  }

  // Active users: strictly exclude accounts belonging to deleted or unprovisioned hospital instances
  const activeUsers = users.filter((u) => {
    if (u.role === 'Super Admin') return true;
    if (hospitals.length === 0) return false;

    const uName = (u.username || '').toLowerCase();
    const uEmail = (u.email || '').toLowerCase();

    if (deletedUsernames.has(uName) || deletedUsernames.has(uEmail)) return false;
    if (u.hospitalId && deletedHospIds.has(u.hospitalId)) return false;

    if (u.role === 'Admin') {
      return activeHospitalUsernames.has(uName) || (!!u.hospitalId && activeHospitalIds.has(u.hospitalId));
    }

    return !!u.hospitalId && activeHospitalIds.has(u.hospitalId);
  });

  // If no users exist, start in Initial Setup mode
  const isFreshInstallation = activeUsers.length === 0;

  // Setup form state
  const [adminName, setAdminName] = useState('Hospital Administrator');
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminEmail, setAdminEmail] = useState('admin@hospital.org');
  const [adminPassword, setAdminPassword] = useState('admin123');

  // Login form state
  const [selectedRole, setSelectedRole] = useState<UserRole>(hospitals.length === 0 ? 'Super Admin' : 'Admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [showWorkflowTree, setShowWorkflowTree] = useState(true);

  const getRoleDefaultPassword = (role: UserRole, user?: any): string => {
    if (user) {
      if (user.password && user.password !== '••••••••') return user.password;
      if (user.role === 'Admin') {
        const matchedHosp = hospitals.find(
          (h) => h.adminUsername.toLowerCase() === user.username.toLowerCase() || (user.hospitalId && h.id === user.hospitalId)
        );
        if (matchedHosp?.adminPassword) return matchedHosp.adminPassword;
      }
    }
    switch (role) {
      case 'Super Admin': return 'superadmin123';
      case 'Admin': return 'admin123';
      case 'Business Manager': return 'manager123';
      case 'Front Desk': return 'front123';
      case 'Nurse': return 'nurse123';
      case 'Doctor': return 'doc123';
      case 'Pharmacy': return 'pharma123';
      case 'Laboratory': return 'lab123';
      default: return 'hospital123';
    }
  };

  // Set default credentials whenever users list changes or on mount
  React.useEffect(() => {
    if (activeUsers.length > 0 && !username) {
      const existingUser = activeUsers.find((u) => u.role === selectedRole && u.status === 'ACTIVE') || activeUsers[0];
      if (existingUser) {
        setUsername(existingUser.username);
        if (!api.API_BASE_URL) {
          setPassword(getRoleDefaultPassword(existingUser.role, existingUser));
        }
        setSelectedRole(existingUser.role);
      }
    }
  }, [activeUsers.length]);

  const roleMeta: Record<
    UserRole,
    { portal: string; features: string; icon: any; color: string }
  > = {
    'Super Admin': {
      portal: 'Super Admin Master Console',
      features: 'Global Multi-Hospital Provisioning · Tenant Suspension / Activation · Zero-PHI Scoped Governance',
      icon: ShieldCheck,
      color: 'text-purple-700 bg-purple-50 border-purple-200 hover:bg-purple-100',
    },
    'Front Desk': {
      portal: 'FD Dashboard',
      features: 'Patient Registration · Live Queue · Intake Slips',
      icon: ClipboardList,
      color: 'text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100',
    },
    'Nurse': {
      portal: 'Nurse Dashboard',
      features: 'Triage Queue · Vitals Recording · Route to Doctor',
      icon: Activity,
      color: 'text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100',
    },
    'Doctor': {
      portal: 'Doctor Dashboard & Patient EMR',
      features: 'Chief Complaint · ICD-10 Autocomplete · Rx & Labs · Discharge',
      icon: Stethoscope,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100',
    },
    'Pharmacy': {
      portal: 'Pharmacy Dashboard',
      features: 'Prescription Queue · Dispensing Workflow · Stock Autocomplete',
      icon: Pill,
      color: 'text-purple-700 bg-purple-50 border-purple-200 hover:bg-purple-100',
    },
    'Laboratory': {
      portal: 'Laboratory Dashboard',
      features: 'Diagnostic Worklist · Parameter Results Entry · Publish Reports',
      icon: FlaskConical,
      color: 'text-teal-700 bg-teal-50 border-teal-200 hover:bg-teal-100',
    },
    'Business Manager': {
      portal: 'Admin Dashboard (Business Manager)',
      features: 'Delegated Full Hospital Admin Access · Staff, Doctors, Services, Pricing, Reports & Audit Logs',
      icon: UserCog,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100',
    },
    'Admin': {
      portal: 'Admin Dashboard (Business Admin)',
      features: 'User Management (Hospital Staff & Up to 2 Business Managers) · Services · Settings · Audit Logs',
      icon: ShieldAlert,
      color: 'text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100',
    },
  };

  const allRoles: UserRole[] = [
    'Super Admin',
    'Admin',
    'Business Manager',
    'Doctor',
    'Front Desk',
    'Nurse',
    'Pharmacy',
    'Laboratory',
  ];

  const handleSelectRole = (r: UserRole) => {
    setSelectedRole(r);
    setErrorMsg(null);
    const existing = activeUsers.find((u) => u.role === r && u.status === 'ACTIVE');
    if (existing) {
      setUsername(existing.username);
      setPassword(api.API_BASE_URL ? '' : getRoleDefaultPassword(r, existing));
    } else {
      setUsername(
        r === 'Super Admin'
          ? 'superadmin'
          : r === 'Admin'
          ? 'admin'
          : r === 'Business Manager'
          ? 'manager'
          : r === 'Front Desk'
          ? 'frontdesk'
          : r.toLowerCase()
      );
      setPassword(api.API_BASE_URL ? '' : getRoleDefaultPassword(r));
    }
  };

  const handleQuickSignIn = async (role: UserRole, userLogin: string, pass: string) => {
    setSelectedRole(role);
    setUsername(userLogin);
    setErrorMsg(null);
    // In MySQL hosted mode, passwords are stored only as bcrypt hashes on the server — fill username and let user enter password
    if (api.API_BASE_URL && (!pass || pass === '••••••••')) {
      setPassword('');
      return;
    }
    setPassword(pass);
    setIsLoading(true);
    try {
      const res = await login(userLogin, pass, true);
      if (!res.success) {
        setErrorMsg(res.error || 'Authentication failed.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleInitialSetupSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);

    setTimeout(() => {
      const res = createInitialAdmin({
        name: adminName.trim() || 'Hospital Administrator',
        username: adminUsername.trim() || 'admin',
        email: adminEmail.trim() || 'admin@hospital.org',
        password: adminPassword || 'admin123',
      });
      setIsLoading(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to create Administrator.');
      } else {
        addAuditLog('System Initialized', `Administrator account created for ${adminName}.`);
      }
    }, 200);
  };

  const handleReactivateAndLogin = async () => {
    const term = username.trim().toLowerCase();
    const targetUser = users.find(
      (u) => u.username.toLowerCase() === term || u.email.toLowerCase() === term
    );
    if (targetUser) {
      await activateUser(targetUser.id);
    }
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await login(username.trim(), password, rememberMe);
      if (!res.success) {
        setErrorMsg(res.error || 'Login failed.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!username.trim()) {
      setErrorMsg('Please enter your username or email.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await login(username.trim(), password, rememberMe);
      if (!res.success) {
        setErrorMsg(res.error || 'Authentication failed. Please check credentials.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 font-sans selection:bg-blue-100 selection:text-blue-900">
      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-2xl text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-lg bg-blue-600 text-white shadow-xs mb-2">
          <Activity className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          NexeraWe EMR
        </h1>
        <p className="text-xs text-slate-600 mt-1">
          Hospital Administration Foundation & Clinical Healthcare Platform
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-2xl space-y-6">
        {/* CASE 1: Fresh Installation - Setup Administrator */}
        {isFreshInstallation ? (
          <div className="bg-white border border-slate-300 rounded-lg shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-2 mb-2 text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded text-xs font-semibold">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>FRESH WEBPAPP: 0 Users, 0 Doctors, 0 Nurses, 0 Patients</span>
            </div>

            <div className="border-b border-slate-200 pb-3 mb-5 mt-3">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                First-Time Hospital Setup: Create Administrator
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                No staff or medical records exist yet. Initialize your Super Administrator account to begin adding doctors, staff, and configuring hospital departments.
              </p>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Quick 1-Click Init Banner */}
            <div className="mb-5 p-3.5 bg-blue-50 border border-blue-200 rounded text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-blue-950">Quick Start (Recommended for Testing)</div>
                <div className="text-[11px] text-blue-700 mt-0.5">
                  Pre-configures master account <strong className="font-mono text-blue-900">admin</strong> / <strong className="font-mono text-blue-900">admin123</strong> and launches Admin Console.
                </div>
              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={() => handleInitialSetupSubmit()}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5 shrink-0"
              >
                <span>Quick Initialize Admin</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative my-4 text-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200"></div>
              </div>
              <span className="relative bg-white px-2 text-[11px] text-slate-400 uppercase tracking-wider">
                or customize administrator credentials
              </span>
            </div>

            <form onSubmit={handleInitialSetupSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Administrator Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Hospital Administrator, Dr. Chief Medical Officer"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded text-xs outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="admin"
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded text-xs outline-none focus:border-blue-600 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded text-xs outline-none focus:border-blue-600 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Official Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="admin@hospital.org"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded text-xs outline-none focus:border-blue-600"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors shadow-xs flex items-center justify-center gap-2"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Administrator & Launch Fresh EMR</span>
              </button>
            </form>
          </div>
        ) : (
          /* CASE 2: Users Exist - Regular Staff Login */
          <div className="bg-white border border-slate-300 rounded-lg shadow-sm p-6 sm:p-8">
            <div className="border-b border-slate-200 pb-3 mb-5">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Staff Authentication
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sign in to your designated clinical dashboard.
              </p>
            </div>

            {/* Master Portal Switcher Banner */}
            <div className="flex rounded-lg border border-slate-300 p-1 bg-slate-100 mb-5">
              <button
                type="button"
                onClick={() => handleSelectRole('Admin')}
                className={`flex-1 py-1.5 px-3 rounded text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  selectedRole !== 'Super Admin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building className="w-3.5 h-3.5 text-blue-600" />
                <span>Hospital EMR System</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectRole('Super Admin')}
                className={`flex-1 py-1.5 px-3 rounded text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  selectedRole === 'Super Admin'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-purple-700'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Super Admin Master Portal</span>
              </button>
            </div>

            {/* Role Switcher Tabs */}
            <div className="mb-5">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-2">
                Select Department / Role:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {allRoles.map((r) => {
                  const meta = roleMeta[r];
                  const Icon = meta.icon;
                  const isSelected = selectedRole === r;
                  const userCount = activeUsers.filter((u) => u.role === r && u.status === 'ACTIVE').length;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleSelectRole(r)}
                      className={`p-2 rounded text-left transition-all border text-xs flex flex-col justify-between ${
                        isSelected
                          ? r === 'Super Admin'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                            : 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                        {userCount > 0 && (
                          <span className={`text-[9px] px-1 py-0.2 rounded font-mono font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                            {userCount}
                          </span>
                        )}
                      </div>
                      <div className="font-bold truncate text-[11px]">{getRoleDisplayLabel(r)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scope Banner */}
            <div className="mb-5 p-3 rounded border border-slate-200 bg-slate-50 text-xs">
              <div className="font-bold text-slate-900 flex items-center gap-2">
                <span>Access:</span>
                <span className="px-2 py-0.5 rounded font-mono font-bold bg-blue-100 text-blue-800 text-[11px]">
                  {roleMeta[selectedRole]?.portal}
                </span>
                {activeUsers.filter((u) => u.role === selectedRole).length === 0 && (
                  <span className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-normal">
                    0 accounts created yet · Admin can add {selectedRole} staff
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                <strong>Scope:</strong> {roleMeta[selectedRole]?.features}
              </div>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded flex flex-col gap-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {errorMsg.toLowerCase().includes('inactive') && (
                  <button
                    type="button"
                    onClick={handleReactivateAndLogin}
                    className="self-start text-[11px] font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 px-3 py-1.5 rounded transition-colors shadow-2xs"
                  >
                    Click here to Reactivate Account & Log In Immediately
                  </button>
                )}
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Username or Official Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    autoComplete="username"
                    required
                    placeholder="e.g. admin, doctor, nurse..."
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded text-xs outline-none focus:border-blue-600 transition-colors"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-[11px] text-blue-600 hover:text-blue-800 font-medium hover:underline"
                  >
                    Accounts Directory
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 bg-white border border-slate-300 rounded text-xs outline-none focus:border-blue-600 transition-colors font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                  />
                  <span>Remember this workstation</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded transition-colors shadow-xs flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isLoading ? (
                  <span>Authenticating...</span>
                ) : (
                  <>
                    <span>Sign In to {getRoleDisplayLabel(selectedRole)} Portal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* Platform Credentials & Active Accounts Card */}
        <div className="bg-white border border-slate-300 rounded-lg shadow-sm p-4 sm:p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-blue-600" />
                <span>{hospitals.length === 0 ? 'Super Admin Master Account' : 'Active Portal Accounts'}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {hospitals.length === 0
                  ? 'Brand-new platform state. Sign in as Super Admin to provision your first hospital business.'
                  : 'Authorized Super Admin, hospital administrator, and staff accounts.'}
              </p>
            </div>
            <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded">
              {hospitals.length === 0 ? 'Clean Slate' : `${hospitals.length} Active Business${hospitals.length > 1 ? 'es' : ''}`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 rounded">
              <thead className="bg-slate-50 text-slate-700 font-semibold text-[11px] uppercase border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Username</th>
                  <th className="px-3 py-2">Official Email</th>
                  <th className="px-3 py-2">Password</th>
                  <th className="px-3 py-2">Staff Name & Dept</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {activeUsers.map((u, uIdx) => {
                  const matchedHosp =
                    u.role === 'Admin'
                      ? hospitals.find(
                          (h) => h.adminUsername.toLowerCase() === u.username.toLowerCase() || (u.hospitalId && h.id === u.hospitalId)
                        )
                      : undefined;
                  const effectivePass = api.API_BASE_URL
                    ? '••••••••'
                    : (u.password && u.password !== '••••••••' ? u.password : undefined) ||
                      matchedHosp?.adminPassword ||
                      getRoleDefaultPassword(u.role, u);
                  return (
                    <tr key={`${u.id || u.username}-${u.role}-${uIdx}`} className="hover:bg-slate-50 transition-colors">
                      <td className="px-3 py-2.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          u.role === 'Super Admin' ? 'bg-purple-900 text-purple-100 border border-purple-700' :
                          u.role === 'Admin' ? 'bg-rose-100 text-rose-800' :
                          u.role === 'Business Manager' ? 'bg-indigo-100 text-indigo-800' :
                          u.role === 'Doctor' ? 'bg-violet-100 text-violet-800' :
                          u.role === 'Nurse' ? 'bg-amber-100 text-amber-800' :
                          u.role === 'Pharmacy' ? 'bg-purple-100 text-purple-800' :
                          u.role === 'Laboratory' ? 'bg-teal-100 text-teal-800' :
                          'bg-blue-100 text-blue-800'
                        }`}>
                          {getRoleDisplayLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                        {u.username}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 text-[11px]">
                        {u.email}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-blue-700 font-semibold">
                        {effectivePass}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 text-[11px]">
                        <div className="font-medium text-slate-800">{u.name}</div>
                        <div className="text-[10px] text-slate-500">{u.department}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleQuickSignIn(u.role, u.username, effectivePass)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:text-white bg-blue-50 hover:bg-blue-600 border border-blue-200 hover:border-blue-600 rounded transition-colors shadow-2xs"
                        >
                          {api.API_BASE_URL ? 'Select Account' : '1-Click Login'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-slate-500 mt-2">
            {hospitals.length === 0
              ? '* Brand-new installation: 0 hospital businesses, 0 staff, and 0 patient records exist. Sign in as superadmin to provision your first hospital.'
              : '* Note: Only active provisioned hospital businesses and their staff accounts are listed above.'}
          </p>
        </div>

        {/* EMR Flowchart & Role Hierarchy (Directly reflecting user's diagram) */}
        <div className="bg-white border border-slate-300 rounded-lg shadow-sm p-4 sm:p-5">
          <div className="flex items-center justify-between cursor-pointer" onClick={() => setShowWorkflowTree((v) => !v)}>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <span>EMR Workflow & Authentication Hierarchy</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 normal-case font-normal">
                Architecture
              </span>
            </div>
            <button className="text-slate-400 hover:text-slate-600 p-1">
              {showWorkflowTree ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {showWorkflowTree && (
            <div className="mt-3 pt-3 border-t border-slate-200">
              <pre className="text-[10px] sm:text-[11px] font-mono text-slate-800 bg-slate-50 p-3 rounded border border-slate-200 overflow-x-auto leading-tight">
{` LEVEL 1: SUPER ADMIN (Global Master Platform)
 ┌──────────────────────────────────────────────────────────────┐
 │ • Register & Provision Businesses / Hospitals                │
 │ • Manage Tenant Status (Activate / Suspend / Delete)         │
 │ • Isolated Super Admin Platform Audit Logs                   │
 │ 🚫 ZERO Clinical Data / ZERO PHI / No Hospital Patient Access│
 └──────────────────────────────┬───────────────────────────────┘
                                │ Provisions Business Admin Credentials
                                ▼
 LEVEL 2: BUSINESS ADMIN (Hospital EMR Instance - Strictly Isolated)
 ┌──────────────────────────────────────────────────────────────┐
 │ • Manages Hospital Staff (Front Desk, Nurse, Doctor, Rx, Lab)│
 │ • Appoints up to 2 Business Managers in Admin Management     │
 │ • Full Governance: Departments, Services, Pricing, Audit Log │
 └──────────────────────────────┬───────────────────────────────┘
                                │ Appoints up to 2 Business Managers
                                ▼
 LEVEL 3: BUSINESS MANAGER (Delegated Full Admin Authority · Max 2)
 ┌──────────────────────────────────────────────────────────────┐
 │ • Acts directly below Business Admin                         │
 │ • Full operational access to all Business Admin functions    │
 │ • Every action recorded in Administrative System Audit Log   │
 └──────────────────────────────────────────────────────────────┘

               ┌──────────────────┼──────────────────┐
               │                  │                  │
        ADMIN & MANAGER       FRONT DESK           NURSE
               │                  │                  │
               ▼                  ▼                  ▼
        Admin Dashboard    FD Dashboard       Nurse Dashboard
        (Own Hospital)     Registration       Triage & Vitals
               │                  │                  │
               └──────────────┬───┴──────────────────┘
                              ▼
                           DOCTOR
                              │
                        Patient EMR
                              │
               ┌──────────────┼──────────────┐
               ▼              ▼              ▼
           PHARMACY       LABORATORY     DISCHARGE`}
              </pre>

            </div>
          )}
        </div>
      </div>

      {/* Active Accounts Directory Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-5 border border-slate-300">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm mb-2">
              <HelpCircle className="w-5 h-5 text-blue-600" />
              <span>Active Portal Accounts ({activeUsers.length})</span>
            </div>

            {activeUsers.length > 0 ? (
              <div className="border border-slate-200 rounded divide-y divide-slate-100 text-xs my-3 max-h-60 overflow-y-auto">
                {activeUsers.map((u) => (
                  <div key={u.id} className="p-2.5 flex items-center justify-between bg-white hover:bg-slate-50">
                    <div>
                      <div className="font-bold text-slate-800">{u.name}</div>
                      <div className="text-[11px] text-slate-500">{getRoleDisplayLabel(u.role)} · {u.department}</div>
                    </div>
                    <div className="text-right font-mono text-[11px]">
                      <div>User: <strong className="text-blue-700">{u.username}</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-500">
                No users configured yet. Create your Administrator account to begin.
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-slate-200 text-right">
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
