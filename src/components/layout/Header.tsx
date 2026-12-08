import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { isAdminPortalRole, getRoleDisplayLabel } from '../../types/auth';
import { ProfileModal } from '../auth/ProfileModal';
import { HostingerHostingGuideModal } from '../admin/HostingerHostingGuideModal';
import {
  Activity,
  Search,
  Bell,
  PlayCircle,
  RotateCcw,
  User,
  ChevronDown,
  X,
  Stethoscope,
  ClipboardList,
  Pill,
  FlaskConical,
  ShieldAlert,
  LogOut,
  Key,
  Shuffle,
  Database,
  RefreshCw,
  AlertCircle,
  UserCog,
} from 'lucide-react';

export const Header: React.FC = () => {
  const {
    currentUser,
    effectiveRole,
    effectiveUser,
    previewRole,
    exitRolePreview,
    logout,
    navigate,
    switchRole,
    refreshUsersFromBackend,
  } = useAuth();

  const {
    patients,
    setSelectedPatientId,
    setFocusedAppointmentId,
    setActiveView,
    notifications,
    dueAppointmentAlerts,
    hospitalTimezone,
    markNotificationRead,
    markAllNotificationsRead,
    startDemoJourney,
    resetDemoData,
    addAuditLog,
    backendStatus,
    checkBackendStatus,
  } = useEMR();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isRoleSwitchOpen, setIsRoleSwitchOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'password' | 'switchRole'>('profile');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isHostingGuideOpen, setIsHostingGuideOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleSyncAll = async () => {
    setIsSyncing(true);
    try {
      await checkBackendStatus();
      await refreshUsersFromBackend();
    } finally {
      setIsSyncing(false);
    }
  };

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const roleSwitchRef = useRef<HTMLDivElement>(null);

  const isFrontDeskPortal = effectiveRole === 'Front Desk';
  const unreadCount = notifications.filter((n) => !n.read).length;

  // Filter patients based on search query (Supports Name, Patient ID, Patient Number, Mobile Number, Token)
  const searchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const cleanDigits = q.replace(/[^0-9]/g, '');

    return patients
      .filter((p) => {
        const cleanPhone = (p.phone || '').replace(/[^0-9]/g, '');
        const phoneMatch = cleanDigits.length >= 3 && cleanPhone.includes(cleanDigits);

        return (
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.patientNumber && p.patientNumber.toLowerCase().includes(q)) ||
          p.token.toLowerCase().includes(q) ||
          p.phone.includes(q) ||
          phoneMatch ||
          p.doctor.toLowerCase().includes(q) ||
          p.symptoms.some((s) => s.toLowerCase().includes(q))
        );
      })
      .slice(0, 10);
  }, [patients, searchQuery]);

  // Click outside handlers
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
      if (roleSwitchRef.current && !roleSwitchRef.current.contains(e.target as Node)) {
        setIsRoleSwitchOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleOpenNotificationRecord = (notif: (typeof notifications)[number]) => {
    markNotificationRead(notif.id);
    if (notif.linkPatientId) {
      setSelectedPatientId(notif.linkPatientId);
    }
    if (notif.appointmentId && (effectiveRole === 'Front Desk' || isAdminPortalRole(effectiveRole))) {
      setFocusedAppointmentId(notif.appointmentId);
      navigate('/front-desk/appointments');
      setIsNotifOpen(false);
      return;
    }
    if (notif.linkPatientId) {
      handleOpenPatient(notif.linkPatientId);
    }
    setIsNotifOpen(false);
  };

  const handleOpenPatient = (patId: string) => {
    setSelectedPatientId(patId);
    if (effectiveRole === 'Front Desk') {
      navigate('/front-desk/dashboard');
    } else if (effectiveRole === 'Nurse') {
      navigate('/nurse/dashboard');
    } else if (effectiveRole === 'Doctor') {
      navigate('/doctor/dashboard');
    } else if (effectiveRole === 'Pharmacy') {
      navigate('/pharmacy/dashboard');
    } else if (effectiveRole === 'Laboratory') {
      navigate('/laboratory/dashboard');
    } else {
      navigate('/doctor/dashboard');
    }
    setIsSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <>
      {/* Impersonation / Demo Role Preview Banner */}
      {previewRole && (
        <div className="bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-semibold flex items-center justify-between z-40 relative shadow-sm no-print">
          <div className="flex items-center gap-2">
            <Shuffle className="w-4 h-4 animate-spin-slow" />
            <span>
              <strong>DEMO ROLE PREVIEW:</strong> Administrator viewing workspace as <strong>{previewRole}</strong>
            </span>
          </div>

          <button
            onClick={exitRolePreview}
            className="px-2.5 py-0.5 bg-slate-900 text-white hover:bg-slate-800 rounded font-bold text-[11px] transition-colors"
          >
            Exit Role Preview
          </button>
        </div>
      )}

      <header className="h-14 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between z-30 sticky top-0 no-print">
        {/* Brand & Demo Pill */}
        <div className="flex items-center gap-3">
          <div
            onClick={() => {
              if (isAdminPortalRole(effectiveRole)) navigate('/admin/dashboard');
              else if (effectiveRole === 'Front Desk') navigate('/front-desk/dashboard');
              else if (effectiveRole === 'Nurse') navigate('/nurse/dashboard');
              else if (effectiveRole === 'Doctor') navigate('/doctor/dashboard');
              else if (effectiveRole === 'Pharmacy') navigate('/pharmacy/dashboard');
              else if (effectiveRole === 'Laboratory') navigate('/laboratory/dashboard');
            }}
            className="flex items-center gap-2 cursor-pointer group"
          >
            <div className="w-8 h-8 rounded bg-blue-600 flex items-center justify-center text-white font-bold shadow-sm">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900 leading-none tracking-tight">
                NexeraWe EMR
              </div>
              <div className="text-[10px] text-slate-500 font-medium tracking-wide">
                {isFrontDeskPortal ? 'Front Desk Operations' : 'Phase 1 Admin Foundation'}
              </div>
            </div>
          </div>

          {/* Dynamic Database Connection & Role Badges */}
          <div className="hidden sm:flex items-center gap-1.5">
            {backendStatus === 'connected' ? (
              <button
                onClick={() => {
                  if (!isFrontDeskPortal) setIsHostingGuideOpen(true);
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center gap-1 transition-colors ${
                  isFrontDeskPortal ? 'cursor-default' : 'hover:bg-emerald-100 cursor-pointer'
                }`}
                title={isFrontDeskPortal ? 'MySQL Database is Connected' : 'MySQL Database is Online & Connected on Hostinger'}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>MYSQL LIVE</span>
              </button>
            ) : backendStatus === 'checking' ? (
              <button
                onClick={() => {
                  if (!isFrontDeskPortal) setIsHostingGuideOpen(true);
                }}
                className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-300 flex items-center gap-1"
                title="Connecting to database..."
              >
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
                <span>CONNECTING DB...</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  if (!isFrontDeskPortal) setIsHostingGuideOpen(true);
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1 transition-colors ${
                  isFrontDeskPortal ? 'cursor-default' : 'hover:bg-amber-100 cursor-pointer'
                }`}
                title={isFrontDeskPortal ? 'Local Workspace Mode' : 'PHP/MySQL Backend Offline - Click to view Hostinger Diagnostics'}
              >
                <AlertCircle className="w-3 h-3 text-amber-600" />
                <span>{isFrontDeskPortal ? 'LOCAL WORKSPACE' : 'OFFLINE / LOCAL DEMO'}</span>
              </button>
            )}

            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 uppercase">
              {getRoleDisplayLabel(effectiveRole)}
            </span>
          </div>
        </div>

        {/* Global Search Bar */}
        <div className="relative flex-1 max-w-md mx-4" ref={searchRef}>
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              placeholder={
                isFrontDeskPortal
                  ? 'Search by Patient ID, Name, Mobile, or Token...'
                  : 'Search by Patient ID (PID001...), Name, Mobile (e.g. 98401...), Token...'
              }
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onFocus={() => setIsSearchOpen(true)}
              className="w-full bg-slate-50 hover:bg-slate-100/80 focus:bg-white text-xs border border-slate-200 focus:border-blue-600 rounded-lg pl-9 pr-8 py-2 outline-none transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchOpen(false);
                }}
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Global Search Results Popup */}
          {isSearchOpen && searchQuery.trim() && (
            <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-2xl py-1.5 z-50 max-h-96 overflow-y-auto">
              <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                <span>Matching Patients ({searchResults.length})</span>
                <span className="font-normal text-[10px] text-slate-500">Search by ID or Mobile</span>
              </div>

              {searchResults.length > 0 ? (
                searchResults.map((pat, idx) => (
                  <div
                    key={`${pat.id || 'pat'}-${idx}`}
                    onClick={() => handleOpenPatient(pat.id)}
                    className="px-3.5 py-2.5 text-xs hover:bg-blue-50/70 cursor-pointer border-b border-slate-100 last:border-none flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {pat.patientNumber || pat.id}
                        </span>
                        <span className="group-hover:text-blue-700 transition-colors">{pat.name}</span>
                        <span className="px-1.5 py-0.2 bg-slate-100 text-slate-700 rounded text-[10px] font-mono font-bold">
                          {pat.token}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                        <span>{pat.age}y · {pat.gender}</span>
                        <span>•</span>
                        <span className="font-mono text-slate-700 font-medium">{pat.phone}</span>
                        <span>•</span>
                        <span>Dr. {pat.doctor} ({pat.department})</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                        {pat.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-3 py-6 text-center text-xs text-slate-500">
                  No matching patients found for "{searchQuery}".
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Zone: Notifications, Profile Menu (Demo/Hosting/Reset hidden for Front Desk) */}
        <div className="flex items-center gap-2">
          {/* Hostinger PHP + MySQL Setup Guide Button (hidden on Front Desk) */}
          {!isFrontDeskPortal && (
            <button
              onClick={() => setIsHostingGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded transition-colors shadow-2xs whitespace-nowrap"
              title="Hostinger Shared Hosting: PHP & MySQL Deployment Guide"
            >
              <Database className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Hostinger / PHP Ready</span>
              <span className="sm:hidden">Hosting</span>
            </button>
          )}

          {/* Switch Role Quick Dropdown (hidden on Front Desk to enforce role access control) */}
          {!isFrontDeskPortal && (
          <div className="relative" ref={roleSwitchRef}>
            <button
              onClick={() => setIsRoleSwitchOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors shadow-2xs whitespace-nowrap"
              title="Switch role and view their designated clinical dashboard"
            >
              <Shuffle className="w-3.5 h-3.5 text-blue-600" />
              <span>Switch Role</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {isRoleSwitchOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-md shadow-xl py-1 z-50">
                <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Switch Role & Dashboard
                  </span>
                  <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                    {getRoleDisplayLabel(effectiveRole)}
                  </span>
                </div>
                <div className="p-1 space-y-1">
                  {[
                    { role: 'Front Desk' as const, title: 'Front Desk', subtitle: 'Admissions & Registration', icon: ClipboardList, color: 'text-blue-700 bg-blue-50 hover:bg-blue-100 border-blue-200' },
                    { role: 'Nurse' as const, title: 'Nurse / Triage', subtitle: 'Vitals & Doctor Routing', icon: Activity, color: 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200' },
                    { role: 'Doctor' as const, title: 'Doctor', subtitle: 'Consultation & Patient EMR', icon: Stethoscope, color: 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200' },
                    { role: 'Pharmacy' as const, title: 'Pharmacy', subtitle: 'Prescriptions & Dispensing', icon: Pill, color: 'text-purple-700 bg-purple-50 hover:bg-purple-100 border-purple-200' },
                    { role: 'Laboratory' as const, title: 'Laboratory', subtitle: 'Diagnostics & Pathology', icon: FlaskConical, color: 'text-teal-700 bg-teal-50 hover:bg-teal-100 border-teal-200' },
                    { role: 'Business Manager' as const, title: 'Business Manager', subtitle: 'Full Admin & Operations', icon: UserCog, color: 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200' },
                    { role: 'Admin' as const, title: 'Business Admin', subtitle: 'Owner, Managers & Reports', icon: ShieldAlert, color: 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200' },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const isCurrent = effectiveRole === opt.role;
                    return (
                      <button
                        key={opt.role}
                        onClick={() => {
                          switchRole(opt.role);
                          addAuditLog('Role Switch', `User switched view to: ${getRoleDisplayLabel(opt.role)}`);
                          setIsRoleSwitchOpen(false);
                        }}
                        className={`w-full p-2 text-left text-xs rounded transition-colors flex items-center justify-between border ${
                          isCurrent
                            ? 'bg-blue-50 border-blue-400 text-blue-900 font-semibold ring-1 ring-blue-300'
                            : `${opt.color}`
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4 shrink-0" />
                          <div>
                            <div className="font-bold leading-tight">{opt.title}</div>
                            <div className="text-[10px] opacity-75">{opt.subtitle}</div>
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-blue-600 text-white rounded">
                            Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Run Demo Journey Button (hidden on Front Desk) */}
          {!isFrontDeskPortal && (
            <button
              onClick={startDemoJourney}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-sm whitespace-nowrap"
              title="Interactive demonstration of full patient lifecycle"
            >
              <PlayCircle className="w-4 h-4" />
              <span className="hidden lg:inline">Run Demo Journey</span>
              <span className="lg:hidden">Demo</span>
            </button>
          )}

          {/* Notifications Dropdown */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setIsNotifOpen((v) => !v)}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md relative transition-colors"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-96 max-w-[92vw] bg-white border border-slate-200 rounded-md shadow-xl py-2 z-50">
                <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">Notifications</span>
                    {dueAppointmentAlerts.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                        {dueAppointmentAlerts.length} Due
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllNotificationsRead}
                      className="text-[11px] text-blue-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length > 0 ? (
                    notifications.map((notif, idx) => (
                      <div
                        key={`${notif.id || 'notif'}-${idx}`}
                        onClick={() => handleOpenNotificationRecord(notif)}
                        className={`px-3 py-2.5 text-xs border-b border-slate-100 hover:bg-slate-50 cursor-pointer ${
                          !notif.read
                            ? notif.type === 'urgent'
                              ? 'bg-amber-50/70 font-medium'
                              : 'bg-blue-50/50 font-medium'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-slate-800">
                          <span className="font-semibold flex items-center gap-1.5">
                            {notif.type === 'urgent' && (
                              <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                            )}
                            <span>{notif.title}</span>
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">{notif.time}</span>
                        </div>
                        {(notif.patientNumber || notif.appointmentTime) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                            {notif.patientNumber && (
                              <span className="px-1.5 py-0.2 bg-blue-50 text-blue-700 border border-blue-200 rounded font-bold">
                                ID: {notif.patientNumber}
                              </span>
                            )}
                            {notif.appointmentDate && notif.appointmentTime && (
                              <span className="px-1.5 py-0.2 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded font-semibold">
                                {notif.appointmentDate} · {notif.appointmentTime}
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                          {notif.message}
                        </p>
                        {(notif.appointmentId || notif.linkPatientId) && (
                          <div className="mt-1.5 flex items-center justify-between">
                            <span className="text-[10px] text-slate-400 truncate max-w-[200px]">
                              {notif.appointmentDetails || hospitalTimezone}
                            </span>
                            <span className="text-[11px] font-semibold text-blue-600 hover:underline">
                              {notif.appointmentId ? 'Open Appointment →' : 'Open Record →'}
                            </span>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      No notifications
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User Profile & Role Dropdown Menu */}
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => setIsProfileMenuOpen((v) => !v)}
              className="flex items-center gap-2 p-1.5 hover:bg-slate-100 rounded-md transition-colors"
            >
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs">
                {(effectiveUser?.name || 'U').split(' ').filter(Boolean).map((n) => n[0]).slice(0, 2).join('') || 'U'}
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-xs font-bold text-slate-800 leading-tight truncate max-w-[120px]">
                  {effectiveUser?.name || 'Staff User'}
                </div>
                <div className="text-[10px] text-slate-500 leading-tight">
                  {getRoleDisplayLabel(effectiveRole)}
                </div>
              </div>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {isProfileMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-slate-200 rounded-md shadow-xl py-1 z-50">
                <div className="px-3 py-2 border-b border-slate-100">
                  <div className="font-bold text-xs text-slate-900">{effectiveUser?.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono">{effectiveUser?.email}</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                      {getRoleDisplayLabel(effectiveRole)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {effectiveUser?.employeeId}
                    </span>
                  </div>
                </div>

                <div className="py-1">
                  <button
                    onClick={() => {
                      setProfileModalTab('profile');
                      setIsProfileModalOpen(true);
                      setIsProfileMenuOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-slate-500" />
                    <span>My Profile</span>
                  </button>

                  <button
                    onClick={() => {
                      setProfileModalTab('password');
                      setIsProfileModalOpen(true);
                      setIsProfileMenuOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 flex items-center gap-2"
                  >
                    <Key className="w-3.5 h-3.5 text-slate-500" />
                    <span>Change Password</span>
                  </button>

                  {/* Switch Role visible to Business Admin & Business Manager */}
                  {isAdminPortalRole(currentUser?.role) && (
                    <button
                      onClick={() => {
                        setProfileModalTab('switchRole');
                        setIsProfileModalOpen(true);
                        setIsProfileMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-blue-700 hover:bg-blue-50 font-semibold flex items-center gap-2"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-blue-600" />
                      <span>Switch Role (Admin Preview)</span>
                    </button>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-1">
                  <button
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      logout();
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 font-semibold flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sync & Refresh from MySQL Database */}
          <button
            onClick={handleSyncAll}
            disabled={isSyncing}
            className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-md transition-colors"
            title="Sync & refresh data from MySQL database"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          {/* Reset Clean State Button (hidden on Front Desk to prevent clearing operational data) */}
          {!isFrontDeskPortal && (
            <button
              onClick={() => {
                if (confirm('Reset hospital EMR records, queues, and activity to a clean fresh state?')) {
                  resetDemoData();
                }
              }}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
              title="Reset records to clean fresh state"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Account Profile & Password Modal */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initialTab={profileModalTab}
      />

      {/* Hostinger PHP + MySQL Setup Modal */}
      <HostingerHostingGuideModal
        isOpen={isHostingGuideOpen}
        onClose={() => setIsHostingGuideOpen(false)}
      />
    </>
  );
};
