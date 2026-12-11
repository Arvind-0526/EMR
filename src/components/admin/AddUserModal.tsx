import React, { useState, useEffect } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { useAdmin } from '../../store/adminContext';
import { UserRole, getRoleDisplayLabel } from '../../types/auth';
import * as api from '../../services/api';
import {
  UserPlus,
  ClipboardList,
  Activity,
  Pill,
  FlaskConical,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { PasswordStrengthMeter, evaluatePasswordStrength } from './PasswordStrengthMeter';

interface AddUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRole?: UserRole;
  onSuccess?: (createdUser: any) => void;
}

const ALLOWED_STAFF_ROLES: UserRole[] = ['Front Desk', 'Nurse', 'Pharmacy', 'Laboratory'];

const getDefaultDepartmentForRole = (r: UserRole): string => {
  if (r === 'Front Desk') return 'Patient Admissions';
  if (r === 'Nurse') return 'Triage & Emergency';
  if (r === 'Pharmacy') return 'Central Pharmacy';
  if (r === 'Laboratory') return 'Clinical Pathology';
  return 'Patient Admissions';
};

export const AddUserModal: React.FC<AddUserModalProps> = ({
  isOpen,
  onClose,
  defaultRole = 'Front Desk',
  onSuccess,
}) => {
  const { addUser, currentUser } = useAuth();
  const { addAuditLog, addNotification } = useEMR();
  const { departments } = useAdmin();

  const resolvedInitialRole: UserRole = ALLOWED_STAFF_ROLES.includes(defaultRole)
    ? defaultRole
    : 'Front Desk';

  const [role, setRole] = useState<UserRole>(resolvedInitialRole);

  // Common fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91 98401 ');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [department, setDepartment] = useState(getDefaultDepartmentForRole(resolvedInitialRole));
  const [employeeId, setEmployeeId] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [dbNotice, setDbNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const nextRole: UserRole = ALLOWED_STAFF_ROLES.includes(defaultRole)
        ? defaultRole
        : 'Front Desk';
      setRole(nextRole);
      setDepartment(getDefaultDepartmentForRole(nextRole));
      setErrorMsg(null);
      setSuccessMsg(null);
      setDbNotice(null);
    }
  }, [isOpen, defaultRole]);

  if (!isOpen) return null;

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setErrorMsg(null);
    setDbNotice(null);
    setDepartment(getDefaultDepartmentForRole(newRole));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setDbNotice(null);

    if (!name.trim()) {
      setErrorMsg('Full name is required.');
      return;
    }
    if (!username.trim()) {
      setErrorMsg('Username is required.');
      return;
    }
    if (!password) {
      setErrorMsg('Password is required.');
      return;
    }
    const strength = evaluatePasswordStrength(password);
    if (strength.score < 8) {
      setErrorMsg(
        `Password strength must be at least 8 out of 10 points (currently ${strength.score}/10). Include uppercase, lowercase, numbers, and special characters.`
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await addUser({
        name: name.trim(),
        username: username.trim(),
        email: email.trim() || `${username.trim().toLowerCase()}@hospital.demo`,
        phone: phone.trim(),
        password,
        role,
        department,
        employeeId: employeeId.trim() || undefined,
      });

      if (!res.success || !res.user) {
        setErrorMsg(res.error || 'Failed to create user account.');
        setIsSubmitting(false);
        return;
      }

      addAuditLog(
        'User Account Created',
        `${getRoleDisplayLabel(currentUser?.role)} created ${role} account: ${res.user.name} (${res.user.username}).`
      );

      addNotification(
        'New Account Created',
        `${role} account created for ${res.user.name} (${res.user.username}).`,
        'success'
      );

      if (res.mysqlSaved) {
        setSuccessMsg(`✅ Account created and saved to MySQL on Hostinger! ${res.user.name} can sign in with "${res.user.username}".`);
      } else {
        setSuccessMsg(`Account created in this browser! ${res.user.name} can sign in with "${res.user.username}".`);
        if (api.API_BASE_URL) {
          setDbNotice(
            `⚠️ MySQL Database Warning: Record could not be written to MySQL (${res.error || 'Database connection offline'}). Please verify your DB credentials in config.php.`
          );
        }
      }

      if (onSuccess) {
        onSuccess(res.user);
      }

      setTimeout(() => {
        onClose();
      }, res.mysqlSaved ? 1600 : 3500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const rolesConfig: { role: UserRole; label: string; icon: any }[] = [
    { role: 'Front Desk', label: 'Front Desk', icon: ClipboardList },
    { role: 'Nurse', label: 'Nurse', icon: Activity },
    { role: 'Pharmacy', label: 'Pharmacy Staff', icon: Pill },
    { role: 'Laboratory', label: 'Laboratory Tech', icon: FlaskConical },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden flex flex-col justify-between max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-400" />
            <span className="font-bold text-sm">Create New Hospital Staff Account</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Role Type Selector Pills */}
        <div className="bg-slate-100 p-2 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto">
          {rolesConfig.map((item) => {
            const Icon = item.icon;
            const isSelected = role === item.role;
            return (
              <button
                key={item.role}
                type="button"
                onClick={() => handleRoleChange(item.role)}
                className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto">
          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 text-red-700 border border-red-200 rounded text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {dbNotice && (
            <div className="mb-4 p-3 bg-amber-50 text-amber-900 border border-amber-200 rounded text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{dbNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {/* Core credentials */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sarah Jenkins"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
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
                  placeholder="e.g. sarah.fd"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. staff@hospital.demo"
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

            <div className="space-y-2.5">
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
                      className="w-full pl-3 pr-9 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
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
                      className="w-full pl-3 pr-9 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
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

            {/* Role Specific Section */}
            <div className="pt-3 border-t border-slate-200">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                {role} Clinical & Placement Details
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Department</label>
                  <input
                    type="text"
                    list="add-user-department-suggestions"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                  <datalist id="add-user-department-suggestions">
                    {departments.map((d) => (
                      <option key={d.id} value={d.name} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded transition-colors shadow-xs flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Saving to Database...' : `Create ${role} Account`}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
