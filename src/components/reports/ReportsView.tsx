import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useEMR } from '../../store/emrContext';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import { isAdminPortalRole } from '../../types/auth';
import { Patient } from '../../types/emr';
import { SearchableSelect } from '../common/SearchableSelect';
import {
  computeReportsDashboard,
  DateRangePreset,
  ReportFilters,
  formatDurationMinutes,
  toLocalDateKey,
  triggerCsvDownload,
  CsvReportType,
  DepartmentPerformanceRow,
  DoctorPerformanceRow,
  normalizeDeptKey,
  normalizeDoctorKey,
} from './reportsAnalytics';
import { KpiSparkline, DepartmentDonutChart, OccupancyRing } from './ReportsCharts';
import { ReportDrilldownModal, DrilldownPayload } from './ReportDrilldownModal';
import { ExecutivePrintReport } from './ExecutivePrintReport';
import {
  Users,
  Layers,
  CheckCircle2,
  AlertTriangle,
  PieChart,
  Building2,
  Stethoscope,
  BedDouble,
  BarChart3,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Calendar,
  TrendingUp,
  TrendingDown,
  Clock,
  ChevronRight,
  ArrowUpDown,
  ChevronDown,
  Info,
} from 'lucide-react';

type PerformanceTab = 'departments' | 'doctors';
type DeptSortKey = 'name' | 'totalPatients' | 'waiting' | 'completed' | 'completionRate';
type DocSortKey = 'name' | 'totalPatients' | 'waiting' | 'completed' | 'avgConsultationMinutes';

