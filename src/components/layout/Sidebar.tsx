import React from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { getRoleDisplayLabel } from '../../types/auth';
import {
  LayoutDashboard,
  UserPlus,
  Activity,
  Stethoscope,
  Pill,
  FlaskConical,
  BarChart3,
  ScrollText,
  Users,
  GitBranch,
  LogOut,
  ShieldAlert,
  ClipboardList,
  Building,
  Tag,
  TrendingUp,
  Lock,
  Settings,
  Shield,
  UserCog,
  Laptop,
  CalendarClock,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { effectiveRole, effectiveUser, currentRoute, navigate, logout } = useAuth();
  const { patients, appointments, dueAppointmentAlerts, pharmacyInventory } = useEMR();

  // Counts for live badges
  const waitingForNurseCount = patients.filter((p) => p.status === 'WAITING_FOR_NURSE').length;
  const waitingForDoctorCount = patients.filter(
    (p) =>
      p.status === 'WAITING_FOR_DOCTOR' ||
      p.status === 'LAB_REPORT_READY' ||
      p.status === 'LAB_COMPLETED' ||
      p.status === 'REFERRED_WAITING'
  ).length;
  const pharmacyPendingCount = patients.filter(
    (p) =>
      p.pharmacyStatus === 'PHARMACY_PENDING' ||
      p.pharmacyStatus === 'PHARMACY_READY' ||
      (!p.pharmacyStatus && (p.status === 'PHARMACY_PENDING' || p.status === 'PHARMACY_READY'))
  ).length;
  const labPendingCount = patients.filter(
    (p) => p.status === 'IN_LAB' || p.status === 'LAB_ORDERED' || p.status === 'LAB_PROCESSING'
  ).length;
  const inConsultCount = patients.filter((p) => p.status === 'IN_CONSULTATION').length;

  // Generate role-specific navigation menu
  const getNavItems = () => {
    switch (effectiveRole) {
      case 'Front Desk':
        return [
          {
            path: '/front-desk/dashboard',
            label: 'Front Desk Dashboard',
            icon: LayoutDashboard,
            badge: null,
          },
          {
            path: '/front-desk/register',
            label: 'Register Patient',
            icon: UserPlus,
            badge: '+ Intake',
            badgeColor: 'bg-blue-100 text-blue-800',
          },
          {
            path: '/front-desk/queue',
            label: 'Patient Queue',
            icon: ClipboardList,
            badge: waitingForNurseCount > 0 ? `${waitingForNurseCount} Wait` : null,
            badgeColor: 'bg-amber-100 text-amber-800',
          },
          {
            path: '/front-desk/appointments',
            label: 'Appointments',
            icon: CalendarClock,
            badge:
              dueAppointmentAlerts.length > 0
                ? `${dueAppointmentAlerts.length} Due`
                : appointments.filter((a) => a.status === 'Scheduled').length > 0
                ? `${appointments.filter((a) => a.status === 'Scheduled').length} Booked`
                : null,
            badgeColor:
              dueAppointmentAlerts.length > 0
                ? 'bg-rose-100 text-rose-800'
                : 'bg-indigo-100 text-indigo-800',
          },
          {
            path: '/workflow',
            label: 'Patient Flow Pipeline',
            icon: GitBranch,
            badge: `${patients.length}`,
            badgeColor: 'bg-slate-200 text-slate-800',
          },
        ];

      case 'Nurse':
        return [
          {
            path: '/nurse/dashboard',
            label: 'Nurse Dashboard',
            icon: LayoutDashboard,
            badge: null,
          },
          {
            path: '/nurse/triage',
            label: 'Triage & Vitals Queue',
            icon: Activity,
            badge: waitingForNurseCount > 0 ? `${waitingForNurseCount} Wait` : null,
            badgeColor: 'bg-amber-100 text-amber-800',
          },
          {
            path: '/workflow',
            label: 'Patient Flow Pipeline',
            icon: GitBranch,
            badge: `${patients.length}`,
            badgeColor: 'bg-slate-200 text-slate-800',
          },
        ];

      case 'Doctor':
        return [
          {
            path: '/doctor/dashboard',
            label: 'Doctor Dashboard',
            icon: LayoutDashboard,
            badge: null,
          },
          {
            path: '/doctor/consultation',
            label: 'Patient EMR Workspace',
            icon: Stethoscope,
            badge: waitingForDoctorCount > 0 ? `${waitingForDoctorCount} Ready` : null,
            badgeColor: 'bg-indigo-100 text-indigo-800',
          },
          {
            path: '/workflow',
            label: 'Patient Flow Pipeline',
            icon: GitBranch,
            badge: `${patients.length}`,
            badgeColor: 'bg-slate-200 text-slate-800',
          },
        ];

      case 'Pharmacy':
        return [
          {
            path: '/pharmacy/dashboard',
            label: 'Pharmacy Dashboard',
            icon: LayoutDashboard,
            badge: null,
          },
          {
            path: '/pharmacy/orders',
            label: 'Prescription Queue',
            icon: Pill,
            badge: pharmacyPendingCount > 0 ? `${pharmacyPendingCount} Orders` : null,
            badgeColor: 'bg-purple-100 text-purple-800',
          },
          {
            path: '/workflow',
            label: 'Patient Flow Pipeline',
            icon: GitBranch,
            badge: `${patients.length}`,
            badgeColor: 'bg-slate-200 text-slate-800',
          },
        ];

      case 'Laboratory':
        return [
          {
            path: '/laboratory/dashboard',
            label: 'Laboratory Dashboard',
            icon: LayoutDashboard,
            badge: null,
          },
          {
            path: '/laboratory/worklist',
            label: 'Diagnostic Worklist',
            icon: FlaskConical,
            badge: labPendingCount > 0 ? `${labPendingCount} Tests` : null,
            badgeColor: 'bg-teal-100 text-teal-800',
          },
          {
            path: '/workflow',
            label: 'Patient Flow Pipeline',
            icon: GitBranch,
            badge: `${patients.length}`,
            badgeColor: 'bg-slate-200 text-slate-800',
          },
        ];

      case 'Admin':
      case 'Business Manager':
      default:
        return [
          {
            path: '/admin/dashboard',
            label: 'Administration Console',
            icon: ShieldAlert,
            badge: null,
          },
          {
            path: '/admin/users',
            label: 'Staff User Management',
            icon: Users,
            badge: null,
          },
          {
            path: '/admin/staff',
            label: 'Admin Management',
            icon: UserCog,
            badge: null,
          },
          {
            path: '/admin/roles',
            label: 'Roles & Permissions',
            icon: Shield,
            badge: null,
          },
          {
            path: '/admin/departments',
            label: 'Departments',
            icon: Building,
            badge: null,
          },
          {
            path: '/admin/doctors',
            label: 'Doctors Management',
            icon: Stethoscope,
            badge: null,
          },
          {
            path: '/admin/services',
            label: 'Service Catalogue',
            icon: Tag,
            badge: null,
          },
          {
            path: '/admin/lab-tests',
            label: 'Lab Tests',
            icon: FlaskConical,
            badge: null,
          },
          {
            path: '/admin/pricing',
            label: 'Pricing Management',
            icon: TrendingUp,
            badge: null,
          },
          {
            path: '/admin/pharmacy-stock',
            label: 'Pharmacy Stock Import',
            icon: Pill,
            badge: pharmacyInventory.length > 0 ? `${pharmacyInventory.length} Batch` : null,
            badgeColor: 'bg-teal-100 text-teal-800',
          },
          {
            path: '/admin/login-events',
            label: 'Login History',
            icon: Lock,
            badge: null,
          },
          {
            path: '/admin/audit',
            label: 'System Audit Logs',
            icon: ScrollText,
            badge: null,
          },
          {
            path: '/admin/reports',
            label: 'Reports & Analytics',
            icon: BarChart3,
            badge: null,
          },
          {
            path: '/admin/settings',
            label: 'System Settings',
            icon: Settings,
            badge: null,
          },
          {
            path: '/workflow',
            label: 'Hospital Patient Flow',
            icon: GitBranch,
            badge: `${patients.length}`,
            badgeColor: 'bg-slate-200 text-slate-800',
          },
        ];
    }
  };

  const navItems = getNavItems();

  return (
    <aside className="w-60 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 no-print">
      <div className="p-3">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 py-2">
          {getRoleDisplayLabel(effectiveRole).toUpperCase()} PORTAL
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentRoute === item.path || (item.path !== '/admin/dashboard' && currentRoute.startsWith(item.path));
            const isAuditParent = item.path === '/admin/audit';
            const isSoftwareAuditActive =
              currentRoute === '/admin/audit' || currentRoute === '/admin/audit/software';
            const isClinicalAuditActive = currentRoute === '/admin/audit/clinical';

            return (
              <div key={item.path}>
                <button
                  onClick={() => navigate(item.path)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded font-medium transition-colors text-left ${
                    isActive
                      ? 'bg-blue-600 text-white font-semibold shadow-sm'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-slate-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : item.badgeColor || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>

                {isAuditParent && isActive && (
                  <div className="ml-4 mt-1 pl-3 border-l border-slate-200 space-y-1">
                    <button
                      type="button"
                      onClick={() => navigate('/admin/audit/software')}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded transition-colors text-left ${
                        isSoftwareAuditActive
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                      }`}
                    >
                      <Laptop
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSoftwareAuditActive ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">Software Access</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/admin/audit/clinical')}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded transition-colors text-left ${
                        isClinicalAuditActive
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                      }`}
                    >
                      <Stethoscope
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isClinicalAuditActive ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">Clinical Access</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile Info & Sign Out */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/50">
        <div className="flex items-center justify-between text-[11px] mb-1.5">
          <span className="font-semibold text-slate-800 truncate">
            {effectiveUser?.name}
          </span>
          <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 rounded text-[9px] font-bold shrink-0">
            {getRoleDisplayLabel(effectiveRole)}
          </span>
        </div>

        <div className="text-[10px] text-slate-500 truncate mb-2">
          {effectiveUser?.department}
        </div>

        <button
          onClick={logout}
          className="w-full py-1.5 px-2 text-center text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded transition-colors flex items-center justify-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};
