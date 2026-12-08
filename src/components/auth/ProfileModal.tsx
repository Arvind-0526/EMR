import React, { useState, useEffect } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { UserRole, isAdminPortalRole, getRoleDisplayLabel } from '../../types/auth';
import {
  User,
  Lock,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Building,
  BadgeCheck,
  Shield,
  Shuffle,
  ChevronRight,
} from 'lucide-react';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'profile' | 'password' | 'switchRole';
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'profile',
}) => {
  const {
    currentUser,
    updateProfile,
    changePassword,
    startRolePreview,
    previewRole,
    exitRolePreview,
  } = useAuth();
  const { addAuditLog } = useEMR();

  const [activeTab, setActiveTab] = useState<'profile' | 'password' | 'switchRole'>(initialTab);

  // Profile Form state
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Password state
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setPhone(currentUser?.phone || '');
      setEmail(currentUser?.email || '');
      setProfileSuccess(false);
      setPassError(null);
      setPassSuccess(false);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
    }
  }, [isOpen, initialTab, currentUser?.id, currentUser?.phone, currentUser?.email]);

  if (!isOpen || !currentUser) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ phone, email });
    setProfileSuccess(true);
    addAuditLog('Updated Profile', `Staff updated contact information: ${currentUser.name}.`);
    setTimeout(() => setProfileSuccess(false), 2500);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(false);

    if (newPass !== confirmPass) {
      setPassError('New passwords do not match.');
      return;
    }
    if (newPass.length < 8) {
      setPassError('New password must be at least 8 characters.');
      return;
    }

    const res = await changePassword(currentPass, newPass);
    if (!res.success) {
      setPassError(res.error || 'Failed to update password.');
    } else {
      setPassSuccess(true);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      addAuditLog('Password Changed', `User ${currentUser.username} updated account password.`);
      setTimeout(() => setPassSuccess(false), 2500);
    }
  };

  const rolesList: UserRole[] = ['Admin', 'Front Desk', 'Nurse', 'Doctor', 'Pharmacy', 'Laboratory'];

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden flex flex-col justify-between">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-blue-400" />
            <span className="font-bold text-sm">Account Settings & Clinical Profile</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="bg-slate-100 px-5 pt-2 border-b border-slate-200 flex items-center gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-2 border-b-2 transition-colors ${
              activeTab === 'profile'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            My Profile
          </button>
          <button
            onClick={() => setActiveTab('password')}
            className={`px-3 py-2 border-b-2 transition-colors ${
              activeTab === 'password'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Change Password
          </button>

          {/* Role Switching available for Business Admin & Business Manager testing */}
          {isAdminPortalRole(currentUser.role) && (
            <button
              onClick={() => setActiveTab('switchRole')}
              className={`px-3 py-2 border-b-2 transition-colors flex items-center gap-1 ${
                activeTab === 'switchRole'
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5 text-blue-600" />
              <span>Switch Role (Admin Preview)</span>
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6">
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
                <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center text-base">
                  {(currentUser.name || 'U').split(' ').filter(Boolean).map((n) => n[0]).slice(0, 2).join('') || 'U'}
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm">{currentUser.name}</div>
                  <div className="text-slate-500">{currentUser.department}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-2 py-0.2 bg-blue-50 text-blue-800 border border-blue-200 rounded font-semibold text-[10px]">
                      {getRoleDisplayLabel(currentUser.role)}
                    </span>
                    <span className="font-mono text-slate-400 text-[10px]">
                      {currentUser.employeeId}
                    </span>
                  </div>
                </div>
              </div>

              {profileSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Profile contact details updated successfully.</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Username</label>
                  <input
                    type="text"
                    disabled
                    value={currentUser.username}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded text-slate-600 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Assigned Role</label>
                  <input
                    type="text"
                    disabled
                    value={getRoleDisplayLabel(currentUser.role)}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded text-slate-600 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                />
              </div>

              <div className="pt-2 text-right">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs"
                >
                  Save Profile Changes
                </button>
              </div>
            </form>
          )}

          {activeTab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
              <div className="text-slate-500 text-[11px] mb-2">
                Passwords must contain a minimum of 8 characters.
              </div>

              {passError && (
                <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{passError}</span>
                </div>
              )}

              {passSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Password changed successfully!</span>
                </div>
              )}

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Current Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">New Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Confirm New Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="text-slate-500 hover:text-slate-800 flex items-center gap-1.5 text-[11px]"
                >
                  {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPass ? 'Hide Passwords' : 'Show Passwords'}</span>
                </button>

                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs"
                >
                  Update Password
                </button>
              </div>
            </form>
          )}

          {activeTab === 'switchRole' && isAdminPortalRole(currentUser.role) && (
            <div className="space-y-4 text-xs">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded text-amber-900">
                <strong className="block text-[11px] uppercase tracking-wide mb-1 font-bold">
                  Demo Role Preview (Administrative Testing Only)
                </strong>
                <p className="text-[11px] leading-relaxed text-amber-800">
                  Switching roles temporarily alters the active viewport to preview the permissions and workflow of other hospital departments. Your actual credentials remain unchanged.
                </p>
              </div>

              {previewRole && (
                <div className="flex items-center justify-between p-2.5 bg-blue-50 border border-blue-200 rounded">
                  <span className="font-semibold text-blue-900">
                    Currently previewing: <strong>{getRoleDisplayLabel(previewRole)}</strong>
                  </span>
                  <button
                    onClick={() => {
                      exitRolePreview();
                      onClose();
                    }}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-blue-700 hover:bg-blue-800 rounded"
                  >
                    Exit Preview
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {rolesList.map((r) => (
                  <button
                    key={r}
                    onClick={() => {
                      if (r === 'Admin') {
                        exitRolePreview();
                      } else {
                        startRolePreview(r);
                      }
                      onClose();
                    }}
                    className="w-full p-2.5 bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 rounded flex items-center justify-between text-left transition-colors"
                  >
                    <div>
                      <div className="font-bold text-slate-800">{getRoleDisplayLabel(r)}</div>
                      <div className="text-[10px] text-slate-500">
                        {r === 'Admin' ? 'Return to administration console' : `Simulate ${r} workspace and patient queues`}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