const DATE_PRESET_OPTIONS: { value: DateRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

export const ReportsView: React.FC = () => {
  const {
    patients,
    doctors,
    backendStatus,
    checkBackendStatus,
    setSelectedPatientId,
  } = useEMR();
  const { departments, doctorProfiles, settings, syncWithBackend } = useAdmin();
  const { currentUser, users, effectiveRole, hasPermission, navigate, startRolePreview } = useAuth();

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const sevenDaysAgoKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toLocalDateKey(d);
  }, []);

  // Section 1: Global Filter State (Confirmed default: Today always)
  const [filters, setFilters] = useState<ReportFilters>({
    dateRange: 'today',
    customStart: sevenDaysAgoKey,
    customEnd: todayKey,
    department: '',
    doctor: '',
  });

  // UI & Interactive States
  const [activeTab, setActiveTab] = useState<PerformanceTab>('departments');
  const [deptSort, setDeptSort] = useState<{ key: DeptSortKey; dir: 'asc' | 'desc' }>({
    key: 'totalPatients',
    dir: 'desc',
  });
  const [docSort, setDocSort] = useState<{ key: DocSortKey; dir: 'asc' | 'desc' }>({
    key: 'totalPatients',
    dir: 'desc',
  });
  const [csvMenuOpen, setCsvMenuOpen] = useState(false);
  const [drilldown, setDrilldown] = useState<DrilldownPayload | null>(null);
  const [printPreviewMode, setPrintPreviewMode] = useState<'pdf' | 'print' | null>(null);

  // Controlled Live Refresh State
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isRefreshingRef = useRef(false);
  const csvMenuRef = useRef<HTMLDivElement | null>(null);

  // Close CSV menu on outside click
  useEffect(() => {
    if (!csvMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (csvMenuRef.current && !csvMenuRef.current.contains(e.target as Node)) {
        setCsvMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [csvMenuOpen]);

  // Controlled Live Polling & Manual Refresh (guarded against overlapping calls)
  const handleManualRefresh = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      if (backendStatus === 'connected') {
        await Promise.allSettled([checkBackendStatus(), syncWithBackend()]);
      }
      setLastUpdated(new Date());
    } finally {
      setTimeout(() => {
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      }, 250);
    }
  }, [backendStatus, checkBackendStatus, syncWithBackend]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (isRefreshingRef.current) return;
      if (backendStatus === 'connected') {
        isRefreshingRef.current = true;
        Promise.allSettled([checkBackendStatus(), syncWithBackend()]).finally(() => {
          setLastUpdated(new Date());
          isRefreshingRef.current = false;
        });
      } else {
        setLastUpdated(new Date());
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [backendStatus, checkBackendStatus, syncWithBackend]);

  // Tenant-scoped Doctor accounts from authContext (ensures doctors created in Staff/Doctors Management always appear)
  const activeHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const tenantDoctorUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === 'Doctor' &&
          (u.hospitalId ? u.hospitalId === activeHospitalId : activeHospitalId === 'HOSP-001')
      ),
    [users, activeHospitalId]
  );

  // Immediately refresh timestamp whenever live EMR or Admin records change
  useEffect(() => {
    setLastUpdated(new Date());
  }, [patients, doctors, departments, doctorProfiles, tenantDoctorUsers]);

  // Role-Based Data Scoping (Business Admin / Business Manager see hospital-wide; Doctor sees own scope)
  const isHospitalAdmin = isAdminPortalRole(effectiveRole || currentUser?.role);
  const canViewPii = isHospitalAdmin || hasPermission('PATIENT_VIEW');

  const roleScopedPatients = useMemo(() => {
    if (isHospitalAdmin) return patients;
    if (effectiveRole === 'Doctor' && currentUser?.name) {
      const currentDocKey = normalizeDoctorKey(currentUser.name);
      return patients.filter((p) => normalizeDoctorKey(p.doctor) === currentDocKey);
    }
    if (currentUser?.department && currentUser.department !== 'Executive Operations') {
      const currentDeptKey = normalizeDeptKey(currentUser.department);
      return patients.filter((p) => normalizeDeptKey(p.department) === currentDeptKey);
    }
    return patients;
  }, [patients, isHospitalAdmin, effectiveRole, currentUser]);

  // Dynamic Department Dropdown Options (Zero hardcoded departments)
  const departmentOptions = useMemo(() => {
    const names = new Map<string, string>();
    const addDept = (raw?: string | null) => {
      const clean = (raw || '').trim();
      const key = normalizeDeptKey(clean);
      if (key && key !== 'unassigned' && !names.has(key)) {
        names.set(key, clean);
      }
    };
    departments.forEach((d) => addDept(d.name));
    doctorProfiles.forEach((dp) => addDept(dp.department));
    doctors.forEach((d) => addDept(d.department));
    tenantDoctorUsers.forEach((u) => addDept(u.department));
    roleScopedPatients.forEach((p) => addDept(p.department));
    const sorted = Array.from(names.values()).sort((a, b) => a.localeCompare(b));
    return [
      { value: '', label: 'All Departments' },
      ...sorted.map((name) => ({ value: name, label: name })),
    ];
  }, [departments, doctorProfiles, doctors, tenantDoctorUsers, roleScopedPatients]);

  // Dynamic Doctor Dropdown Options (Scoped to selected Department, deduplicated via normalized keys)
  const doctorOptions = useMemo(() => {
    const docs = new Map<string, { name: string; department: string }>();
    const upsertDoc = (rawName?: string | null, rawDept?: string | null) => {
      const cleanName = (rawName || '').trim();
      const key = normalizeDoctorKey(cleanName);
      if (!key) return;
      const cleanDept = (rawDept || '').trim();
      const existing = docs.get(key);
      if (!existing) {
        docs.set(key, { name: cleanName, department: cleanDept });
      } else if (!existing.department && cleanDept) {
        existing.department = cleanDept;
      }
    };

    doctorProfiles.forEach((dp) => upsertDoc(dp.name, dp.department));
    doctors.forEach((d) => upsertDoc(d.name, d.department));
    tenantDoctorUsers.forEach((u) => upsertDoc(u.name, u.department));
    roleScopedPatients.forEach((p) => upsertDoc(p.doctor, p.department));

    const selectedDeptKey = normalizeDeptKey(filters.department);
    const filteredDocs = Array.from(docs.values())
      .filter((d) => !selectedDeptKey || normalizeDeptKey(d.department) === selectedDeptKey)
      .sort((a, b) => a.name.localeCompare(b.name));

    return [
      { value: '', label: 'All Doctors' },
      ...filteredDocs.map((d) => ({ value: d.name, label: d.name })),
    ];
  }, [doctorProfiles, doctors, tenantDoctorUsers, roleScopedPatients, filters.department]);

  // Reset doctor selection if selected department no longer includes that doctor
  const handleDepartmentChange = (deptValue: string) => {
    setFilters((prev) => {
      let nextDoctor = prev.doctor;
      if (deptValue && prev.doctor) {
        const prevDocKey = normalizeDoctorKey(prev.doctor);
        const match =
          doctorProfiles.find((dp) => normalizeDoctorKey(dp.name) === prevDocKey) ||
          doctors.find((d) => normalizeDoctorKey(d.name) === prevDocKey) ||
          tenantDoctorUsers.find((u) => normalizeDoctorKey(u.name) === prevDocKey);
        if (match && normalizeDeptKey(match.department) !== normalizeDeptKey(deptValue)) {
          nextDoctor = '';
        }
      }
      return { ...prev, department: deptValue, doctor: nextDoctor };
    });
  };

  // Compute All 6 Analytics Sections
  const analytics = useMemo(
    () =>
      computeReportsDashboard({
        patients: roleScopedPatients,
        doctors,
        departments,
        doctorProfiles,
        doctorUsers: tenantDoctorUsers,
        filters,
        now: lastUpdated,
      }),
    [roleScopedPatients, doctors, departments, doctorProfiles, tenantDoctorUsers, filters, lastUpdated]
  );

  // Sorted Department Rows
  const sortedDepartments = useMemo(() => {
    const list = [...analytics.departmentPerformance];
    list.sort((a: DepartmentPerformanceRow, b: DepartmentPerformanceRow) => {
      let cmp = 0;
      if (deptSort.key === 'name') cmp = a.name.localeCompare(b.name);
      else cmp = a[deptSort.key] - b[deptSort.key];
      return deptSort.dir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [analytics.departmentPerformance, deptSort]);

  // Sorted Doctor Rows
  const sortedDoctors = useMemo(() => {
    const list = [...analytics.doctorPerformance];
    list.sort((a: DoctorPerformanceRow, b: DoctorPerformanceRow) => {
      let cmp = 0;
      if (docSort.key === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (docSort.key === 'avgConsultationMinutes') {
        const av = a.avgConsultationMinutes ?? -1;
        const bv = b.avgConsultationMinutes ?? -1;
        cmp = av - bv;
      } else {
        cmp = a[docSort.key] - b[docSort.key];
      }
      return docSort.dir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [analytics.doctorPerformance, docSort]);

  const toggleDeptSort = (key: DeptSortKey) => {
    setDeptSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  };

  const toggleDocSort = (key: DocSortKey) => {
    setDocSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  };

  // Open a patient directly in their active clinical workflow module
  const handleOpenPatientWorkflow = (patient: Patient) => {
    setSelectedPatientId(patient.id);
    setDrilldown(null);

    let targetRoute = '/workflow';
    let targetRole: 'Front Desk' | 'Nurse' | 'Doctor' | 'Pharmacy' | 'Laboratory' = 'Front Desk';

    if (patient.status === 'REGISTERED' || patient.status === 'WAITING_FOR_NURSE') {
      targetRoute = '/nurse/dashboard';
      targetRole = 'Nurse';
    } else if (patient.status === 'TRIAGE_IN_PROGRESS') {
      targetRoute = '/nurse/dashboard';
      targetRole = 'Nurse';
    } else if (patient.status === 'WAITING_FOR_DOCTOR' || patient.status === 'IN_CONSULTATION') {
      targetRoute = '/doctor/dashboard';
      targetRole = 'Doctor';
    } else if (
      patient.status === 'LAB_ORDERED' ||
      patient.status === 'LAB_PROCESSING' ||
      patient.status === 'LAB_COMPLETED'
    ) {
      targetRoute = '/laboratory/dashboard';
      targetRole = 'Laboratory';
    } else if (patient.status === 'PHARMACY_PENDING' || patient.status === 'PHARMACY_READY') {
      targetRoute = '/pharmacy/dashboard';
      targetRole = 'Pharmacy';
    } else {
      targetRoute = '/workflow';
    }

    if (isHospitalAdmin && targetRoute !== '/workflow') {
      startRolePreview(targetRole);
    } else {
      navigate(targetRoute);
    }
  };

  const handleCsvExport = (type: CsvReportType) => {
    setCsvMenuOpen(false);
    triggerCsvDownload(type, analytics, settings, canViewPii);
  };

  const formattedLastUpdated = lastUpdated.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const renderDeltaBadge = (
    delta: { percent: number | null; label: string } | null,
    isUrgentMetric = false
  ) => {
    if (!delta || delta.percent === null) {
      return (
        <span className="text-[11px] text-slate-400">
          {filters.dateRange === 'all' ? 'All recorded visits' : 'No prior period data'}
        </span>
      );
    }
    const isUp = delta.percent > 0;
    const isDown = delta.percent < 0;
    const colorClass = isUrgentMetric
      ? isUp
        ? 'text-red-600'
        : isDown
        ? 'text-emerald-600'
        : 'text-slate-500'
      : isUp
      ? 'text-emerald-600'
      : isDown
      ? 'text-amber-600'
      : 'text-slate-500';

    return (
      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${colorClass} tabular-nums`}>
        {isUp ? (
          <TrendingUp className="w-3 h-3 shrink-0" />
        ) : isDown ? (
          <TrendingDown className="w-3 h-3 shrink-0" />
        ) : null}
        <span>
          {isUp ? `+${delta.percent}%` : `${delta.percent}%`}{' '}
          <span className="text-slate-500 font-normal">{delta.label}</span>
        </span>
      </span>
    );
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1440px] mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Clinical Reports &amp; Analytics
            </h1>
            <span className="text-xs font-medium text-slate-500">
              · Administrative Insight
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Hospital operations, patient flow and performance insights.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-center">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                backendStatus === 'connected' ? 'bg-emerald-500' : 'bg-blue-500'
              }`}
            />
            <span className="font-semibold text-slate-800">Live Data</span>
            <span className="text-slate-300">|</span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              Updated {formattedLastUpdated}
            </span>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="p-2 bg-white border border-slate-200 rounded-lg text-slate-600 hover:text-blue-600 hover:border-blue-300 transition-colors disabled:opacity-50"
            title="Refresh analytics"
            aria-label="Refresh analytics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* SECTION 1: DASHBOARD FILTERS & REPORT ACTIONS */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Dropdown Filters */}
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="w-40">
              <div className="text-[10px] font-medium text-slate-400 mb-0.5 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>Date Range</span>
              </div>
              <SearchableSelect
                value={filters.dateRange}
                onChange={(val) =>
                  setFilters((prev) => ({ ...prev, dateRange: val as DateRangePreset }))
                }
                options={DATE_PRESET_OPTIONS}
                placeholder="Select period..."
                ariaLabel="Date Range Filter"
                className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="w-48">
              <div className="text-[10px] font-medium text-slate-400 mb-0.5">Department</div>
              <SearchableSelect
                value={filters.department}
                onChange={handleDepartmentChange}
                options={departmentOptions}
                placeholder="All Departments"
                ariaLabel="Department Filter"
                className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="w-48">
              <div className="text-[10px] font-medium text-slate-400 mb-0.5">Doctor</div>
              <SearchableSelect
                value={filters.doctor}
                onChange={(val) => setFilters((prev) => ({ ...prev, doctor: val }))}
                options={doctorOptions}
                placeholder="All Doctors"
                ariaLabel="Doctor Filter"
                className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Center: Quick Date Presets */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-100/80 p-1 rounded-lg">
            {DATE_PRESET_OPTIONS.map((opt) => {
              const active = filters.dateRange === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, dateRange: opt.value }))
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Right: Export Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={csvMenuRef}>
              <button
                type="button"
                onClick={() => setCsvMenuOpen((v) => !v)}
                className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {csvMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-30">
                  <button
                    type="button"
                    onClick={() => handleCsvExport('full_census')}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span className="font-medium">Full OPD Census</span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {analytics.filteredPatients.length} rows
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCsvExport('department_performance')}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span className="font-medium">Department Performance</span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {analytics.departmentPerformance.length} rows
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCsvExport('doctor_performance')}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span className="font-medium">Doctor Performance</span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {analytics.doctorPerformance.length} rows
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPrintPreviewMode('pdf')}
              className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setPrintPreviewMode('print')}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Custom Range Date Inputs */}
        {filters.dateRange === 'custom' && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-600">Custom Range:</span>
            <label className="inline-flex items-center gap-1.5 text-slate-600">
              <span>From</span>
              <input
                type="date"
                value={filters.customStart}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, customStart: e.target.value }))
                }
                className="px-2 py-1 border border-slate-200 rounded-md text-xs text-slate-800 bg-slate-50"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-600">
              <span>To</span>
              <input
                type="date"
                value={filters.customEnd}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, customEnd: e.target.value }))
                }
                className="px-2 py-1 border border-slate-200 rounded-md text-xs text-slate-800 bg-slate-50"
              />
            </label>
          </div>
        )}

        {/* Helpful notice when Today has 0 visits but All Time has existing hospital records */}
        {filters.dateRange !== 'all' &&
          analytics.filteredPatients.length === 0 &&
          analytics.allScopedPatients.length > 0 && (
            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  No OPD visits recorded for <strong>{analytics.dateBoundsLabel}</strong>.{' '}
                  <strong className="tabular-nums">{analytics.allScopedPatients.length}</strong>{' '}
                  visit{analytics.allScopedPatients.length === 1 ? '' : 's'} exist across All Time.
                </span>
              </span>
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, dateRange: 'all' }))}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline whitespace-nowrap"
              >
                Switch to All Time
              </button>
            </div>
          )}
      </div>

      {/* SECTION 2: OVERVIEW KPI CARDS (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Total OPD Patients */}
        <button
          type="button"
          onClick={() =>
            setDrilldown({
              title: 'Total OPD Patients',
              subtitle: `${analytics.dateBoundsLabel} · ${filters.department || 'All Departments'}`,
              patients: analytics.filteredPatients,
            })
          }
          className="text-left bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-4 shadow-xs transition-all group"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Total OPD Patients
                </div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {analytics.kpis.totalOpd.toLocaleString()}
                </div>
              </div>
            </div>
            <KpiSparkline values={analytics.kpis.totalSparkline} strokeColor="#2563eb" />
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            {renderDeltaBadge(analytics.kpis.totalOpdDelta)}
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
          </div>
        </button>

        {/* KPI 2: Patients In Pipeline */}
        <button
          type="button"
          onClick={() =>
            setDrilldown({
              title: 'Patients In Pipeline',
              subtitle: 'Patients currently undergoing active OPD workflow',
              patients: analytics.kpis.pipelinePatients,
            })
          }
          className="text-left bg-white border border-slate-200 hover:border-violet-300 rounded-xl p-4 shadow-xs transition-all group"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Patients In Pipeline
                </div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {analytics.kpis.inPipeline.toLocaleString()}
                </div>
              </div>
            </div>
            <KpiSparkline values={analytics.kpis.pipelineSparkline} strokeColor="#7c3aed" />
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            {renderDeltaBadge(analytics.kpis.inPipelineDelta)}
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-violet-600 transition-colors" />
          </div>
        </button>

        {/* KPI 3: Completed Visits */}
        <button
          type="button"
          onClick={() =>
            setDrilldown({
              title: 'Completed Visits',
              subtitle: 'Successfully completed and discharged OPD visits',
              patients: analytics.kpis.completedPatients,
            })
          }
          className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-4 shadow-xs transition-all group"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Completed Visits
                </div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {analytics.kpis.completedVisits.toLocaleString()}
                </div>
              </div>
            </div>
            <KpiSparkline values={analytics.kpis.completedSparkline} strokeColor="#10b981" />
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            {analytics.kpis.completedDelta
              ? renderDeltaBadge(analytics.kpis.completedDelta)
              : (
                <span className="text-[11px] font-medium text-emerald-700 tabular-nums">
                  {analytics.kpis.completedRate.toFixed(1)}% completion rate
                </span>
              )}
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors" />
          </div>
        </button>

        {/* KPI 4: Emergency Patients */}
        <button
          type="button"
          onClick={() =>
            setDrilldown({
              title: 'Emergency Patients',
              subtitle: `${analytics.kpis.emergencyActiveWaiting} currently waiting in active workflow`,
              patients: analytics.kpis.emergencyPatients,
            })
          }
          className={`text-left bg-white border rounded-xl p-4 shadow-xs transition-all group ${
            analytics.kpis.emergencyActiveWaiting > 0
              ? 'border-red-200 hover:border-red-400'
              : 'border-slate-200 hover:border-red-300'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Emergency Patients
                </div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {analytics.kpis.emergencyTotal.toLocaleString()}
                </div>
              </div>
            </div>
            <KpiSparkline values={analytics.kpis.emergencySparkline} strokeColor="#ef4444" />
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            {analytics.kpis.emergencyActiveWaiting > 0 ? (
              <span className="text-[11px] font-semibold text-red-600 tabular-nums">
                {analytics.kpis.emergencyActiveWaiting} active waiting
              </span>
            ) : (
              renderDeltaBadge(analytics.kpis.emergencyDelta, true)
            )}
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-red-600 transition-colors" />
          </div>
        </button>
      </div>

      {/* MIDDLE ROW: SECTION 3 (Patients by Department) & SECTION 4 (Department & Doctor Performance) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* SECTION 3: Patients by Department */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Patients by Department</h2>
            </div>
            <span className="text-[11px] text-slate-400">Click a department to inspect</span>
          </div>

          <div className="flex-1 flex items-center">
            <div className="w-full">
              <DepartmentDonutChart
                slices={analytics.patientsByDepartment}
                totalPatients={analytics.kpis.totalOpd}
                onSelectDepartment={(slice) =>
                  setDrilldown({
                    title: `${slice.name} — Patient Records`,
                    subtitle: `${analytics.dateBoundsLabel} · ${slice.percentage.toFixed(1)}% of total OPD visits`,
                    patients: slice.patients,
                  })
                }
              />
            </div>
          </div>
        </section>

        {/* SECTION 4: Department & Doctor Performance (2 Tabs ONLY) */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Department &amp; Doctor Performance
              </h2>
            </div>

            {/* Two Tabs: Departments | Doctors */}
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('departments')}
                className={`px-3 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  activeTab === 'departments'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Departments</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('doctors')}
                className={`px-3 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  activeTab === 'doctors'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Doctors</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            {activeTab === 'departments' ? (
              sortedDepartments.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No departments configured yet. Add departments in Departments Management to track utilization.
                </div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-y border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleDeptSort('name')}
                          className="inline-flex items-center gap-1 hover:text-slate-900"
                        >
                          <span>Department</span>
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleDeptSort('totalPatients')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                        >
                          <span>Total Patients</span>
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleDeptSort('waiting')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                        >
                          <span>Waiting</span>
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleDeptSort('completed')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                        >
                          <span>Completed</span>
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right w-40">
                        <button
                          type="button"
                          onClick={() => toggleDeptSort('completionRate')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                        >
                          <span>Completion %</span>
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedDepartments.map((dept) => (
                      <tr
                        key={dept.id}
                        onClick={() =>
                          setDrilldown({
                            title: `${dept.name} — Department Patients`,
                            subtitle: `${analytics.dateBoundsLabel} · ${dept.waiting} waiting · ${dept.completed} completed`,
                            patients: dept.patients,
                          })
                        }
                        className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {dept.name}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                          {dept.totalPatients}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                            dept.isHighQueue
                              ? 'text-red-600'
                              : dept.waiting > 0
                              ? 'text-amber-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {dept.waiting}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-800 tabular-nums">
                          {dept.completed}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-bold text-slate-800 tabular-nums">
                              {dept.completionRate.toFixed(1)}%
                            </span>
                            <div className="w-28 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                                style={{ width: `${Math.min(100, dept.completionRate)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : sortedDoctors.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No doctors configured yet. Add physicians in Doctors Management to track doctor performance.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-y border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleDocSort('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        <span>Doctor</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Room</th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleDocSort('totalPatients')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                      >
                        <span>Total</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleDocSort('waiting')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                      >
                        <span>Waiting</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleDocSort('completed')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                      >
                        <span>Completed</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleDocSort('avgConsultationMinutes')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                      >
                        <span>Avg. Consult</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedDoctors.map((doc) => (
                    <tr
                      key={doc.id}
                      onClick={() =>
                        setDrilldown({
                          title: `${doc.name} — Patient Visits`,
                          subtitle: `${doc.department} · Room ${doc.room} · ${analytics.dateBoundsLabel}`,
                          patients: doc.patients,
                        })
                      }
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{doc.name}</div>
                        <div className="text-[10px] text-slate-400">{doc.specialization}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium">{doc.department}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{doc.room}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                        {doc.totalPatients}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                          doc.waiting >= 5
                            ? 'text-red-600'
                            : doc.waiting > 0
                            ? 'text-amber-600'
                            : 'text-slate-500'
                        }`}
                      >
                        {doc.waiting}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                        {doc.completed}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatDurationMinutes(doc.avgConsultationMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {/* BOTTOM ROW: SECTION 5 (Inpatient Overview) & SECTION 6 (Key Insights) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* SECTION 5: Inpatient Overview */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BedDouble className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Inpatient Overview</h2>
            </div>
            <span className="text-[11px] text-slate-400">
              {analytics.inpatientOverview.isConfigured
                ? 'Live Ward & Bed Capacity'
                : 'Inpatient Module Not Configured'}
            </span>
          </div>

          {/* 3 Compact Bed Metric Tiles */}
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <BedDouble className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-slate-900 tabular-nums leading-none">
                  {analytics.inpatientOverview.totalBeds}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 truncate">Total Beds</div>
              </div>
            </div>

            <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                <BedDouble className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-slate-900 tabular-nums leading-none">
                  {analytics.inpatientOverview.occupiedBeds}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 truncate">Occupied Beds</div>
              </div>
            </div>

            <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <BedDouble className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-slate-900 tabular-nums leading-none">
                  {analytics.inpatientOverview.availableBeds}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 truncate">Available Beds</div>
              </div>
            </div>
          </div>

          {/* Bed Occupancy Ring + Truthful Status Panel */}
          <div className="flex flex-col sm:flex-row items-center gap-5 pt-2 border-t border-slate-100">
            <OccupancyRing percentage={analytics.inpatientOverview.occupancyPercentage} />

            <div className="flex-1 bg-slate-50/80 border border-dashed border-slate-200 rounded-lg p-4 text-xs text-slate-600 space-y-1.5">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Awaiting Inpatient Ward &amp; Bed Records</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                This NexeraWe EMR instance currently runs Phase 1 Outpatient (OPD) workflows with no active inpatient bed or admission tables. Zero dummy bed figures are displayed—Total, Occupied, Available, and Occupancy % will populate automatically once Inpatient Management is enabled.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 6: Key Insights */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Key Insights</h2>
            </div>
            <span className="text-[11px] text-slate-400">Live data-backed</span>
          </div>

          {analytics.keyInsights.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 bg-slate-50/70 border border-dashed border-slate-200 rounded-lg">
              <BarChart3 className="w-6 h-6 text-slate-300 mb-2" />
              <div className="text-xs font-semibold text-slate-700">
                No operational insights for this period yet
              </div>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                Insights appear automatically once OPD registrations, queue movements, or completed consultations are recorded in the selected date range.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {analytics.keyInsights.map((insight) => {
                const iconBg =
                  insight.tone === 'emerald'
                    ? 'bg-emerald-50 text-emerald-600'
                    : insight.tone === 'purple'
                    ? 'bg-violet-50 text-violet-600'
                    : insight.tone === 'amber'
                    ? 'bg-amber-50 text-amber-600'
                    : insight.tone === 'red'
                    ? 'bg-red-50 text-red-600'
                    : 'bg-blue-50 text-blue-600';

                const IconComp =
                  insight.icon === 'trend'
                    ? TrendingUp
                    : insight.icon === 'queue'
                    ? Users
                    : insight.icon === 'clock'
                    ? Clock
                    : insight.icon === 'alert'
                    ? AlertTriangle
                    : CheckCircle2;

                return (
                  <button
                    key={insight.id}
                    type="button"
                    onClick={() =>
                      insight.patients &&
                      setDrilldown({
                        title: insight.title,
                        subtitle: insight.description,
                        patients: insight.patients,
                      })
                    }
                    className="w-full text-left p-3 rounded-lg border border-slate-200/80 hover:border-blue-300 hover:bg-slate-50/70 transition-all flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}
                      >
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {insight.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                          {insight.description}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-600 shrink-0 transition-colors" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Patient Drill-Down Modal */}
      <ReportDrilldownModal
        payload={drilldown}
        onClose={() => setDrilldown(null)}
        onOpenPatientWorkflow={handleOpenPatientWorkflow}
        canViewPii={canViewPii}
      />

      {/* Executive PDF & Print Modal */}
      <ExecutivePrintReport
        isOpen={printPreviewMode !== null}
        mode={printPreviewMode || 'print'}
        onClose={() => setPrintPreviewMode(null)}
        data={analytics}
        filters={filters}
        settings={settings}
        generatedBy={`${currentUser?.name || 'Administrator'} (${effectiveRole || currentUser?.role || 'Admin'})`}
      />
    </div>
  );
};
