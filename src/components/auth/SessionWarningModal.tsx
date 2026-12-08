import React from 'react';
import { useAuth } from '../../store/authContext';
import { Clock, ShieldAlert } from 'lucide-react';

export const SessionWarningModal: React.FC = () => {
  const { isSessionWarningOpen, dismissSessionWarning, logout } = useAuth();

  if (!isSessionWarningOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl max-w-sm w-full p-5 border border-slate-200 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>

        <div>
          <h3 className="text-base font-bold text-slate-900">
            Session Security Warning
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Your clinical workstation session is about to expire due to inactivity.
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            onClick={logout}
            className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-300 rounded"
          >
            Logout Now
          </button>
          <button
            onClick={dismissSessionWarning}
            className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs"
          >
            Continue Session
          </button>
        </div>
      </div>
    </div>
  );
};
