import React, { useState } from 'react';
import { useSuperAdmin } from '../../store/superAdminContext';
import { HospitalInstance } from '../../types/superAdmin';
import { X, Key, Sparkles, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';

interface ResetPasswordModalProps {
  hospital: HospitalInstance | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  hospital,
  isOpen,
  onClose,
}) => {
  const { resetHospitalAdminPassword } = useSuperAdmin();

  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !hospital) return null;

  const handleGenerate = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let pass = '';
    for (let i = 0; i < 10; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(pass);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await resetHospitalAdminPassword(hospital.id, newPassword);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update password.');
      } else {
        setIsDone(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinish = () => {
    setIsDone(false);
    setNewPassword('');
    setErrorMsg(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Reset Hospital Admin Password</h3>
              <p className="text-[11px] text-slate-400">{hospital.hospitalName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isDone ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white mb-1">
                Password Successfully Reset!
              </h4>
              <p className="text-xs text-slate-400">
                The administrator account <strong>{hospital.adminUsername}</strong> can now log in using the new credentials.
              </p>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-purple-300">
              {newPassword}
            </div>
            <button
              type="button"
              onClick={handleFinish}
              className="w-full py-2 bg-purple-600 hover:bg-purple-500 text-white rounded text-xs font-bold transition-colors"
            >
              Done & Return
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
              <div className="text-slate-400">Target Administrator:</div>
              <div className="text-white font-semibold flex items-center justify-between">
                <span>{hospital.adminName}</span>
                <span className="font-mono text-purple-300 bg-purple-950/40 px-2 py-0.5 rounded text-[11px] border border-purple-900/60">
                  {hospital.adminUsername}
                </span>
              </div>
              <div className="text-slate-500 text-[11px] font-mono">{hospital.adminEmail}</div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded bg-red-950/50 border border-red-800 text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-300">
                  New Password
                </label>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="text-[11px] text-purple-400 hover:text-purple-300 flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Generate</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Enter or generate new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded text-xs text-slate-400 hover:text-white bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 rounded text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 transition-colors shadow-sm disabled:opacity-50"
              >
                {isSubmitting ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
