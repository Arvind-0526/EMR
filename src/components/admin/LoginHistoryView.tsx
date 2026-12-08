import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Laptop,
  List,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../store/authContext';
import { useAdmin } from '../../store/adminContext';
import { isAdminPortalRole } from '../../types/auth';
import {
  ActiveSessionsSummary,
  AuthSessionRecord,
  LoginHistoryRecord,
} from '../../types/admin';
import * as api from '../../services/api';
import {
  SessionDateRangePreset,
  buildLocalActiveSessions,
  buildLocalLoginHistory,
  formatDurationCompact,
  formatRelativeActivity,
  formatSessionDateTime,
  matchesSessionDateRange,
} from './sessionUtils';

type ActiveTab = 'history' | 'active';

const PAGE_SIZE = 10;

const DATE_RANGE_OPTIONS: { value: SessionDateRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

function getRoleBadgeClasses(role: string): string {
  const normalized = (role || '').trim().toLowerCase();
  if (normalized === 'business admin' || normalized === 'admin') {
    return 'bg-blue-50 text-blue-700 border border-blue-200/80';
  }
  if (normalized === 'business manager') {
    return 'bg-indigo-50 text-indigo-700 border border-indigo-200/80';
  }
  if (normalized === 'front desk') {
    return 'bg-sky-50 text-sky-700 border border-sky-200/80';
  }
  if (normalized === 'nurse') {
    return 'bg-amber-50 text-amber-700 border border-amber-200/80';
  }
  if (normalized === 'doctor') {
    return 'bg-violet-50 text-violet-700 border border-violet-200/80';
  }
  if (normalized === 'pharmacy') {
    return 'bg-emerald-50 text-emerald-700 border border-emerald-200/80';
  }
  if (normalized === 'laboratory') {
    return 'bg-teal-50 text-teal-700 border border-teal-200/80';
  }
  return 'bg-slate-100 text-slate-700 border border-slate-200';
}

function getAvatarClasses(name: string, role: string): string {
  const normalized = (role || '').trim().toLowerCase();
  if (normalized.includes('admin')) return 'bg-blue-100 text-blue-700';
  if (normalized.includes('front')) return 'bg-purple-100 text-purple-700';
  if (normalized.includes('nurse')) return 'bg-amber-100 text-amber-700';
  if (normalized.includes('doctor')) return 'bg-indigo-100 text-indigo-700';
  if (normalized.includes('pharmacy')) return 'bg-emerald-100 text-emerald-700';
  const code = (name || 'U').charCodeAt(0) % 4;
  const palette = [
    'bg-blue-100 text-blue-700',
    'bg-violet-100 text-violet-700',
    'bg-amber-100 text-amber-700',
    'bg-emerald-100 text-emerald-700',
  ];
  return palette[code];
}

const DeviceOsIcon: React.FC<{ os: string; deviceType: string; detailed?: boolean }> = ({
  os,
  deviceType,
  detailed = false,
}) => {
  const lowerOs = (os || '').toLowerCase();
  const isMobile =
    (deviceType || '').toLowerCase().includes('mobile') ||
    lowerOs.includes('android') ||
    lowerOs.includes('ios') ||
    lowerOs.includes('ipados');

  if (isMobile) {
    return <Smartphone className={detailed ? 'w-5 h-5 text-slate-700 shrink-0' : 'w-4 h-4 text-slate-600 shrink-0'} />;
  }
  if (detailed && lowerOs.includes('windows')) {
    return (
      <svg
        viewBox="0 0 24 24"
        className="w-5 h-5 text-blue-600 shrink-0 fill-current"
        aria-hidden="true"
      >
        <path d="M3 5.55 10.35 4.5v7.1H3V5.55Zm8.4-1.2L21 3v8.6h-9.6V4.35ZM3 12.6h7.35v7.05L3 18.6v-6Zm8.4 0H21V21l-9.6-1.35V12.6Z" />
      </svg>
    );
  }
  if (lowerOs.includes('mac')) {
    return <Laptop className={detailed ? 'w-5 h-5 text-slate-700 shrink-0' : 'w-4 h-4 text-slate-600 shrink-0'} />;
  }
  return <Monitor className={detailed ? 'w-5 h-5 text-slate-700 shrink-0' : 'w-4 h-4 text-slate-600 shrink-0'} />;
};

export const LoginHistoryView: React.FC = () => {
  const { currentUser, currentSessionId, revokeSessionById, revokeAllSessions } = useAuth();
  const { loginEvents } = useAdmin();

  const canManageSessions = isAdminPortalRole(currentUser?.role);
  const hospitalId = currentUser?.hospitalId || 'HOSP-001';
  const useBackendMode = Boolean(api.API_BASE_URL && api.hasApiSessionToken());

  const [activeTab, setActiveTab] = useState<ActiveTab>('history');

  // Search & Date Filters for Login History
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState<SessionDateRangePreset>('7d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [page, setPage] = useState(1);

  // Live clock tick so durations and relative activity refresh smoothly
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [localRefreshTick, setLocalRefreshTick] = useState(0);

  // Backend data states
  const [backendActiveSessions, setBackendActiveSessions] = useState<AuthSessionRecord[] | null>(null);
  const [backendSummary, setBackendSummary] = useState<ActiveSessionsSummary | null>(null);
  const [backendHistory, setBackendHistory] = useState<{
    records: LoginHistoryRecord[];
    total: number;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Confirmation Modals
  const [sessionToRevoke, setSessionToRevoke] = useState<{
    id: string;
    userName: string;
    role: string;
    deviceOs: string;
    browser: string;
    ipAddress: string;
    isCurrentSession: boolean;
  } | null>(null);
  const [isRevokeAllModalOpen, setIsRevokeAllModalOpen] = useState(false);
  const [revokeAllIncludeCurrent, setRevokeAllIncludeCurrent] = useState(false);
  const [isProcessingAction, setIsProcessingAction] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1);
  }, [searchTerm, dateRange, customStart, customEnd]);

  // Fetch from PHP backend when connected with a live session token
  const fetchBackendData = useCallback(
    async (silent = false) => {
      if (!useBackendMode) {
        setLocalRefreshTick((t) => t + 1);
        setNowMs(Date.now());
        return;
      }

      if (!silent) setIsLoading(true);
      setErrorMessage(null);
      try {
        const [activeRes, historyRes] = await Promise.all([
          api.apiGetActiveSessions(),
          api.apiGetSessionHistory({
            search: searchTerm.trim(),
            dateRange,
            startDate: dateRange === 'custom' ? customStart : undefined,
            endDate: dateRange === 'custom' ? customEnd : undefined,
            page,
            pageSize: PAGE_SIZE,
          }),
        ]);

        if (activeRes?.success) {
          setBackendActiveSessions(activeRes.sessions || []);
          setBackendSummary(
            activeRes.summary || {
              activeSessions: (activeRes.sessions || []).length,
              uniqueUsers: 0,
              devices: 0,
            }
          );
        } else if (activeRes?.error) {
          setErrorMessage(activeRes.error);
        }

        if (historyRes?.success) {
          setBackendHistory({
            records: historyRes.records || [],
            total: Number(historyRes.total ?? (historyRes.records || []).length),
          });
        } else if (historyRes?.error && !activeRes?.error) {
          setErrorMessage(historyRes.error);
        }
      } catch (err: any) {
        setErrorMessage(err?.message || 'Unable to load session data from server.');
      } finally {
        setIsLoading(false);
        setNowMs(Date.now());
      }
    },
    [useBackendMode, searchTerm, dateRange, customStart, customEnd, page]
  );

  // Initial load & filter-triggered fetch
  useEffect(() => {
    if (!canManageSessions) return;
    fetchBackendData(false);
  }, [canManageSessions, fetchBackendData]);

  // Periodic live auto-refresh (15s) + cross-tab storage/custom event listener
  useEffect(() => {
    if (!canManageSessions) return;
    const refreshTimer = window.setInterval(() => {
      fetchBackendData(true);
    }, 15_000);

    const handleSessionChange = () => {
      setLocalRefreshTick((t) => t + 1);
      setNowMs(Date.now());
      if (useBackendMode) {
        fetchBackendData(true);
      }
    };

    window.addEventListener('pulse-emr-sessions-updated', handleSessionChange);
    window.addEventListener('storage', handleSessionChange);

    return () => {
      window.clearInterval(refreshTimer);
      window.removeEventListener('pulse-emr-sessions-updated', handleSessionChange);
      window.removeEventListener('storage', handleSessionChange);
    };
  }, [canManageSessions, useBackendMode, fetchBackendData]);

  // Local standalone fallback dataset (100% real runtime records, zero dummy data)
  const localActiveBundle = useMemo(() => {
    void localRefreshTick;
    return buildLocalActiveSessions(hospitalId, currentSessionId, nowMs);
  }, [hospitalId, currentSessionId, nowMs, localRefreshTick]);

  const localAllHistory = useMemo(() => {
    void localRefreshTick;
    return buildLocalLoginHistory(hospitalId, loginEvents, currentSessionId, nowMs);
  }, [hospitalId, loginEvents, currentSessionId, nowMs, localRefreshTick]);

  const localFilteredHistory = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return localAllHistory.filter((rec) => {
      if (!matchesSessionDateRange(rec.loginTime, dateRange, customStart, customEnd)) {
        return false;
      }
      if (!q) return true;
      return (
        rec.userName.toLowerCase().includes(q) ||
        rec.username.toLowerCase().includes(q) ||
        rec.role.toLowerCase().includes(q) ||
        rec.ipAddress.toLowerCase().includes(q) ||
        `${rec.deviceOs} ${rec.browser}`.toLowerCase().includes(q)
      );
    });
  }, [localAllHistory, searchTerm, dateRange, customStart, customEnd]);

  // Unified data consumed by the UI
  const activeSessions: AuthSessionRecord[] =
    useBackendMode && backendActiveSessions !== null
      ? backendActiveSessions
      : localActiveBundle.sessions;

  const activeSummary: ActiveSessionsSummary =
    useBackendMode && backendSummary !== null
      ? backendSummary
      : localActiveBundle.summary;

  const totalHistoryRecords =
    useBackendMode && backendHistory !== null
      ? backendHistory.total
      : localFilteredHistory.length;

  const totalPages = Math.max(1, Math.ceil(totalHistoryRecords / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedHistory: LoginHistoryRecord[] = useMemo(() => {
    if (useBackendMode && backendHistory !== null) {
      return backendHistory.records;
    }
    const startIdx = (safePage - 1) * PAGE_SIZE;
    return localFilteredHistory.slice(startIdx, startIdx + PAGE_SIZE);
  }, [useBackendMode, backendHistory, localFilteredHistory, safePage]);

  const otherActiveSessionsCount = useMemo(
    () => activeSessions.filter((s) => !s.isCurrentSession).length,
    [activeSessions]
  );

  // Handlers
  const handleConfirmSingleRevoke = async () => {
    if (!sessionToRevoke || isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const res = await revokeSessionById(sessionToRevoke.id);
      if (res.success) {
        const targetLabel = sessionToRevoke.userName;
        setSessionToRevoke(null);
        if (!res.revokedCurrent) {
          showToast('success', `Active session for ${targetLabel} has been terminated.`);
          await fetchBackendData(true);
        }
      } else {
        showToast('error', res.error || 'Could not terminate the selected session.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'An error occurred while terminating the session.');
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleConfirmRevokeAll = async () => {
    if (isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const res = await revokeAllSessions(revokeAllIncludeCurrent);
      if (res.success) {
        setIsRevokeAllModalOpen(false);
        if (!res.revokedCurrent) {
          const count = res.revokedCount ?? 0;
          showToast(
            'success',
            count > 0
              ? `Terminated ${count} active session${count === 1 ? '' : 's'} across other devices.`
              : 'No other active sessions needed to be terminated.'
          );
          await fetchBackendData(true);
        }
      } else {
        showToast('error', res.error || 'Could not terminate active sessions.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'An error occurred while terminating sessions.');
    } finally {
      setIsProcessingAction(false);
    }
  };

  // Pagination page numbers helper
  const paginationItems = useMemo(() => {
    const pages: (number | 'ellipsis')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push('ellipsis');
      const start = Math.max(2, safePage - 1);
      const end = Math.min(totalPages - 1, safePage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (safePage < totalPages - 2) pages.push('ellipsis');
      pages.push(totalPages);
    }
    return pages;
  }, [totalPages, safePage]);

  if (!canManageSessions) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center shadow-2xs">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900">Restricted Access</h2>
          <p className="text-sm text-slate-500 mt-1">
            Only Business Admins and Business Managers can inspect hospital login history and manage active sessions.
          </p>
        </div>
      </div>
    );
  }

  const showingFrom = totalHistoryRecords === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const showingTo = Math.min(safePage * PAGE_SIZE, totalHistoryRecords);

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Lock className="w-6 h-6 text-blue-600 shrink-0" />
            <span>Login History &amp; Session Management</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            View detailed login sessions, device information, and manage active sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchBackendData(false)}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-60"
          title="Refresh session records"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Feedback Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm shadow-2xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="font-medium">{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-0.5 rounded hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error State Banner */}
      {errorMessage && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-800 text-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchBackendData(false)}
            className="px-3 py-1 text-xs font-semibold bg-white text-red-700 border border-red-300 rounded-lg hover:bg-red-100 transition-colors self-start sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}

      {/* Navigation Tabs + Global Bulk Action (aligned right on Login History tab) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-2xs self-start">
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <List className="w-4 h-4" />
            <span>Login History</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'active'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Monitor className="w-4 h-4" />
            <span>Active Sessions ({activeSummary.activeSessions})</span>
          </button>
        </div>

        {activeTab === 'history' && (
          <button
            type="button"
            disabled={activeSummary.activeSessions === 0}
            onClick={() => {
              setRevokeAllIncludeCurrent(otherActiveSessionsCount === 0);
              setIsRevokeAllModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-red-600 bg-white border border-red-300 rounded-xl hover:bg-red-50 hover:border-red-400 transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed self-start sm:self-auto"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out from All Devices</span>
          </button>
        )}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: LOGIN HISTORY                                                 */}
      {/* ==================================================================== */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {/* Search & Date Range Filter Bar */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by user, role or IP address..."
                className="w-full pl-10 pr-8 py-2 text-sm text-slate-800 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="login-history-date-range"
                className="text-sm font-medium text-slate-500 whitespace-nowrap"
              >
                Date Range:
              </label>
              <select
                id="login-history-date-range"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as SessionDateRangePreset)}
                className="px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 cursor-pointer"
              >
                {DATE_RANGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {dateRange === 'custom' && (
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    aria-label="Start date"
                    className="px-2.5 py-1.5 text-sm text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    aria-label="End date"
                    className="px-2.5 py-1.5 text-sm text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Login History Table Card */}
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    <th className="px-4 py-3.5 whitespace-nowrap">Login Time</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Logout Time</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">User</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Role</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">IP Address</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Device &amp; Browser</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Location</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Session Duration</th>
                    <th className="px-4 py-3.5 whitespace-nowrap text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {isLoading && paginatedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                          <span>Loading login history...</span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedHistory.length > 0 ? (
                    paginatedHistory.map((row) => {
                      const isActive = row.status === 'ACTIVE';
                      const isFailed = row.status === 'FAILED';
                      const isLocked = row.status === 'LOCKED';
                      const isRevoked = row.status === 'REVOKED';
                      const isExpired = row.status === 'EXPIRED';

                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          {/* Login Time */}
                          <td className="px-4 py-4 text-slate-800 font-medium whitespace-nowrap tabular-nums">
                            {formatSessionDateTime(row.loginTime)}
                          </td>

                          {/* Logout Time / Status */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            {isActive ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-xs border border-emerald-200/70">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Active
                              </span>
                            ) : isFailed || isLocked ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold text-xs border border-red-200/80">
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                  {isLocked ? 'Account Locked' : 'Failed Login'}
                                </span>
                                {row.failureReason && (
                                  <div className="text-[11px] text-slate-500 max-w-[180px] truncate" title={row.failureReason}>
                                    {row.failureReason}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <div className="text-slate-700 tabular-nums">
                                  {row.logoutTime ? formatSessionDateTime(row.logoutTime) : '—'}
                                </div>
                                {(isRevoked || isExpired) && (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      isRevoked
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                                    }`}
                                  >
                                    {isRevoked ? 'Session Revoked' : 'Timed Out'}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* User */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900">{row.userName}</span>
                              {row.isCurrentSession && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/70">
                                  You
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Role */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${getRoleBadgeClasses(
                                row.role
                              )}`}
                            >
                              {row.role}
                            </span>
                          </td>

                          {/* IP Address */}
                          <td className="px-4 py-4 text-slate-700 font-medium whitespace-nowrap tabular-nums">
                            {row.ipAddress}
                          </td>

                          {/* Device & Browser */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2 text-slate-800">
                              <DeviceOsIcon os={row.deviceOs} deviceType={row.deviceType} />
                              <span className="font-medium">
                                {row.deviceOs} · {row.browser}
                              </span>
                            </div>
                          </td>

                          {/* Location */}
                          <td className="px-4 py-4 text-slate-700 font-medium whitespace-nowrap">
                            {row.locationNetwork}
                          </td>

                          {/* Session Duration */}
                          <td className="px-4 py-4 text-slate-800 font-semibold whitespace-nowrap tabular-nums">
                            {isFailed || isLocked
                              ? '—'
                              : formatDurationCompact(
                                  row.loginTime,
                                  isActive ? null : row.logoutTime,
                                  isActive ? null : row.durationSeconds,
                                  nowMs
                                )}
                          </td>

                          {/* Action */}
                          <td className="px-4 py-4 whitespace-nowrap text-center">
                            {isActive ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setSessionToRevoke({
                                    id: row.id,
                                    userName: row.userName,
                                    role: row.role,
                                    deviceOs: row.deviceOs,
                                    browser: row.browser,
                                    ipAddress: row.ipAddress,
                                    isCurrentSession: row.isCurrentSession,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-300 rounded-lg hover:bg-red-50 hover:border-red-400 transition-colors"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Log Out</span>
                              </button>
                            ) : (
                              <span className="text-slate-400 font-medium">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center">
                        <div className="flex flex-col items-center justify-center gap-2 text-slate-500">
                          <Lock className="w-8 h-8 text-slate-300" />
                          <p className="text-sm font-medium text-slate-700">
                            No login history records match your current filter.
                          </p>
                          <p className="text-xs text-slate-400">
                            {searchTerm
                              ? 'Try clearing or adjusting your search query.'
                              : 'Sessions are recorded automatically whenever hospital staff sign in.'}
                          </p>
                          {!useBackendMode && dateRange !== 'all' && localAllHistory.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDateRange('all')}
                              className="mt-1 px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                            >
                              Switch to All Time ({localAllHistory.length} records)
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {totalHistoryRecords > 0 && (
              <div className="px-4 py-3.5 border-t border-slate-100 bg-slate-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-500 font-medium">
                  Showing <span className="text-slate-800 font-semibold">{showingFrom}</span> –{' '}
                  <span className="text-slate-800 font-semibold">{showingTo}</span> of{' '}
                  <span className="text-slate-800 font-semibold">{totalHistoryRecords}</span> records
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    {paginationItems.map((item, idx) =>
                      item === 'ellipsis' ? (
                        <span key={`e-${idx}`} className="px-2 text-xs text-slate-400">
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setPage(item)}
                          className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold transition-colors ${
                            item === safePage
                              ? 'bg-blue-600 text-white shadow-2xs'
                              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: ACTIVE SESSIONS                                               */}
      {/* ==================================================================== */}
      {activeTab === 'active' && (
        <div className="space-y-5">
          {/* Summary KPI Container + Log Out from All Devices Button */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
              {/* Active Sessions KPI */}
              <div className="flex items-center gap-4 px-5 py-4 rounded-xl bg-emerald-50/75 border border-emerald-100/90">
                <div className="w-12 h-12 rounded-xl bg-emerald-100/90 text-emerald-600 flex items-center justify-center shrink-0">
                  <Monitor className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-slate-900 leading-tight tabular-nums">
                    {activeSummary.activeSessions}
                  </div>
                  <div className="text-sm font-medium text-slate-600 mt-0.5">Active Sessions</div>
                </div>
              </div>

              {/* Unique Users KPI */}
              <div className="flex items-center gap-4 px-5 py-4 rounded-xl bg-blue-50/75 border border-blue-100/90">
                <div className="w-12 h-12 rounded-xl bg-blue-100/90 text-blue-600 flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-slate-900 leading-tight tabular-nums">
                    {activeSummary.uniqueUsers}
                  </div>
                  <div className="text-sm font-medium text-slate-600 mt-0.5">Unique Users</div>
                </div>
              </div>

              {/* Devices KPI */}
              <div className="flex items-center gap-4 px-5 py-4 rounded-xl bg-violet-50/75 border border-violet-100/90">
                <div className="w-12 h-12 rounded-xl bg-violet-100/90 text-violet-600 flex items-center justify-center shrink-0">
                  <Laptop className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-slate-900 leading-tight tabular-nums">
                    {activeSummary.devices}
                  </div>
                  <div className="text-sm font-medium text-slate-600 mt-0.5">Devices</div>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={activeSummary.activeSessions === 0}
              onClick={() => {
                setRevokeAllIncludeCurrent(otherActiveSessionsCount === 0);
                setIsRevokeAllModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-red-600 bg-white border border-red-300 rounded-xl hover:bg-red-50 hover:border-red-400 transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed shrink-0 self-start xl:self-center"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out from All Devices</span>
            </button>
          </div>

          {/* Active Sessions Table Card */}
          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2.5">
                <Monitor className="w-5 h-5 text-blue-600" />
                <span>Active Sessions</span>
              </h2>
              <span className="text-xs text-slate-500 font-medium">
                Live updates every 15s
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    <th className="px-5 py-3.5 whitespace-nowrap">User</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Role</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Device &amp; Browser</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">IP Address</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Location / Network</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Login Time</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Duration</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">Last Activity</th>
                    <th className="px-5 py-3.5 whitespace-nowrap text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {isLoading && activeSessions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-5 py-12 text-center text-slate-500">
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                          <span>Loading active sessions...</span>
                        </div>
                      </td>
                    </tr>
                  ) : activeSessions.length > 0 ? (
                    activeSessions.map((sess) => {
                      const initial = (sess.userName || sess.username || 'U').trim().charAt(0).toUpperCase();
                      return (
                        <tr
                          key={sess.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          {/* User with Avatar */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${getAvatarClasses(
                                  sess.userName,
                                  sess.role
                                )}`}
                              >
                                {initial}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-900">
                                    {sess.userName}
                                  </span>
                                  {sess.isCurrentSession && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/70">
                                      Current
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Role */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${getRoleBadgeClasses(
                                sess.role
                              )}`}
                            >
                              {sess.role}
                            </span>
                          </td>

                          {/* Device & Browser (2-line format matching reference UI) */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <DeviceOsIcon os={sess.deviceOs} deviceType={sess.deviceType} detailed />
                              <div>
                                <div className="font-semibold text-slate-900 leading-snug">
                                  {sess.deviceOs} · {sess.browser}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {sess.deviceType}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* IP Address */}
                          <td className="px-4 py-4 text-slate-800 font-medium whitespace-nowrap tabular-nums">
                            {sess.ipAddress}
                          </td>

                          {/* Location / Network */}
                          <td className="px-4 py-4 text-slate-800 font-medium whitespace-nowrap">
                            {sess.locationNetwork}
                          </td>

                          {/* Login Time */}
                          <td className="px-4 py-4 text-slate-800 font-medium whitespace-nowrap tabular-nums">
                            {formatSessionDateTime(sess.loginTime)}
                          </td>

                          {/* Duration Badge */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-xs border border-emerald-200/70 tabular-nums">
                              {formatDurationCompact(sess.loginTime, null, null, nowMs)}
                            </span>
                          </td>

                          {/* Last Activity */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              <span>{formatRelativeActivity(sess.lastActivityAt, nowMs)}</span>
                            </div>
                          </td>

                          {/* Action */}
                          <td className="px-5 py-4 whitespace-nowrap text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setSessionToRevoke({
                                  id: sess.id,
                                  userName: sess.userName,
                                  role: sess.role,
                                  deviceOs: sess.deviceOs,
                                  browser: sess.browser,
                                  ipAddress: sess.ipAddress,
                                  isCurrentSession: Boolean(sess.isCurrentSession),
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-600 bg-white border border-red-300 rounded-lg hover:bg-red-50 hover:border-red-400 transition-colors"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>Log Out</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="px-5 py-12 text-center">
                        <div className="flex flex-col items-center justify-center gap-2 text-slate-500">
                          <Monitor className="w-8 h-8 text-slate-300" />
                          <p className="text-sm font-medium text-slate-700">No active sessions found.</p>
                          <p className="text-xs text-slate-400">
                            Active hospital user sessions will appear here in real time.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: CONFIRM SINGLE SESSION LOGOUT                               */}
      {/* ==================================================================== */}
      {sessionToRevoke && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-session-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                  <LogOut className="w-4.5 h-4.5" />
                </div>
                <h3 id="revoke-session-title" className="text-base font-bold text-slate-900">
                  Terminate Active Session
                </h3>
              </div>
              <button
                type="button"
                disabled={isProcessingAction}
                onClick={() => setSessionToRevoke(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600">
                Are you sure you want to immediately terminate this active session? The user will lose access on this device until they sign in again.
              </p>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">User</span>
                  <span className="font-semibold text-slate-900">
                    {sessionToRevoke.userName} ({sessionToRevoke.role})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Device &amp; Browser</span>
                  <span className="font-medium text-slate-800">
                    {sessionToRevoke.deviceOs} · {sessionToRevoke.browser}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">IP Address</span>
                  <span className="font-mono font-medium text-slate-800">
                    {sessionToRevoke.ipAddress}
                  </span>
                </div>
              </div>

              {sessionToRevoke.isCurrentSession && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    This is your current active session. Confirming will sign you out immediately and redirect you to the login screen.
                  </span>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isProcessingAction}
                onClick={() => setSessionToRevoke(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isProcessingAction}
                onClick={handleConfirmSingleRevoke}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-60"
              >
                {isProcessingAction && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Log Out Session</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: LOG OUT FROM ALL DEVICES (ADMIN SCOPE CHOICE)               */}
      {/* ==================================================================== */}
      {isRevokeAllModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-all-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                  <LogOut className="w-4.5 h-4.5" />
                </div>
                <h3 id="revoke-all-title" className="text-base font-bold text-slate-900">
                  Log Out from All Devices
                </h3>
              </div>
              <button
                type="button"
                disabled={isProcessingAction}
                onClick={() => setIsRevokeAllModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600">
                Choose which active hospital sessions should be terminated immediately:
              </p>

              <div className="space-y-2.5">
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                    !revokeAllIncludeCurrent
                      ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="revoke-all-scope"
                    checked={!revokeAllIncludeCurrent}
                    onChange={() => setRevokeAllIncludeCurrent(false)}
                    className="mt-1 accent-blue-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        All other active sessions (keep mine active)
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {otherActiveSessionsCount} session{otherActiveSessionsCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Signs out every other connected staff member and device while keeping your current session signed in.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                    revokeAllIncludeCurrent
                      ? 'border-red-500 bg-red-50/50 ring-1 ring-red-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="revoke-all-scope"
                    checked={revokeAllIncludeCurrent}
                    onChange={() => setRevokeAllIncludeCurrent(true)}
                    className="mt-1 accent-red-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        All active sessions including mine
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                        {activeSummary.activeSessions} session{activeSummary.activeSessions === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Terminates every active session in the hospital, signs you out immediately, and redirects you to the login page.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isProcessingAction}
                onClick={() => setIsRevokeAllModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  isProcessingAction ||
                  (!revokeAllIncludeCurrent && otherActiveSessionsCount === 0) ||
                  (revokeAllIncludeCurrent && activeSummary.activeSessions === 0)
                }
                onClick={handleConfirmRevokeAll}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessingAction && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {revokeAllIncludeCurrent
                    ? `Log Out All (${activeSummary.activeSessions})`
                    : `Log Out Other Devices (${otherActiveSessionsCount})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
