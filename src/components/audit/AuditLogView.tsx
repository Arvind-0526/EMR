import React, { useState, useMemo, useEffect } from 'react';
import { useEMR } from '../../store/emrContext';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import { SearchableSelect } from '../common/SearchableSelect';
import {
  AuditCategory,
  AuditDatePreset,
  AUDIT_DATE_OPTIONS,
  SoftwareAuditFilters,
  ClinicalAuditFilters,
  buildUnifiedAuditRecords,
  isWithinAuditDateRange,
  exportAuditLogsCsv,
  toLocalDateKey,
} from './auditLogUtils';
import {
  ShieldCheck,
  Laptop,
  Stethoscope,
  Calendar,
  User,
  Layers,
  Tag,
  Building2,
  Search,
  Download,
  Info,
  LogIn,
  LogOut,
  RefreshCw,
  UserPlus,
  UserCog,
  Settings,
  FileText,
  Printer,
  ShieldAlert,
  HeartPulse,
  Pill,
  FlaskConical,
  ClipboardCheck,
  FilePlus2,
  Eye,
  CalendarCheck,
  CheckCircle2,
  Activity,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const PAGE_SIZE = 10;

const getInitial = (name: string): string => {
  const cleaned = (name || '')
    .trim()
    .replace(/^dr\.?\s+/i, '');
  return (cleaned[0] || 'U').toUpperCase();
};

const getRoleBadgeClass = (roleLabel: string): string => {
  switch (roleLabel) {
    case 'Business Admin':
      return 'bg-rose-50 text-rose-700 border-rose-200/80';
    case 'Business Manager':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80';
    case 'Doctor':
      return 'bg-blue-50 text-blue-700 border-blue-200/80';
    case 'Front Desk':
      return 'bg-sky-50 text-sky-700 border-sky-200/80';
    case 'Nurse':
      return 'bg-amber-50 text-amber-800 border-amber-200/80';
    case 'Pharmacy':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
    case 'Laboratory':
      return 'bg-purple-50 text-purple-700 border-purple-200/80';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

const getSoftwareActionMeta = (action: string): { icon: React.ComponentType<{ className?: string }>; colorClass: string } => {
  const a = action.toLowerCase();
  if (a.includes('failed') || a.includes('locked') || a.includes('revoked')) {
    return { icon: ShieldAlert, colorClass: 'text-red-600' };
  }
  if (a.includes('logout') || a.includes('sign out')) {
    return { icon: LogOut, colorClass: 'text-red-600' };
  }
  if (a.includes('login') || a.includes('sign in')) {
    return { icon: LogIn, colorClass: 'text-emerald-600' };
  }
  if (a.includes('role switch')) {
    return { icon: RefreshCw, colorClass: 'text-blue-600' };
  }
  if (a.includes('user') || a.includes('staff') || a.includes('business manager') || a.includes('doctor profile')) {
    return { icon: a.includes('created') || a.includes('added') ? UserPlus : UserCog, colorClass: 'text-purple-600' };
  }
  if (a.includes('setting') || a.includes('price') || a.includes('service') || a.includes('department') || a.includes('role')) {
    return { icon: Settings, colorClass: 'text-orange-600' };
  }
  if (a.includes('print')) {
    return { icon: Printer, colorClass: 'text-blue-600' };
  }
  if (a.includes('export') || a.includes('csv')) {
    return { icon: FileText, colorClass: 'text-indigo-600' };
  }
  return { icon: FileText, colorClass: 'text-blue-600' };
};

const getClinicalActionMeta = (action: string): { icon: React.ComponentType<{ className?: string }>; colorClass: string } => {
  const a = action.toLowerCase();
  if (a.includes('vital') || a.includes('triage') || a.includes('hpi')) {
    return { icon: HeartPulse, colorClass: 'text-purple-600' };
  }
  if (a.includes('dispens')) {
    return { icon: Pill, colorClass: 'text-orange-600' };
  }
  if (a.includes('prescription') || a.includes('medication') || a.includes('pharmacy')) {
    return { icon: Pill, colorClass: 'text-emerald-600' };
  }
  if (a.includes('lab')) {
    return { icon: FlaskConical, colorClass: 'text-purple-600' };
  }
  if (a.includes('diagnosis') || a.includes('diagnoses')) {
    return { icon: ClipboardCheck, colorClass: 'text-blue-600' };
  }
  if (a.includes('discharge') || a.includes('checked out')) {
    return { icon: CheckCircle2, colorClass: 'text-emerald-600' };
  }
  if (a.includes('follow-up') || a.includes('follow up')) {
    return { icon: CalendarCheck, colorClass: 'text-blue-600' };
  }
  if (a.includes('viewed')) {
    return { icon: Eye, colorClass: 'text-blue-600' };
  }
  if (a.includes('register') || a.includes('intake') || a.includes('new visit')) {
    return { icon: FilePlus2, colorClass: 'text-indigo-600' };
  }
  if (a.includes('consult')) {
    return { icon: FileText, colorClass: 'text-blue-600' };
  }
  return { icon: Activity, colorClass: 'text-blue-600' };
};

function buildPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const AuditLogView: React.FC = () => {
  const { auditLogs, patients, addAuditLog } = useEMR();
  const { loginEvents, departments, settings } = useAdmin();
  const { users, currentUser, currentRoute, navigate } = useAuth();

  // Derive active category cleanly from route so Sidebar sub-items & category cards stay 100% in sync
  const activeCategory: AuditCategory =
    currentRoute === '/admin/audit/clinical' ? 'clinical' : 'software';

  const handleSelectCategory = (cat: AuditCategory) => {
    navigate(cat === 'clinical' ? '/admin/audit/clinical' : '/admin/audit/software');
  };

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const sevenDaysAgoKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toLocalDateKey(d);
  }, []);

  // Independent Filter & Pagination State for Software Access Logs
  const [softwareFilters, setSoftwareFilters] = useState<SoftwareAuditFilters>({
    dateRange: '7d',
    customStart: sevenDaysAgoKey,
    customEnd: todayKey,
    user: '',
    role: '',
    action: '',
    search: '',
  });
  const [softwarePage, setSoftwarePage] = useState(1);

  // Independent Filter & Pagination State for Clinical Access Logs
  const [clinicalFilters, setClinicalFilters] = useState<ClinicalAuditFilters>({
    dateRange: '7d',
    customStart: sevenDaysAgoKey,
    customEnd: todayKey,
    user: '',
    role: '',
    department: '',
    patient: '',
    action: '',
    search: '',
  });
  const [clinicalPage, setClinicalPage] = useState(1);

  // Scope users to current hospital
  const activeHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const tenantUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role !== 'Super Admin' &&
          (u.hospitalId ? u.hospitalId === activeHospitalId : activeHospitalId === 'HOSP-001')
      ),
    [users, activeHospitalId]
  );

  // Build unified, real-data-backed Software & Clinical audit streams
  const { softwareLogs, clinicalLogs } = useMemo(
    () =>
      buildUnifiedAuditRecords({
        auditLogs,
        loginEvents,
        patients,
        users: tenantUsers,
        departments,
      }),
    [auditLogs, loginEvents, patients, tenantUsers, departments]
  );

  // Dynamic Filter Options for Software Access Logs
  const softwareUserOptions = useMemo(() => {
    const set = new Set<string>();
    softwareLogs.forEach((l) => {
      if (l.user) set.add(l.user);
    });
    return [
      { value: '', label: 'All Users' },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b))
        .map((u) => ({ value: u, label: u })),
    ];
  }, [softwareLogs]);

  const softwareRoleOptions = useMemo(() => {
    const set = new Set<string>([
      'Business Admin',
      'Business Manager',
      'Front Desk',
      'Nurse',
      'Doctor',
      'Pharmacy',
      'Laboratory',
    ]);
    softwareLogs.forEach((l) => {
      if (l.role) set.add(l.role);
    });
    return [
      { value: '', label: 'All Roles' },
      ...Array.from(set).map((r) => ({ value: r, label: r })),
    ];
  }, [softwareLogs]);

  const softwareActionOptions = useMemo(() => {
    const set = new Set<string>();
    softwareLogs.forEach((l) => {
      if (l.action) set.add(l.action);
    });
    return [
      { value: '', label: 'All Actions' },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b))
        .map((a) => ({ value: a, label: a })),
    ];
  }, [softwareLogs]);

  // Dynamic Filter Options for Clinical Access Logs
  const clinicalUserOptions = useMemo(() => {
    const set = new Set<string>();
    clinicalLogs.forEach((l) => {
      if (l.user) set.add(l.user);
    });
    return [
      { value: '', label: 'All Users' },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b))
        .map((u) => ({ value: u, label: u })),
    ];
  }, [clinicalLogs]);

  const clinicalRoleOptions = useMemo(() => {
    const set = new Set<string>([
      'Doctor',
      'Nurse',
      'Front Desk',
      'Pharmacy',
      'Laboratory',
      'Business Admin',
      'Business Manager',
    ]);
    clinicalLogs.forEach((l) => {
      if (l.role) set.add(l.role);
    });
    return [
      { value: '', label: 'All Roles' },
      ...Array.from(set).map((r) => ({ value: r, label: r })),
    ];
  }, [clinicalLogs]);

  const clinicalDeptOptions = useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => {
      if (d.name.trim()) map.set(d.name.trim().toLowerCase(), d.name.trim());
    });
    clinicalLogs.forEach((l) => {
      if (l.department?.trim()) {
        map.set(l.department.trim().toLowerCase(), l.department.trim());
      }
    });
    return [
      { value: '', label: 'All Departments' },
      ...Array.from(map.values())
        .sort((a, b) => a.localeCompare(b))
        .map((d) => ({ value: d, label: d })),
    ];
  }, [departments, clinicalLogs]);

  const clinicalPatientOptions = useMemo(() => {
    const map = new Map<string, string>();
    clinicalLogs.forEach((l) => {
      if (l.patientDisplay) {
        const key = l.patientId || l.patientDisplay;
        if (!map.has(key)) map.set(key, l.patientDisplay);
      }
    });
    return [
      { value: '', label: 'All Patients' },
      ...Array.from(map.entries())
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([val, label]) => ({ value: val, label })),
    ];
  }, [clinicalLogs]);

  const clinicalActionOptions = useMemo(() => {
    const set = new Set<string>();
    clinicalLogs.forEach((l) => {
      if (l.action) set.add(l.action);
    });
    return [
      { value: '', label: 'All Clinical Actions' },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b))
        .map((a) => ({ value: a, label: a })),
    ];
  }, [clinicalLogs]);

  // Filtered Software Access Logs
  const filteredSoftwareLogs = useMemo(() => {
    const now = new Date();
    const q = softwareFilters.search.trim().toLowerCase();
    return softwareLogs.filter((log) => {
      if (
        !isWithinAuditDateRange(
          log.timestamp,
          softwareFilters.dateRange,
          softwareFilters.customStart,
          softwareFilters.customEnd,
          now
        )
      ) {
        return false;
      }
      if (softwareFilters.user && log.user !== softwareFilters.user) return false;
      if (softwareFilters.role && log.role !== softwareFilters.role) return false;
      if (softwareFilters.action && log.action !== softwareFilters.action) return false;
      if (q) {
        return (
          log.user.toLowerCase().includes(q) ||
          log.role.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q) ||
          log.ipAddress.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [softwareLogs, softwareFilters]);

  // Filtered Clinical Access Logs
  const filteredClinicalLogs = useMemo(() => {
    const now = new Date();
    const q = clinicalFilters.search.trim().toLowerCase();
    return clinicalLogs.filter((log) => {
      if (
        !isWithinAuditDateRange(
          log.timestamp,
          clinicalFilters.dateRange,
          clinicalFilters.customStart,
          clinicalFilters.customEnd,
          now
        )
      ) {
        return false;
      }
      if (clinicalFilters.user && log.user !== clinicalFilters.user) return false;
      if (clinicalFilters.role && log.role !== clinicalFilters.role) return false;
      if (
        clinicalFilters.department &&
        (log.department || '').toLowerCase() !== clinicalFilters.department.toLowerCase()
      ) {
        return false;
      }
      if (
        clinicalFilters.patient &&
        (log.patientId || log.patientDisplay) !== clinicalFilters.patient
      ) {
        return false;
      }
      if (clinicalFilters.action && log.action !== clinicalFilters.action) return false;
      if (q) {
        return (
          log.user.toLowerCase().includes(q) ||
          log.role.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q) ||
          (log.patientDisplay || '').toLowerCase().includes(q) ||
          (log.department || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [clinicalLogs, clinicalFilters]);

  // Keep pagination bounds valid when filters or live records change
  const softwareTotalPages = Math.max(1, Math.ceil(filteredSoftwareLogs.length / PAGE_SIZE));
  const clinicalTotalPages = Math.max(1, Math.ceil(filteredClinicalLogs.length / PAGE_SIZE));

  useEffect(() => {
    setSoftwarePage(1);
  }, [softwareFilters]);

  useEffect(() => {
    setClinicalPage(1);
  }, [clinicalFilters]);

  const safeSoftwarePage = Math.min(softwarePage, softwareTotalPages);
  const safeClinicalPage = Math.min(clinicalPage, clinicalTotalPages);

  const activeList = activeCategory === 'software' ? filteredSoftwareLogs : filteredClinicalLogs;
  const activeTotalCount = activeCategory === 'software' ? softwareLogs.length : clinicalLogs.length;
  const activeDateRange =
    activeCategory === 'software' ? softwareFilters.dateRange : clinicalFilters.dateRange;
  const currentPage = activeCategory === 'software' ? safeSoftwarePage : safeClinicalPage;
  const totalPages = activeCategory === 'software' ? softwareTotalPages : clinicalTotalPages;
  const setCurrentPage = activeCategory === 'software' ? setSoftwarePage : setClinicalPage;

  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const paginatedRows = activeList.slice(startIdx, startIdx + PAGE_SIZE);
  const pageNumbers = buildPageNumbers(currentPage, totalPages);

  const handleExport = () => {
    exportAuditLogsCsv(activeCategory, activeList, settings);
    addAuditLog(
      'Record Export',
      `Exported ${activeList.length} ${
        activeCategory === 'software' ? 'Software Access' : 'Clinical Access'
      } audit log record${activeList.length === 1 ? '' : 's'} to CSV.`
    );
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1440px] mx-auto">
      {/* Page Header */}
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          <ShieldCheck className="w-7 h-7 text-blue-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight leading-tight">
            System Audit Logs
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track and monitor all system and clinical activities performed by users.
          </p>
        </div>
      </div>

      {/* Category Switcher Cards (Software Access Logs | Clinical Access Logs) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => handleSelectCategory('software')}
          className={`text-left rounded-xl px-4 py-3.5 transition-all flex items-center gap-3.5 ${
            activeCategory === 'software'
              ? 'bg-blue-50/60 border-2 border-blue-500 shadow-xs'
              : 'bg-white border border-slate-200 hover:border-slate-300'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              activeCategory === 'software'
                ? 'bg-blue-100/70 text-blue-600'
                : 'bg-slate-100/80 text-slate-600'
            }`}
          >
            <Laptop className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900">Software Access Logs</div>
            <div
              className={`text-xs mt-0.5 truncate ${
                activeCategory === 'software' ? 'text-blue-700 font-medium' : 'text-slate-500'
              }`}
            >
              System usage, logins, role changes and admin actions
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectCategory('clinical')}
          className={`text-left rounded-xl px-4 py-3.5 transition-all flex items-center gap-3.5 ${
            activeCategory === 'clinical'
              ? 'bg-blue-50/60 border-2 border-blue-500 shadow-xs'
              : 'bg-white border border-slate-200 hover:border-slate-300'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              activeCategory === 'clinical'
                ? 'bg-blue-100/70 text-blue-600'
                : 'bg-slate-100/80 text-blue-600'
            }`}
          >
            <Stethoscope className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900">Clinical Access Logs</div>
            <div
              className={`text-xs mt-0.5 truncate ${
                activeCategory === 'clinical' ? 'text-blue-700 font-medium' : 'text-slate-500'
              }`}
            >
              Patient record access, clinical updates and care activities
            </div>
          </div>
        </button>
      </div>

      {/* Independent Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs space-y-2.5">
        {activeCategory === 'software' ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Date Range */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[148px]">
              <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Date Range
                </div>
                <SearchableSelect
                  value={softwareFilters.dateRange}
                  onChange={(val) =>
                    setSoftwareFilters((prev) => ({ ...prev, dateRange: val as AuditDatePreset }))
                  }
                  options={AUDIT_DATE_OPTIONS}
                  ariaLabel="Software Date Range"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* User */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[148px]">
              <User className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  User
                </div>
                <SearchableSelect
                  value={softwareFilters.user}
                  onChange={(val) => setSoftwareFilters((prev) => ({ ...prev, user: val }))}
                  options={softwareUserOptions}
                  placeholder="All Users"
                  ariaLabel="Software User Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Role */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[148px]">
              <Layers className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Role
                </div>
                <SearchableSelect
                  value={softwareFilters.role}
                  onChange={(val) => setSoftwareFilters((prev) => ({ ...prev, role: val }))}
                  options={softwareRoleOptions}
                  placeholder="All Roles"
                  ariaLabel="Software Role Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Action Type */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[158px]">
              <Tag className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Action Type
                </div>
                <SearchableSelect
                  value={softwareFilters.action}
                  onChange={(val) => setSoftwareFilters((prev) => ({ ...prev, action: val }))}
                  options={softwareActionOptions}
                  placeholder="All Actions"
                  ariaLabel="Software Action Type Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={softwareFilters.search}
                onChange={(e) =>
                  setSoftwareFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder="Search logs (user, action, details...)"
                className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-lg outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            {/* Export Button */}
            <button
              type="button"
              onClick={handleExport}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[136px]">
              <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Date Range
                </div>
                <SearchableSelect
                  value={clinicalFilters.dateRange}
                  onChange={(val) =>
                    setClinicalFilters((prev) => ({ ...prev, dateRange: val as AuditDatePreset }))
                  }
                  options={AUDIT_DATE_OPTIONS}
                  ariaLabel="Clinical Date Range"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* User */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[132px]">
              <User className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  User
                </div>
                <SearchableSelect
                  value={clinicalFilters.user}
                  onChange={(val) => setClinicalFilters((prev) => ({ ...prev, user: val }))}
                  options={clinicalUserOptions}
                  placeholder="All Users"
                  ariaLabel="Clinical User Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Role */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[126px]">
              <Layers className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Role
                </div>
                <SearchableSelect
                  value={clinicalFilters.role}
                  onChange={(val) => setClinicalFilters((prev) => ({ ...prev, role: val }))}
                  options={clinicalRoleOptions}
                  placeholder="All Roles"
                  ariaLabel="Clinical Role Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Department */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[146px]">
              <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Department
                </div>
                <SearchableSelect
                  value={clinicalFilters.department}
                  onChange={(val) => setClinicalFilters((prev) => ({ ...prev, department: val }))}
                  options={clinicalDeptOptions}
                  placeholder="All Departments"
                  ariaLabel="Clinical Department Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Patient */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[144px]">
              <User className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Patient
                </div>
                <SearchableSelect
                  value={clinicalFilters.patient}
                  onChange={(val) => setClinicalFilters((prev) => ({ ...prev, patient: val }))}
                  options={clinicalPatientOptions}
                  placeholder="All Patients"
                  ariaLabel="Clinical Patient Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Action Type */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-[152px]">
              <Tag className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-0.5">
                  Action Type
                </div>
                <SearchableSelect
                  value={clinicalFilters.action}
                  onChange={(val) => setClinicalFilters((prev) => ({ ...prev, action: val }))}
                  options={clinicalActionOptions}
                  placeholder="All Clinical Actions"
                  ariaLabel="Clinical Action Type Filter"
                  className="w-full text-xs font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Search Clinical Logs */}
            <div className="relative flex-1 min-w-[170px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={clinicalFilters.search}
                onChange={(e) =>
                  setClinicalFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder="Search clinical logs..."
                className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-lg outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            {/* Export Button */}
            <button
              type="button"
              onClick={handleExport}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        )}

        {/* Custom Range Picker when Custom Range selected */}
        {activeDateRange === 'custom' && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-600">Custom Range:</span>
            <label className="inline-flex items-center gap-1.5 text-slate-600">
              <span>From</span>
              <input
                type="date"
                value={
                  activeCategory === 'software'
                    ? softwareFilters.customStart
                    : clinicalFilters.customStart
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (activeCategory === 'software') {
                    setSoftwareFilters((prev) => ({ ...prev, customStart: val }));
                  } else {
                    setClinicalFilters((prev) => ({ ...prev, customStart: val }));
                  }
                }}
                className="px-2 py-1 border border-slate-200 rounded-md text-xs text-slate-800 bg-slate-50"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-600">
              <span>To</span>
              <input
                type="date"
                value={
                  activeCategory === 'software'
                    ? softwareFilters.customEnd
                    : clinicalFilters.customEnd
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (activeCategory === 'software') {
                    setSoftwareFilters((prev) => ({ ...prev, customEnd: val }));
                  } else {
                    setClinicalFilters((prev) => ({ ...prev, customEnd: val }));
                  }
                }}
                className="px-2 py-1 border border-slate-200 rounded-md text-xs text-slate-800 bg-slate-50"
              />
            </label>
          </div>
        )}

        {/* Helpful notice when date filter yields 0 logs while historical logs exist */}
        {activeDateRange !== 'all' && activeList.length === 0 && activeTotalCount > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>
                No logs match the selected date range.{' '}
                <strong className="tabular-nums">{activeTotalCount}</strong> record
                {activeTotalCount === 1 ? '' : 's'} exist across All Time.
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                if (activeCategory === 'software') {
                  setSoftwareFilters((prev) => ({ ...prev, dateRange: 'all' }));
                } else {
                  setClinicalFilters((prev) => ({ ...prev, dateRange: 'all' }));
                }
              }}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline whitespace-nowrap"
            >
              Switch to All Time
            </button>
          </div>
        )}
      </div>

      {/* Main Audit Logs Table Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Card Header */}
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            {activeCategory === 'software' ? (
              <Laptop className="w-5 h-5 text-blue-600 shrink-0" />
            ) : (
              <Stethoscope className="w-5 h-5 text-blue-600 shrink-0" />
            )}
            <h2 className="text-base font-bold text-slate-900 tabular-nums">
              {activeCategory === 'software'
                ? `Software Access Logs (${filteredSoftwareLogs.length})`
                : `Clinical Access Logs (${filteredClinicalLogs.length})`}
            </h2>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {activeCategory === 'software'
                ? 'Tracks system access and administrative activities.'
                : 'Tracks patient record access and clinical activities (view, add, update, perform).'}
            </span>
          </div>
        </div>

        {/* Table Body */}
        <div className="overflow-x-auto">
          {activeCategory === 'software' ? (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/90 text-slate-600 font-semibold border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">User</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Role</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Action</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">IP Address</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedRows.length > 0 ? (
                  paginatedRows.map((log, idx) => {
                    const actionMeta = getSoftwareActionMeta(log.action);
                    const ActionIcon = actionMeta.icon;
                    return (
                      <tr key={`${log.id}-${idx}`} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                          {log.timeDisplay}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-slate-200/80 text-slate-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {getInitial(log.user)}
                            </span>
                            <span className="font-semibold text-slate-900">{log.user}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${getRoleBadgeClass(
                              log.role
                            )}`}
                          >
                            {log.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${actionMeta.colorClass}`}
                          >
                            <ActionIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{log.action}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                          {log.ipAddress}
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-md">
                          {log.details || '—'}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 text-xs">
                      No software access logs match your current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/90 text-slate-600 font-semibold border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">User</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Role</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Patient</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Action / Clinical Activity</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Department</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedRows.length > 0 ? (
                  paginatedRows.map((log, idx) => {
                    const actionMeta = getClinicalActionMeta(log.action);
                    const ActionIcon = actionMeta.icon;
                    return (
                      <tr key={`${log.id}-${idx}`} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                          {log.timeDisplay}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-slate-200/80 text-slate-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {getInitial(log.user)}
                            </span>
                            <span className="font-semibold text-slate-900">{log.user}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${getRoleBadgeClass(
                              log.role
                            )}`}
                          >
                            {log.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                          {log.patientDisplay || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${actionMeta.colorClass}`}
                          >
                            <ActionIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{log.action}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {log.department || '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-md">
                          {log.details || '—'}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                      No clinical access logs match your current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer Pagination Bar */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="text-xs text-slate-500 tabular-nums">
            {activeList.length === 0
              ? 'Showing 0 logs'
              : `Showing ${startIdx + 1} – ${Math.min(startIdx + PAGE_SIZE, activeList.length)} of ${activeList.length} logs`}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {pageNumbers.map((item, i) =>
              item === 'ellipsis' ? (
                <span
                  key={`el-${i}`}
                  className="px-2 text-xs text-slate-400 select-none"
                >
                  ...
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCurrentPage(item)}
                  className={`min-w-8 h-8 px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    item === currentPage
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
