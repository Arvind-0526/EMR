import React from 'react';
import { useAuth } from '../../store/authContext';
import { useSuperAdmin } from '../../store/superAdminContext';
import {
  ShieldCheck,
  Building2,
  Lock,
  LogOut,
  Layers,
  Activity,
  AlertTriangle,
  Server,
  Globe2,
} from 'lucide-react';

interface SuperAdminLayoutProps {
  children: React.ReactNode;
}

export const SuperAdminLayout: React.FC<SuperAdminLayoutProps> = ({ children }) => {
  const { currentUser, logout } = useAuth();
  const { hospitals } = useSuperAdmin();

  const totalHospitals = hospitals.length;
  const activeHospitals = hospitals.filter((h) => h.status === 'ACTIVE').length;
  const suspendedHospitals = hospitals.filter((h) => h.status === 'SUSPENDED').length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-purple-600 selection:text-white">
      {/* Top Scoped Access & Security Compliance Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo & Global Portal Badge */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-900/30">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-base tracking-tight text-white">NexeraWe EMR</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/30">
                    Super Admin Console
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Global Multi-Tenant Hospital Governance & Infrastructure
                </p>
              </div>
            </div>

            {/* Scoped Access Pill */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-700/60 text-xs">
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-slate-300">Scoped Access Mode:</span>
              <span className="font-semibold text-emerald-400">Zero Clinical PHI Exposure</span>
              <span className="text-slate-500 text-[11px]">• Direct Patient Data Quarantined</span>
            </div>

            {/* Quick Stats & User Profile */}
            <div className="flex items-center gap-3">
              <div className="hidden lg:flex items-center gap-3 px-3 py-1 bg-slate-800/40 rounded border border-slate-800 text-xs text-slate-300">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-400" />
                  <span>{totalHospitals} Instances</span>
                </div>
                <span className="text-slate-700">|</span>
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{activeHospitals} Active</span>
                </div>
                {suspendedHospitals > 0 && (
                  <>
                    <span className="text-slate-700">|</span>
                    <div className="flex items-center gap-1.5 text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{suspendedHospitals} Suspended</span>
                    </div>
                  </>
                )}
              </div>

              {/* Admin Profile */}
              <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
                <div className="w-8 h-8 rounded-full bg-purple-600/30 border border-purple-500/40 flex items-center justify-center text-purple-300 text-xs font-bold">
                  SA
                </div>
                <div className="hidden sm:block text-left text-xs">
                  <div className="font-semibold text-slate-200 leading-tight">
                    {currentUser?.name || 'Super Administrator'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {currentUser?.username || 'superadmin'}
                  </div>
                </div>

                {/* Sign out */}
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out of Super Admin"
                  className="p-1.5 ml-1 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* Bottom Compliance Disclaimer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-3 text-center text-[11px] text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Master Governance Layer • Healthcare Data Governance & Multi-Hospital Partitioning</span>
          </div>
          <div>
            ISO 27001 · HIPAA Architecture · DPDP 2023 Scoped Isolation Compliance
          </div>
        </div>
      </footer>
    </div>
  );
};
