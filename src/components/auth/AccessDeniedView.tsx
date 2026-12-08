import React from 'react';
import { useAuth } from '../../store/authContext';
import { ROLE_DEFAULT_ROUTES } from '../../types/auth';
import { ShieldAlert, ArrowLeft, Home, UserX } from 'lucide-react';

interface AccessDeniedViewProps {
  reason?: string;
  requiredRole?: string;
}

export const AccessDeniedView: React.FC<AccessDeniedViewProps> = ({
  reason = 'You do not have permission to access this area.',
  requiredRole,
}) => {
  const { effectiveRole, navigate } = useAuth();

  const handleReturnToDashboard = () => {
    if (effectiveRole) {
      navigate(ROLE_DEFAULT_ROUTES[effectiveRole] || '/admin/dashboard');
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
      <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mb-4 border border-red-200 shadow-xs">
        <ShieldAlert className="w-8 h-8" />
      </div>

      <h1 className="text-xl font-bold text-slate-900 tracking-tight">
        Access Denied
      </h1>

      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
        {reason}
      </p>

      {requiredRole && (
        <div className="mt-3 inline-block px-2.5 py-1 bg-red-50 text-red-800 border border-red-200 rounded text-xs font-semibold">
          Required Clearance: {requiredRole}
        </div>
      )}

      <div className="mt-2 text-[11px] text-slate-500">
        Your current session role is: <strong className="text-slate-800">{effectiveRole || 'Unauthenticated'}</strong>.
      </div>

      <div className="mt-6 flex items-center gap-3">
        <button
          onClick={handleReturnToDashboard}
          className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-xs flex items-center gap-1.5"
        >
          <Home className="w-3.5 h-3.5" />
          <span>Return to My Dashboard</span>
        </button>
      </div>
    </div>
  );
};
