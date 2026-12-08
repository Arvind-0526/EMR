import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  AppUser,
  UserRole,
  Permission,
  ROLE_PERMISSIONS,
  ROLE_DEFAULT_ROUTES,
  UserStatus,
  MAX_BUSINESS_MANAGERS,
  isAdminPortalRole,
  getRoleDisplayLabel,
} from '../types/auth';
import { INITIAL_USERS } from '../data/users';
import * as api from '../services/api';
import {
  STORAGE_KEY_SESSIONS,
  STORAGE_KEY_TAB_SESSION_ID,
  classifyNetworkLocation,
  createLocalSessionRecord,
  expireLocalSessions,
  loadLocalSessions,
  parseBrowserAndDevice,
  revokeAllLocalSessionsForHospital,
  revokeLocalSessionRecord,
  touchLocalSessionActivity,
  upgradeLocalSessionId,
} from '../components/admin/sessionUtils';

interface AuthContextType {
  currentUser: AppUser | null;
  users: AppUser[];
  isAuthenticated: boolean;
  previewRole: UserRole | null;
  effectiveRole: UserRole | null;
  effectiveUser: AppUser | null;
  currentRoute: string;
  navigate: (path: string) => void;
  login: (usernameOrEmail: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; error?: string; user?: AppUser; hospital?: any }>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  startRolePreview: (role: UserRole) => void;
  exitRolePreview: () => void;
  hasPermission: (permission: Permission) => boolean;
  canAccessRoute: (route: string) => { allowed: boolean; reason?: string; requiredRole?: UserRole };
  addUser: (userData: Partial<AppUser>) => Promise<{ success: boolean; error?: string; user?: AppUser; mysqlSaved?: boolean }>;
  refreshUsersFromBackend: () => Promise<AppUser[] | null>;
  updateUser: (userId: string, data: Partial<AppUser>) => Promise<boolean> | void;
  deactivateUser: (userId: string) => Promise<boolean> | void;
  activateUser: (userId: string) => Promise<boolean> | void;
  deleteUser: (userId: string) => Promise<boolean> | void;
  deleteUsersForHospital: (hospitalId: string, adminUsername?: string, adminEmail?: string) => Promise<boolean> | void;
  resetUserPassword: (userId: string, newPassword: string) => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }> | { success: boolean; error?: string };
  updateProfile: (data: Partial<AppUser>) => void;
  createInitialAdmin: (data?: { name?: string; username?: string; email?: string; password?: string }) => { success: boolean; error?: string; user?: AppUser };
  isSessionWarningOpen: boolean;
  dismissSessionWarning: () => void;
  currentSessionId: string | null;
  revokeSessionById: (sessionId: string) => Promise<{ success: boolean; error?: string; revokedCurrent?: boolean }>;
  revokeAllSessions: (includeCurrent: boolean) => Promise<{ success: boolean; error?: string; revokedCount?: number; revokedCurrent?: boolean }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY_AUTH_USER = 'pulse_emr_clean_auth_user_v5';
const STORAGE_KEY_USERS = 'pulse_emr_clean_users_v5';
const STORAGE_KEY_ROUTE = 'pulse_emr_clean_route_v5';

// Storage keys
const STORAGE_KEY_HOSPITAL_LOGINS = 'pulse_emr_admin_v5_logins';
const STORAGE_KEY_SUPER_ADMIN_LOGS = 'pulse_emr_super_admin_logs_v5';

// Strict Audit Isolation Helpers
const logTenantLoginEvent = (
  user: AppUser | Partial<AppUser>,
  eventType: 'LOGIN_SUCCESS' | 'LOGIN_FAILURE' | 'LOGOUT' | 'ACCOUNT_LOCKED' | 'SESSION_REVOKED',
  failureReason?: string,
  sessionId?: string
) => {
  // STRICT RULE: Super Admin login/logout MUST NEVER appear in hospital login history
  if (user.role === 'Super Admin' || user.username?.toLowerCase() === 'superadmin') {
    return;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HOSPITAL_LOGINS);
    const events = raw ? JSON.parse(raw) : [];
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Browser';
    const parsedDevice = parseBrowserAndDevice(ua);
    const ip = '127.0.0.1';
    const newEvt = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sessionId,
      identifierSubmitted: user.username || 'unknown',
      eventType,
      userId: user.id,
      userName: user.name || user.username || 'Staff Member',
      role: user.role || 'Staff',
      failureReasonCode: failureReason,
      hospitalId: user.hospitalId || 'HOSP-001',
      occurredAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      ipAddress: ip,
      userAgent: ua.slice(0, 180),
      deviceOs: parsedDevice.deviceOs,
      browser: parsedDevice.browser,
      deviceType: parsedDevice.deviceType,
      locationNetwork: classifyNetworkLocation(ip),
    };
    localStorage.setItem(STORAGE_KEY_HOSPITAL_LOGINS, JSON.stringify([newEvt, ...events.slice(0, 299)]));
    if (eventType !== 'LOGIN_SUCCESS' && eventType !== 'LOGOUT') {
      api.apiLogLoginEvent(newEvt).catch(() => {});
    }

    // Also record in Administrative System Audit Log via custom event
    const roleLabel = getRoleDisplayLabel(user.role);
    const auditAction =
      eventType === 'LOGIN_SUCCESS'
        ? 'User Login'
        : eventType === 'LOGOUT'
        ? 'User Logout'
        : eventType === 'SESSION_REVOKED'
        ? 'Session Revoked'
        : eventType === 'ACCOUNT_LOCKED'
        ? 'Account Locked'
        : 'Failed Login Attempt';
    const auditDetails =
      eventType === 'LOGIN_SUCCESS'
        ? `${user.name || user.username} (${roleLabel}) signed in from ${parsedDevice.deviceOs} · ${parsedDevice.browser}.`
        : eventType === 'LOGOUT'
        ? `${user.name || user.username} (${roleLabel}) signed out of the hospital EMR portal.`
        : eventType === 'SESSION_REVOKED'
        ? `Active session terminated for ${user.name || user.username} (${roleLabel}). ${failureReason || ''}`.trim()
        : `Failed sign-in attempt for "${user.username || 'unknown'}" (${roleLabel}). Reason: ${failureReason || 'Invalid credentials'}.`;
    window.dispatchEvent(
      new CustomEvent('pulse-emr-audit-log', {
        detail: {
          action: auditAction,
          details: auditDetails,
          user: user.name || user.username || 'Staff Member',
          role: roleLabel,
          hospitalId: user.hospitalId || 'HOSP-001',
        },
      })
    );
  } catch (e) {}
};

const logSuperAdminPlatformEvent = (
  admin: AppUser,
  action: 'SUPER_ADMIN_LOGIN' | 'SUPER_ADMIN_LOGOUT',
  details: string
) => {
  try {
    const nowTs = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const raw = localStorage.getItem(STORAGE_KEY_SUPER_ADMIN_LOGS);
    const logs = raw ? JSON.parse(raw) : [];
    const newLog = {
      id: `SAL-${Date.now()}`,
      timestamp: nowTs,
      actor: admin.name || 'Global Super Administrator',
      action,
      hospitalId: 'GLOBAL',
      hospitalName: 'NexeraWe Global Platform',
      details,
      status: 'SUCCESS',
    };
    localStorage.setItem(STORAGE_KEY_SUPER_ADMIN_LOGS, JSON.stringify([newLog, ...logs]));
  } catch (e) {}
};

// Helper to ensure Global Super Admin always exists and (in local standalone mode only) strip orphan/deleted hospital users
const ensureCoreUsers = (list: AppUser[]): AppUser[] => {
  const superAdminSeed = INITIAL_USERS[0]; // superadmin / superadmin123

  // In hosted MySQL mode, NEVER filter out MySQL-backed users based on browser localStorage!
  if (api.API_BASE_URL) {
    const hasSuperAdmin = list.some(
      (u) => (u.username || '').toLowerCase() === 'superadmin' || u.role === 'Super Admin'
    );
    return hasSuperAdmin ? list : [superAdminSeed, ...list];
  }

  let hospList: any[] = [];
  try {
    const hospJson = localStorage.getItem('pulse_emr_super_admin_hospitals_v5');
    if (hospJson) {
      const parsed = JSON.parse(hospJson);
      if (Array.isArray(parsed)) hospList = parsed;
    }
  } catch (e) {}

  let deletedHospIds = new Set<string>();
  let deletedUsernames = new Set<string>();
  try {
    const rawH = localStorage.getItem('pulse_emr_deleted_hospitals_v5');
    if (rawH) {
      const arr = JSON.parse(rawH);
      if (Array.isArray(arr)) deletedHospIds = new Set(arr);
    }
    const rawU = localStorage.getItem('pulse_emr_deleted_usernames_v5');
    if (rawU) {
      const arr = JSON.parse(rawU);
      if (Array.isArray(arr)) deletedUsernames = new Set(arr.map((s: string) => s.toLowerCase()));
    }
  } catch (e) {}

  const activeHospIds = new Set(hospList.map((h: any) => h.id));
  const activeHospUsernames = new Set(hospList.map((h: any) => h.adminUsername?.toLowerCase()));

  // Filter out any users that do not belong to an active provisioned hospital
  list = list.filter((u) => {
    if (u.role === 'Super Admin') return true;
    const uName = (u.username || '').toLowerCase();
    const uEmail = (u.email || '').toLowerCase();

    if (deletedUsernames.has(uName) || deletedUsernames.has(uEmail)) {
      return false;
    }
    if (u.hospitalId && deletedHospIds.has(u.hospitalId)) {
      return false;
    }
    if (hospList.length === 0) {
      return false;
    }

    if (u.role === 'Admin') {
      return activeHospUsernames.has(uName) || (!!u.hospitalId && activeHospIds.has(u.hospitalId));
    }

    return !!u.hospitalId && activeHospIds.has(u.hospitalId);
  });

  const hasSuperAdmin = list.some(
    (u) => (u.username || '').toLowerCase() === 'superadmin' || u.role === 'Super Admin'
  );

  let updated = list.map((u) => {
    const uName = (u.username || '').toLowerCase();
    if (uName === 'superadmin' || u.role === 'Super Admin') {
      return {
        ...u,
        id: u.id || superAdminSeed.id,
        name: u.name || superAdminSeed.name,
        username: 'superadmin',
        email: u.email || 'superadmin@nexerawe.com',
        password: u.password || 'superadmin123',
        role: 'Super Admin' as UserRole,
        status: (u.status || 'ACTIVE') as UserStatus,
        permissions: ROLE_PERMISSIONS['Super Admin'],
      };
    }

    const matchedHosp = hospList.find((h: any) =>
      h.adminUsername?.toLowerCase() === uName ||
      h.adminEmail?.toLowerCase() === uName ||
      (u.hospitalId && h.id === u.hospitalId)
    );
    if (matchedHosp && u.role === 'Admin' && matchedHosp.adminPassword) {
      return {
        ...u,
        password: matchedHosp.adminPassword,
        hospitalId: u.hospitalId || matchedHosp.id,
      };
    }
    return u;
  });

  if (!hasSuperAdmin) {
    updated = [superAdminSeed, ...updated];
  }

  return updated;
};


export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {

  // Purge any stale legacy cache keys on mount
  useEffect(() => {
    try {
      localStorage.removeItem('pulse_emr_clean_auth_user_v4');
      localStorage.removeItem('pulse_emr_clean_users_v4');
      localStorage.removeItem('pulse_emr_clean_route_v4');
      localStorage.removeItem('pulse_emr_fresh_auth_user_v3');
      localStorage.removeItem('pulse_emr_fresh_users_v3');
      localStorage.removeItem('pulse_emr_fresh_route_v3');
      localStorage.removeItem('pulse_emr_auth_user_v2');
      localStorage.removeItem('pulse_emr_users_v2');
      localStorage.removeItem('pulse_emr_route_v2');
      localStorage.removeItem('pulse_emr_admin_v1_logins');
    } catch (e) {}

    setUsers((prev) => ensureCoreUsers(prev));
  }, []);

  const [users, setUsers] = useState<AppUser[]>(() => {
    // In MySQL backend mode, bootstrap cleanly from MySQL on mount rather than stale browser localStorage
    if (api.API_BASE_URL) {
      return INITIAL_USERS;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY_USERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return ensureCoreUsers(parsed);
        }
      }
    } catch (e) {
      console.error('Failed reading users from localStorage', e);
    }
    return INITIAL_USERS;
  });

  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUTH_USER);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Failed reading currentUser from localStorage', e);
    }
    return null;
  });

  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ROUTE);
      if (saved) return saved;
    } catch (e) {}
    return currentUser ? ROLE_DEFAULT_ROUTES[currentUser.role] : '/login';
  });

  const [isSessionWarningOpen, setIsSessionWarningOpen] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEY_TAB_SESSION_ID);
    } catch {
      return null;
    }
  });

  // Sync with MySQL Backend (if configured)
  const refreshUsersFromBackend = async (): Promise<AppUser[] | null> => {
    if (!api.API_BASE_URL) return null;

    try {
      // Fetch BOTH hospital_instances and users directly from MySQL (never depend on localStorage!)
      const [hospRes, res] = await Promise.all([
        api.apiGetHospitals().catch(() => null),
        api.apiGetUsers(),
      ]);

      const hospList: any[] =
        hospRes && hospRes.success && Array.isArray(hospRes.hospitals) ? hospRes.hospitals : [];

      if (hospRes && hospRes.success && Array.isArray(hospRes.hospitals)) {
        window.dispatchEvent(
          new CustomEvent('pulse-emr-hospitals-synced', {
            detail: { hospitals: hospRes.hospitals, auditLogs: hospRes.auditLogs },
          })
        );
      }

      const activeHospitalIds = new Set(hospList.map((h: any) => h.id));
      const activeHospitalUsernames = new Set(
        hospList.map((h: any) => (h.adminUsername || '').toLowerCase())
      );

      if (res && res.success && Array.isArray(res.users)) {
        const mappedUsers: AppUser[] = res.users
          .filter((u: any) => {
            const rawStatus = (u.status || '').toString().trim().toUpperCase();
            if (rawStatus === 'DELETED') return false;

            const uName = (u.username || '').toLowerCase();
            const uHospId = u.hospitalId || u.hospital_id;

            // Super Admin always allowed
            if (u.role === 'Super Admin' || uName === 'superadmin') return true;

            // If hospital_instances returned from MySQL, enforce valid tenant membership against MySQL data
            if (hospList.length > 0) {
              if (u.role === 'Admin') {
                return (
                  activeHospitalUsernames.has(uName) ||
                  (!!uHospId && activeHospitalIds.has(uHospId))
                );
              }
              return !!uHospId && activeHospitalIds.has(uHospId);
            }

            // If hospList is genuinely empty in MySQL, only Super Admin exists
            return false;
          })
          .map((u: any) => {
            const uName = (u.username || '').toLowerCase();
            const uEmail = (u.email || '').toLowerCase();
            const uRole = (u.role as UserRole) || 'Front Desk';

            const matchedHosp = hospList.find(
              (h: any) =>
                (u.hospitalId && h.id === u.hospitalId) ||
                (u.hospital_id && h.id === u.hospital_id) ||
                (h.adminUsername || '').toLowerCase() === uName ||
                (h.adminEmail || '').toLowerCase() === uEmail
            );

            const resolvedHospId =
              uRole === 'Super Admin'
                ? undefined
                : u.hospitalId || u.hospital_id || matchedHosp?.id;

            const rawStatus = (u.status || '').toString().trim().toUpperCase();
            const isInactive =
              rawStatus === 'INACTIVE' || rawStatus === 'DEACTIVATED' || rawStatus === '0';
            const isSuspended = rawStatus === 'SUSPENDED';
            const mappedStatus: UserStatus = isInactive
              ? 'INACTIVE'
              : isSuspended
              ? 'SUSPENDED'
              : 'ACTIVE';

            return {
              id: u.id ? String(u.id) : `USR-${u.username}`,
              name: u.name || u.full_name || matchedHosp?.adminName || u.username,
              username: u.username,
              email: u.email || matchedHosp?.adminEmail || `${uName}@hospital.org`,
              password: '••••••••',
              role: uRole,
              department: u.department || 'General Medicine',
              employeeId: u.employeeId || (u.id ? `EMP-${u.id}` : `EMP-${u.username}`),
              status: mappedStatus,
              phone: u.phone || matchedHosp?.adminPhone || '',
              specialization: u.specialization || (uRole === 'Doctor' ? 'Consultant Physician, MD' : undefined),
              room: u.room || (uRole === 'Doctor' ? 'Room 106' : undefined),
              permissions: ROLE_PERMISSIONS[uRole] || ROLE_PERMISSIONS['Front Desk'],
              createdAt: u.created_at || 'Synced',
              lastLogin: u.lastLogin || undefined,
              hospitalId: resolvedHospId,
            };
          });

        const finalUsers = ensureCoreUsers(mappedUsers);
        setUsers(finalUsers);
        return finalUsers;
      }
    } catch (err) {
      console.warn('Could not fetch users from MySQL backend:', err);
    }
    return null;
  };

  // On mount and cross-window sync
  useEffect(() => {
    if (api.API_BASE_URL) {
      api
        .apiGetCurrentSession()
        .then((res) => {
          if (res && res.success && res.authenticated && res.user) {
            if (res.csrfToken) {
              api.setApiSessionCredentials(null, res.csrfToken);
            }
            const uRole = (res.user.role as UserRole) || 'Front Desk';
            const restoredUser: AppUser = {
              id: String(res.user.id),
              name: res.user.name || res.user.username,
              username: res.user.username,
              email: res.user.email,
              password: '••••••••',
              role: uRole,
              department: res.user.department || 'Executive Operations',
              employeeId: res.user.employeeId || `EMP-${res.user.id}`,
              status: 'ACTIVE',
              phone: res.user.phone || '',
              permissions: ROLE_PERMISSIONS[uRole] || ROLE_PERMISSIONS['Front Desk'],
              createdAt: res.user.createdAt || 'Synced',
              lastLogin: res.user.lastLogin || undefined,
              hospitalId: uRole === 'Super Admin' ? undefined : res.user.hospitalId,
            };
            setCurrentUser(restoredUser);
            if (res.sessionId) {
              setCurrentSessionId(res.sessionId);
              try {
                sessionStorage.setItem(STORAGE_KEY_TAB_SESSION_ID, res.sessionId);
              } catch {}
            }
            window.dispatchEvent(
              new CustomEvent('pulse-emr-hospital-hydrated', {
                detail: { hospital: res.hospital || null, user: restoredUser },
              })
            );
          } else if (res && res.success && res.authenticated === false && !api.hasApiSessionToken()) {
            // Clear stale localStorage auth shell if no valid server session exists
            setCurrentUser(null);
            setCurrentSessionId(null);
            try {
              localStorage.removeItem(STORAGE_KEY_AUTH_USER);
            } catch {}
          }
        })
        .catch(() => {})
        .finally(() => {
          refreshUsersFromBackend();
        });
    } else {
      refreshUsersFromBackend();
    }

    // Listen to changes from other windows/tabs in the same browser
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_USERS && e.newValue) {
        try {
          setUsers(JSON.parse(e.newValue));
        } catch (err) {}
      }
    };
    window.addEventListener('storage', handleStorage);

    // When the user focuses or returns to this tab/window, fetch latest from MySQL
    const handleFocus = () => {
      refreshUsersFromBackend();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Sync users to storage (only in standalone local mode; MySQL is source of truth when API_BASE_URL is set)
  useEffect(() => {
    if (api.API_BASE_URL) return;
    try {
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
    } catch (e) {}
  }, [users]);

  // Sync auth user to storage
  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(STORAGE_KEY_AUTH_USER, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(STORAGE_KEY_AUTH_USER);
      }
    } catch (e) {}
  }, [currentUser]);

  // Sync route
  const navigate = (path: string) => {
    setCurrentRoute(path);
    try {
      localStorage.setItem(STORAGE_KEY_ROUTE, path);
    } catch (e) {}
  };

  // Force sign-out when the active session is terminated or expires (remotely or via idle/8h policy)
  const forceInvalidateCurrentSession = React.useCallback(() => {
    api.clearApiSessionCredentials();
    setCurrentSessionId(null);
    setCurrentUser(null);
    setPreviewRole(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY_TAB_SESSION_ID);
      localStorage.removeItem(STORAGE_KEY_AUTH_USER);
    } catch {}
    setCurrentRoute('/login');
    try {
      localStorage.setItem(STORAGE_KEY_ROUTE, '/login');
    } catch {}
  }, []);

  // Ensure an active non-Super Admin user always has a tracked session + enforce expiration & instant revocation
  useEffect(() => {
    if (!currentUser || currentUser.role === 'Super Admin') {
      api.setOnSessionUnauthorized(null);
      return;
    }

    const hospitalId = currentUser.hospitalId || 'HOSP-001';
    const sessions = expireLocalSessions(hospitalId);

    // Resolve or initialize the active session ID for this browser tab
    let activeSid = currentSessionId;
    const existingForTab = activeSid ? sessions.find((s) => s.id === activeSid) : undefined;

    if (existingForTab && existingForTab.status !== 'ACTIVE') {
      // Session was revoked or expired while tab was inactive
      forceInvalidateCurrentSession();
      return;
    }

    if (!existingForTab) {
      // Check if an active session already exists for this exact user (e.g., page refresh)
      const matchingActive = sessions.find(
        (s) => s.status === 'ACTIVE' && s.userId === currentUser.id
      );
      if (matchingActive) {
        activeSid = matchingActive.id;
        setCurrentSessionId(matchingActive.id);
        try {
          sessionStorage.setItem(STORAGE_KEY_TAB_SESSION_ID, matchingActive.id);
        } catch {}
      } else {
        const created = createLocalSessionRecord(currentUser);
        if (created) {
          activeSid = created.id;
          setCurrentSessionId(created.id);
        }
      }
    }

    // Hook backend 401 unauthorized response handler
    api.setOnSessionUnauthorized(() => {
      forceInvalidateCurrentSession();
    });

    // Throttled user activity heartbeat (updates lastActivityAt locally and on backend)
    let lastTouchMs = Date.now();
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouchMs < 30_000) return;
      lastTouchMs = now;
      if (activeSid) {
        touchLocalSessionActivity(activeSid);
      }
      if (api.hasApiSessionToken()) {
        api.apiSessionHeartbeat().catch(() => {});
      }
    };

    const verifySessionStillActive = () => {
      const latest = expireLocalSessions(hospitalId);
      if (activeSid) {
        const found = latest.find((s) => s.id === activeSid);
        if (found && found.status !== 'ACTIVE') {
          forceInvalidateCurrentSession();
          return;
        }
      }
      if (api.hasApiSessionToken()) {
        api.apiSessionHeartbeat().catch(() => {});
      }
    };

    const handleStorageCheck = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_SESSIONS && activeSid) {
        const latest = loadLocalSessions();
        const found = latest.find((s) => s.id === activeSid);
        if (found && found.status !== 'ACTIVE') {
          forceInvalidateCurrentSession();
        }
      }
    };

    window.addEventListener('mousedown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('storage', handleStorageCheck);

    const guardInterval = window.setInterval(verifySessionStillActive, 15_000);

    return () => {
      window.removeEventListener('mousedown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('storage', handleStorageCheck);
      window.clearInterval(guardInterval);
      api.setOnSessionUnauthorized(null);
    };
  }, [currentUser, currentSessionId, forceInvalidateCurrentSession]);

  // Effective Role (if Admin is previewing another role)
  const effectiveRole: UserRole | null = previewRole || currentUser?.role || null;

  // Mocked effective user for preview if needed (strictly scoped to current business)
  const effectiveUser: AppUser | null = React.useMemo(() => {
    if (!currentUser) return null;
    if (!previewRole) return currentUser;

    const currentHospId = currentUser.hospitalId || 'HOSP-001';
    const matched = users.find((u) => {
      if (u.role !== previewRole) return false;
      return u.hospitalId ? u.hospitalId === currentHospId : currentHospId === 'HOSP-001';
    });
    if (matched) {
      return {
        ...matched,
        name: `${matched.name} (Preview)`,
      };
    }
    return {
      ...currentUser,
      name: `${currentUser.name} (${previewRole} Preview)`,
    };
  }, [currentUser, previewRole, users]);

  // Check route permissions
  const canAccessRoute = (route: string): { allowed: boolean; reason?: string; requiredRole?: UserRole } => {
    if (!currentUser) {
      return { allowed: false, reason: 'Authentication required. Please sign in.' };
    }

    const role = effectiveRole;
    if (!role) {
      return { allowed: false, reason: 'No active role found.' };
    }

    // SCOPED ACCESS: Super Admin can ONLY access /super-admin routes.
    // They cannot access clinical or hospital EMR patient workflows.
    if (role === 'Super Admin') {
      if (route.startsWith('/super-admin')) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: 'Scoped Access Restriction: Global Super Administrators govern hospital instances and accounts only and cannot access internal hospital clinical data or patient charts.',
      };
    }

    // Non-Super Admins CANNOT access /super-admin routes
    if (route.startsWith('/super-admin')) {
      return {
        allowed: false,
        reason: 'Global Super Administrator privileges required.',
        requiredRole: 'Super Admin',
      };
    }

    if (route.startsWith('/admin')) {
      if (!isAdminPortalRole(role)) {
        return { allowed: false, reason: 'Business Admin or Business Manager access required.', requiredRole: 'Admin' };
      }
    } else if (route.startsWith('/front-desk')) {
      if (role !== 'Front Desk' && !isAdminPortalRole(role)) {
        return { allowed: false, reason: 'Front Desk staff authorization required.', requiredRole: 'Front Desk' };
      }
    } else if (route.startsWith('/nurse')) {
      if (role !== 'Nurse' && !isAdminPortalRole(role)) {
        return { allowed: false, reason: 'Nursing & Triage certification access required.', requiredRole: 'Nurse' };
      }
    } else if (route.startsWith('/doctor')) {
      if (role !== 'Doctor' && !isAdminPortalRole(role)) {
        return { allowed: false, reason: 'Licensed Physician clinical authorization required.', requiredRole: 'Doctor' };
      }
    } else if (route.startsWith('/pharmacy')) {
      if (role !== 'Pharmacy' && !isAdminPortalRole(role)) {
        return { allowed: false, reason: 'Registered Pharmacist dispensing authorization required.', requiredRole: 'Pharmacy' };
      }
    } else if (route.startsWith('/laboratory')) {
      if (role !== 'Laboratory' && !isAdminPortalRole(role)) {
        return { allowed: false, reason: 'Diagnostic Pathology & Laboratory authorization required.', requiredRole: 'Laboratory' };
      }
    }

    return { allowed: true };
  };

  // Check specific capability permission
  const hasPermission = (permission: Permission): boolean => {
    if (!currentUser) return false;
    if (isAdminPortalRole(effectiveRole)) return true;
    const permissions = effectiveRole ? ROLE_PERMISSIONS[effectiveRole] : currentUser.permissions;
    return permissions.includes(permission);
  };

  // Login (Authoritative MySQL authentication when API_BASE_URL is active; standalone local fallback otherwise)
  const login = async (
    usernameOrEmail: string,
    password: string,
    rememberMe = true
  ): Promise<{ success: boolean; error?: string; user?: AppUser; hospital?: any }> => {
    const term = usernameOrEmail.trim().toLowerCase();
    const inputPass = password.trim();

    // HOSTED MYSQL MODE: Authenticate strictly against PHP + MySQL backend (for Super Admin AND all Hospital Users)
    if (api.API_BASE_URL) {
      const res = await api.apiLogin(usernameOrEmail.trim(), password);
      if (!res || !res.success || !res.user) {
        return {
          success: false,
          error: res?.error || 'Invalid username or password.',
        };
      }

      if (res.token && res.csrfToken) {
        api.setApiSessionCredentials(res.token, res.csrfToken);
      }

      const uRole = (res.user.role as UserRole) || 'Front Desk';
      const nowFormatted = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const mappedUser: AppUser = {
        id: String(res.user.id),
        name: res.user.name || res.user.username,
        username: res.user.username,
        email: res.user.email,
        password: '••••••••',
        role: uRole,
        department: res.user.department || (uRole === 'Super Admin' ? 'Global Platform Governance' : 'Executive Operations'),
        employeeId: res.user.employeeId || `EMP-${res.user.id}`,
        status: 'ACTIVE',
        phone: res.user.phone || '',
        permissions: ROLE_PERMISSIONS[uRole] || ROLE_PERMISSIONS['Front Desk'],
        createdAt: res.user.createdAt || nowFormatted,
        lastLogin: res.user.lastLogin || nowFormatted,
        hospitalId: uRole === 'Super Admin' ? undefined : res.user.hospitalId,
      };

      setUsers((prev) => {
        const idx = prev.findIndex(
          (u) => u.username.toLowerCase() === mappedUser.username.toLowerCase() || u.id === mappedUser.id
        );
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = mappedUser;
          return copy;
        }
        return [mappedUser, ...prev];
      });

      setCurrentUser(mappedUser);
      setPreviewRole(null);

      if (res.sessionId) {
        setCurrentSessionId(res.sessionId);
        try {
          sessionStorage.setItem(STORAGE_KEY_TAB_SESSION_ID, res.sessionId);
        } catch {}
      }

      if (uRole !== 'Super Admin') {
        const localSession = createLocalSessionRecord(mappedUser);
        if (localSession && res.sessionId) {
          upgradeLocalSessionId(localSession.id, res.sessionId, {
            ipAddress: res.session?.ipAddress,
            deviceOs: res.session?.deviceOs,
            browser: res.session?.browser,
            deviceType: res.session?.deviceType,
            locationNetwork: res.session?.locationNetwork,
            expiresAt: res.expiresAt,
          });
        }
      }

      // Notify AdminContext & SuperAdminContext with the authoritative MySQL hospital record
      window.dispatchEvent(
        new CustomEvent('pulse-emr-hospital-hydrated', {
          detail: { hospital: res.hospital || null, user: mappedUser },
        })
      );

      // Refresh tenant-scoped users & hospitals from MySQL in background
      refreshUsersFromBackend().catch(() => {});

      const targetRoute = ROLE_DEFAULT_ROUTES[mappedUser.role] || '/admin/dashboard';
      navigate(targetRoute);
      return { success: true, user: mappedUser, hospital: res.hospital };
    }

    // STANDALONE LOCAL PREVIEW MODE (no backend API configured)
    // 1. Direct Super Admin Authentication (Username: superadmin, Password: superadmin123)
    if (term === 'superadmin' || term === 'superadmin@nexerawe.com') {
      if (inputPass === 'superadmin123') {
        const nowTs = new Date().toISOString().replace('T', ' ').slice(0, 16);
        const superUser: AppUser = {
          id: 'USR-GLOBAL-SUPER',
          name: 'Global Platform Super Admin',
          username: 'superadmin',
          email: 'superadmin@nexerawe.com',
          password: 'superadmin123',
          role: 'Super Admin',
          department: 'Global Platform Governance',
          employeeId: 'USR-SUPER-001',
          status: 'ACTIVE',
          phone: '+1 800 555 0199',
          permissions: ROLE_PERMISSIONS['Super Admin'],
          createdAt: '2026-01-01',
          lastLogin: nowTs,
        };

        setUsers((prev) => {
          if (prev.some((u) => u.username.toLowerCase() === 'superadmin')) {
            return prev.map((u) => (u.username.toLowerCase() === 'superadmin' ? superUser : u));
          }
          return [superUser, ...prev];
        });

        setCurrentUser(superUser);
        setPreviewRole(null);
        logSuperAdminPlatformEvent(superUser, 'SUPER_ADMIN_LOGIN', 'Super Administrator authenticated into master governance portal.');
        navigate('/super-admin/dashboard');
        return { success: true, user: superUser };
      } else {
        return { success: false, error: 'Invalid password. Password for superadmin is superadmin123.' };
      }
    }

    // Check deleted tombstones
    let deletedUsernames = new Set<string>();
    let deletedHospIds = new Set<string>();
    try {
      const rawU = localStorage.getItem('pulse_emr_deleted_usernames_v5');
      if (rawU) {
        const arr = JSON.parse(rawU);
        if (Array.isArray(arr)) deletedUsernames = new Set(arr.map((s: string) => s.toLowerCase()));
      }
      const rawH = localStorage.getItem('pulse_emr_deleted_hospitals_v5');
      if (rawH) {
        const arr = JSON.parse(rawH);
        if (Array.isArray(arr)) deletedHospIds = new Set(arr);
      }
    } catch (e) {}

    // Read latest active hospitals registry
    let hospList: any[] = [];
    try {
      const hospJson = localStorage.getItem('pulse_emr_super_admin_hospitals_v5');
      if (hospJson) {
        const parsed = JSON.parse(hospJson);
        if (Array.isArray(parsed)) hospList = parsed;
      }
    } catch (e) {}

    if (deletedUsernames.has(term)) {
      return {
        success: false,
        error: 'Access Denied: This hospital business has been deleted by Global Super Administration.',
      };
    }

    let user = users.find(
      (u) => u.username.toLowerCase() === term || u.email.toLowerCase() === term
    );

    // Direct lookup for registered hospital instance (either by admin username/email OR by user's hospitalId)
    const matchedHosp = hospList.find(
      (h: any) =>
        h.adminUsername?.toLowerCase() === term ||
        h.adminEmail?.toLowerCase() === term ||
        (user?.hospitalId && h.id === user.hospitalId)
    );

    // If user record is missing from memory but hospital is active in registry, reconstitute user immediately
    if (!user && matchedHosp && matchedHosp.status !== 'DELETED' &&
      (matchedHosp.adminUsername?.toLowerCase() === term || matchedHosp.adminEmail?.toLowerCase() === term)) {
      user = {
        id: `USR-${matchedHosp.id}-ADM`,
        name: matchedHosp.adminName || matchedHosp.adminUsername,
        username: matchedHosp.adminUsername,
        email: matchedHosp.adminEmail,
        password: matchedHosp.adminPassword,
        role: 'Admin',
        department: 'Executive Operations',
        employeeId: `EMP-${matchedHosp.hospitalCode}-001`,
        status: matchedHosp.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
        phone: matchedHosp.adminPhone || '',
        permissions: ROLE_PERMISSIONS['Admin'],
        createdAt: matchedHosp.createdAt,
        hospitalId: matchedHosp.id,
      };
      setUsers((prev) => [user!, ...prev]);
    }

    if (!user) {
      logTenantLoginEvent({ username: usernameOrEmail }, 'LOGIN_FAILURE', 'Invalid username or password');
      return { success: false, error: 'Invalid username or password.' };
    }

    // Check Hospital Instance Status (All hospital admins & staff MUST belong to an active hospital business)
    if (user.role !== 'Super Admin') {
      const currentHospId = user.hospitalId || matchedHosp?.id;
      if (currentHospId && deletedHospIds.has(currentHospId)) {
        return {
          success: false,
          error: 'Access Denied: This hospital business has been deleted by Global Super Administration.',
        };
      }

      if (!matchedHosp) {
        return {
          success: false,
          error: 'Access Denied: No active hospital business exists for this account.',
        };
      }

      if (matchedHosp.status === 'SUSPENDED') {
        return {
          success: false,
          error: `Access Denied: The hospital instance "${matchedHosp.hospitalName}" is currently SUSPENDED by Global Super Administration. Staff logins are blocked.`,
        };
      }
      if (matchedHosp.status === 'DEACTIVATED') {
        return {
          success: false,
          error: `Access Denied: The hospital instance "${matchedHosp.hospitalName}" has been DEACTIVATED. Please contact platform operations.`,
        };
      }
    }

    if (user.status === 'INACTIVE') {
      return { success: false, error: 'Your account is currently inactive. Please contact the administrator.' };
    }

    if (user.status === 'SUSPENDED') {
      return { success: false, error: 'Your account has been suspended. Please contact the administrator.' };
    }

    if (user.lockedUntil && Date.now() < user.lockedUntil) {
      const waitSec = Math.ceil((user.lockedUntil - Date.now()) / 1000);
      return { success: false, error: `Account temporarily locked due to multiple failed attempts. Try again in ${waitSec}s.` };
    }

    const lowerUser = (user.username || '').toLowerCase();
    const isHospitalAdmin = user.role === 'Admin';
    const hasCustomPassword = !!user.password && user.password.trim() !== '' && user.password !== '••••••••';
    const effectiveAdminPass = isHospitalAdmin ? (matchedHosp?.adminPassword || user.password) : user.password;
    const isPasswordValid = hasCustomPassword
      ? (user.password!.trim() === inputPass ||
        (user.role === 'Super Admin' && inputPass === 'superadmin123') ||
        (isHospitalAdmin && !!effectiveAdminPass && effectiveAdminPass.trim() === inputPass))
      : ((user.role === 'Super Admin' && inputPass === 'superadmin123') ||
        (isHospitalAdmin && (inputPass === 'admin123' || inputPass === 'metro123' || (!!effectiveAdminPass && inputPass === effectiveAdminPass))) ||
        (user.role === 'Front Desk' && (inputPass === 'front123' || inputPass === 'frontdesk123')) ||
        (user.role === 'Nurse' && inputPass === 'nurse123') ||
        (user.role === 'Doctor' && (inputPass === 'doc123' || inputPass === 'doctor123')) ||
        (user.role === 'Pharmacy' && (inputPass === 'pharma123' || inputPass === 'pharmacy123')) ||
        (user.role === 'Laboratory' && (inputPass === 'lab123' || inputPass === 'laboratory123')) ||
        inputPass === 'hospital123' ||
        inputPass === `${lowerUser}123`);

    if (!isPasswordValid) {
      // Record failed attempt
      const attempts = (user.failedLoginAttempts || 0) + 1;
      let lockedUntil: number | undefined;
      if (attempts >= 5) {
        lockedUntil = Date.now() + 30000; // 30 sec lock
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? { ...u, failedLoginAttempts: attempts, lockedUntil }
            : u
        )
      );

      logTenantLoginEvent(
        user,
        attempts >= 5 ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILURE',
        attempts >= 5 ? 'Account temporarily locked (5 failed attempts)' : 'Invalid password'
      );

      if (attempts >= 5) {
        return { success: false, error: 'Maximum failed attempts reached. Login temporarily locked for 30 seconds.' };
      }
      return { success: false, error: 'Invalid username or password.' };
    }

    // Success! Update last login and reset failed attempts (preserve user's own password)
    const nowFormatted = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const effectivePass = hasCustomPassword ? user.password : effectiveAdminPass;
    const updatedUser: AppUser = {
      ...user,
      password: effectivePass,
      lastLogin: nowFormatted,
      failedLoginAttempts: 0,
      lockedUntil: undefined,
    };

    setUsers((prev) => prev.map((u) => (u.id === user.id ? updatedUser : u)));
    setCurrentUser(updatedUser);
    setPreviewRole(null);

    // Create active session record immediately for local tracking
    const localSession = createLocalSessionRecord(updatedUser);
    if (localSession) {
      setCurrentSessionId(localSession.id);
    }

    // Record login event for hospital tenant
    logTenantLoginEvent(updatedUser, 'LOGIN_SUCCESS', undefined, localSession?.id);

    // If PHP backend is configured, authenticate asynchronously to obtain server-backed session & CSRF tokens
    if (api.API_BASE_URL) {
      api
        .apiLogin(usernameOrEmail, password)
        .then((res) => {
          if (res?.success && res.token && res.csrfToken) {
            api.setApiSessionCredentials(res.token, res.csrfToken);
            if (res.sessionId && localSession) {
              upgradeLocalSessionId(localSession.id, res.sessionId, {
                ipAddress: res.session?.ipAddress,
                deviceOs: res.session?.deviceOs,
                browser: res.session?.browser,
                deviceType: res.session?.deviceType,
                locationNetwork: res.session?.locationNetwork,
                expiresAt: res.expiresAt,
              });
              setCurrentSessionId(res.sessionId);
            }
          }
        })
        .catch(() => {});
    }

    // Auto-navigate to role's dashboard
    const targetRoute = ROLE_DEFAULT_ROUTES[updatedUser.role] || '/admin/dashboard';
    navigate(targetRoute);

    return { success: true, user: updatedUser };
  };

  // Logout
  const logout = () => {
    const activeSid = currentSessionId;
    if (api.hasApiSessionToken()) {
      api.apiLogout().catch(() => {});
    }
    if (currentUser?.role === 'Super Admin') {
      logSuperAdminPlatformEvent(
        currentUser,
        'SUPER_ADMIN_LOGOUT',
        'Super Administrator signed out of master governance portal.'
      );
    } else if (currentUser) {
      if (activeSid) {
        revokeLocalSessionRecord(
          activeSid,
          currentUser.name || currentUser.username,
          currentUser.role,
          activeSid
        );
      }
      logTenantLoginEvent(currentUser, 'LOGOUT', undefined, activeSid || undefined);
    }
    api.clearApiSessionCredentials();
    setCurrentSessionId(null);
    setCurrentUser(null);
    setPreviewRole(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY_TAB_SESSION_ID);
      localStorage.removeItem(STORAGE_KEY_AUTH_USER);
    } catch {}
    navigate('/login');
  };

  // Terminate a single active session (own session OR Business Admin / Business Manager managing hospital staff)
  const revokeSessionById = async (
    sessionId: string
  ): Promise<{ success: boolean; error?: string; revokedCurrent?: boolean }> => {
    if (!currentUser) {
      return { success: false, error: 'Not authenticated.' };
    }
    const isOwn = currentSessionId !== null && sessionId === currentSessionId;
    if (!isOwn && !isAdminPortalRole(currentUser.role)) {
      return { success: false, error: 'You do not have permission to terminate other users\' sessions.' };
    }

    if (api.hasApiSessionToken()) {
      const res = await api.apiRevokeSession(sessionId);
      if (!res?.success) {
        return { success: false, error: res?.error || 'Failed to terminate session on server.' };
      }
      revokeLocalSessionRecord(
        sessionId,
        currentUser.name || currentUser.username,
        currentUser.role,
        currentSessionId
      );
      if (res.revokedCurrentSession || isOwn) {
        forceInvalidateCurrentSession();
        return { success: true, revokedCurrent: true };
      }
      return { success: true, revokedCurrent: false };
    }

    const localRes = revokeLocalSessionRecord(
      sessionId,
      currentUser.name || currentUser.username,
      currentUser.role,
      currentSessionId
    );
    if (!localRes.revoked) {
      return { success: false, error: 'Session is already closed or no longer active.' };
    }
    if (localRes.target) {
      logTenantLoginEvent(
        {
          id: localRes.target.userId,
          username: localRes.target.username,
          name: localRes.target.userName,
          role: localRes.target.role as UserRole,
          hospitalId: localRes.target.hospitalId,
        },
        localRes.wasCurrent ? 'LOGOUT' : 'SESSION_REVOKED',
        localRes.wasCurrent ? undefined : `Terminated by ${currentUser.name}`,
        localRes.target.id
      );
    }
    if (localRes.wasCurrent) {
      forceInvalidateCurrentSession();
      return { success: true, revokedCurrent: true };
    }
    return { success: true, revokedCurrent: false };
  };

  // Terminate all active hospital sessions (with choice to keep or sign out current session)
  const revokeAllSessions = async (
    includeCurrent: boolean
  ): Promise<{ success: boolean; error?: string; revokedCount?: number; revokedCurrent?: boolean }> => {
    if (!currentUser || !isAdminPortalRole(currentUser.role)) {
      return { success: false, error: 'Only Business Admin or Business Manager can terminate all sessions.' };
    }
    const hospitalId = currentUser.hospitalId || 'HOSP-001';

    if (api.hasApiSessionToken()) {
      const res = await api.apiRevokeAllSessions(includeCurrent);
      if (!res?.success) {
        return { success: false, error: res?.error || 'Failed to terminate active sessions on server.' };
      }
      revokeAllLocalSessionsForHospital(
        hospitalId,
        currentSessionId,
        currentUser.name || currentUser.username,
        currentUser.role,
        includeCurrent
      );
      if (res.revokedCurrentSession || includeCurrent) {
        forceInvalidateCurrentSession();
        return { success: true, revokedCount: res.revokedCount ?? 0, revokedCurrent: true };
      }
      return { success: true, revokedCount: res.revokedCount ?? 0, revokedCurrent: false };
    }

    const localRes = revokeAllLocalSessionsForHospital(
      hospitalId,
      currentSessionId,
      currentUser.name || currentUser.username,
      currentUser.role,
      includeCurrent
    );
    if (localRes.revokedCurrent) {
      forceInvalidateCurrentSession();
      return { success: true, revokedCount: localRes.revokedCount, revokedCurrent: true };
    }
    return { success: true, revokedCount: localRes.revokedCount, revokedCurrent: false };
  };


  // Switch Role instantly (strictly scoped to current hospital business)
  const switchRole = (role: UserRole) => {
    if (!currentUser || currentUser.role === 'Super Admin') return;
    const currentHospId = currentUser.hospitalId || 'HOSP-001';
    const targetUser =
      users.find(
        (u) =>
          u.role === role &&
          u.status === 'ACTIVE' &&
          (u.hospitalId ? u.hospitalId === currentHospId : currentHospId === 'HOSP-001')
      ) ||
      users.find(
        (u) =>
          u.role === role &&
          (u.hospitalId ? u.hospitalId === currentHospId : currentHospId === 'HOSP-001')
      );
    if (targetUser) {
      setCurrentUser(targetUser);
      setPreviewRole(null);
      try {
        localStorage.setItem(STORAGE_KEY_AUTH_USER, JSON.stringify(targetUser));
      } catch (e) {}
      const targetRoute = ROLE_DEFAULT_ROUTES[role] || '/admin/dashboard';
      navigate(targetRoute);
    } else if (isAdminPortalRole(currentUser.role)) {
      // No staff user created yet in this business for the requested role -> safely preview instead of leaking another business's user
      setPreviewRole(role);
      navigate(ROLE_DEFAULT_ROUTES[role] || '/admin/dashboard');
    }
  };

  // Role Preview (Business Admin & Business Manager)
  const startRolePreview = (role: UserRole) => {
    if (!isAdminPortalRole(currentUser?.role)) return;
    setPreviewRole(role);
    navigate(ROLE_DEFAULT_ROUTES[role]);
  };

  const exitRolePreview = () => {
    setPreviewRole(null);
    if (isAdminPortalRole(currentUser?.role)) {
      navigate('/admin/dashboard');
    }
  };

  // Add User (Admin)
  const addUser = async (
    userData: Partial<AppUser>
  ): Promise<{ success: boolean; error?: string; user?: AppUser; mysqlSaved?: boolean }> => {
    if (!userData.username || !userData.name || !userData.role || !userData.password) {
      return { success: false, error: 'Name, username, role, and password are required.' };
    }

    const usernameLower = userData.username.trim().toLowerCase();
    const emailLower = (userData.email || '').trim().toLowerCase();

    // Uniqueness validation
    if (users.some((u) => u.username.toLowerCase() === usernameLower)) {
      return { success: false, error: `Username "${userData.username}" is already in use.` };
    }
    if (emailLower && users.some((u) => u.email.toLowerCase() === emailLower)) {
      return { success: false, error: `Email "${userData.email}" is already in use.` };
    }

    const targetHospitalId = userData.hospitalId || currentUser?.hospitalId || 'HOSP-001';

    // Governance Hierarchy Enforcement for Business Managers:
    // 1. Only Business Admin (or Super Admin) can create Business Managers
    // 2. Maximum of 2 Business Managers allowed per hospital business
    if (userData.role === 'Business Manager') {
      if (currentUser && currentUser.role !== 'Admin' && currentUser.role !== 'Super Admin') {
        return {
          success: false,
          error: 'Only the Business Admin can create Business Manager accounts.',
        };
      }
      const existingManagersCount = users.filter((u) => {
        if (u.role !== 'Business Manager') return false;
        return u.hospitalId ? u.hospitalId === targetHospitalId : targetHospitalId === 'HOSP-001';
      }).length;
      if (existingManagersCount >= MAX_BUSINESS_MANAGERS) {
        return {
          success: false,
          error: `Maximum limit reached: A hospital business can have up to ${MAX_BUSINESS_MANAGERS} Business Managers.`,
        };
      }
    }

    const maxExistingNum = users.reduce((max, u) => {
      const m = (u.id || '').match(/(\d+)$/);
      const num = m ? parseInt(m[1], 10) : 0;
      return num > max ? num : max;
    }, users.length);
    const nextIdNum = maxExistingNum + 1;
    let prefix = 'USR';
    if (userData.role === 'Doctor') prefix = 'DOC';
    else if (userData.role === 'Front Desk') prefix = 'FD';
    else if (userData.role === 'Nurse') prefix = 'NUR';
    else if (userData.role === 'Pharmacy') prefix = 'PHA';
    else if (userData.role === 'Laboratory') prefix = 'LAB';
    else if (userData.role === 'Business Manager') prefix = 'BM';

    const generatedId = `USR-${prefix}-${String(nextIdNum).padStart(3, '0')}`;
    const generatedEmployeeId = `${prefix}-${String(nextIdNum).padStart(4, '0')}`;
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newUser: AppUser = {
      id: userData.id || generatedId,
      name: userData.name.trim(),
      username: usernameLower,
      email: userData.email?.trim() || `${usernameLower}@hospital.demo`,
      password: userData.password,
      role: userData.role,
      department: userData.department || 'General Medicine',
      employeeId: userData.employeeId || generatedEmployeeId,
      status: userData.status || 'ACTIVE',
      phone: userData.phone || '+91 98400 00000',
      specialization: userData.specialization,
      room: userData.room,
      licenseNumber: userData.licenseNumber,
      shift: userData.shift,
      permissions: ROLE_PERMISSIONS[userData.role] || [],
      createdAt: userData.createdAt || `2026-10-05 ${timeStr}`,
      hospitalId: targetHospitalId,
    };

    // HOSTED MYSQL MODE: Write to MySQL FIRST — never create phantom local users if MySQL rejects
    if (api.API_BASE_URL) {
      try {
        const res = await api.apiCreateUser({
          name: newUser.name,
          username: newUser.username,
          email: newUser.email,
          role: newUser.role,
          department: newUser.department,
          employeeId: newUser.employeeId,
          phone: newUser.phone,
          password: userData.password,
          specialization: newUser.specialization,
          room: newUser.room,
          hospitalId: targetHospitalId,
        });

        if (!res || !res.success || !res.user) {
          return {
            success: false,
            mysqlSaved: false,
            error: res?.error || 'Failed to save user to MySQL database.',
          };
        }

        const savedUser: AppUser = {
          ...newUser,
          id: String(res.user.id),
          employeeId: res.user.employeeId || newUser.employeeId,
          hospitalId: res.user.hospitalId || targetHospitalId,
          password: '••••••••',
        };
        setUsers((prev) => [savedUser, ...prev]);
        return {
          success: true,
          user: savedUser,
          mysqlSaved: true,
        };
      } catch (err: any) {
        return {
          success: false,
          mysqlSaved: false,
          error: err?.message || 'Network error while saving user to MySQL.',
        };
      }
    }

    // STANDALONE LOCAL PREVIEW MODE
    setUsers((prev) => [newUser, ...prev]);
    return {
      success: true,
      user: newUser,
      mysqlSaved: false,
    };
  };

  const updateUser = async (userId: string, data: Partial<AppUser>): Promise<boolean> => {
    const isMatch = (u: AppUser, idOrName: string) => {
      if (!idOrName) return false;
      const target = idOrName.toLowerCase().trim();
      const uId = (u.id || '').toLowerCase().trim();
      const uName = (u.username || '').toLowerCase().trim();
      const uEmp = (u.employeeId || '').toLowerCase().trim();
      if (uId === target || uName === target || uEmp === target) return true;
      if (target.startsWith('usr-') && uId === target.replace('usr-', '')) return true;
      if (uId.startsWith('usr-') && target === uId.replace('usr-', '')) return true;
      if (target.startsWith('emp-') && uEmp === target) return true;
      return false;
    };

    const belongsToCurrentTenant = (u: AppUser) => {
      if (!currentUser || currentUser.role === 'Super Admin') return true;
      const currentHospId = currentUser.hospitalId || 'HOSP-001';
      return u.hospitalId ? u.hospitalId === currentHospId : currentHospId === 'HOSP-001';
    };

    let targetUser: AppUser | undefined = users.find((u) => isMatch(u, userId) && belongsToCurrentTenant(u));
    if (!targetUser) {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_USERS);
        if (saved) {
          const parsed: AppUser[] = JSON.parse(saved);
          targetUser = parsed.find((u) => isMatch(u, userId) && belongsToCurrentTenant(u));
        }
      } catch (e) {}
    }

    if (!targetUser) {
      return false;
    }

    // Governance protection: Business Manager sits below Business Admin and cannot modify/deactivate the Business Admin
    if (currentUser?.role === 'Business Manager' && targetUser.role === 'Admin') {
      return false;
    }

    // 1. Immediately update local state and localStorage
    setUsers((prev) => {
      const nextUsers = prev.map((u) => {
        if (!isMatch(u, userId) || !belongsToCurrentTenant(u)) return u;
        const updated = { ...u, ...data };
        if (data.role && data.role !== u.role) {
          updated.permissions = ROLE_PERMISSIONS[data.role];
        }
        return updated;
      });

      try {
        localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(nextUsers));
      } catch (e) {}

      return nextUsers;
    });

    if (currentUser && isMatch(currentUser, userId)) {
      const updatedCurrent = { ...currentUser, ...data };
      setCurrentUser(updatedCurrent);
      try {
        localStorage.setItem(STORAGE_KEY_AUTH_USER, JSON.stringify(updatedCurrent));
      } catch (e) {}
    }

    // 2. Persist to Hostinger MySQL Backend API
    const userToSave = targetUser;
    if (userToSave) {
      try {
        const res = await api.apiUpdateUser({
          id: userToSave.id,
          username: userToSave.username,
          employeeId: userToSave.employeeId,
          status: data.status,
          password: data.password,
          name: data.name,
        });

        if (res && res.success) {
          console.log(`[Hostinger DB Sync] User "${userToSave.username}" updated successfully to status:`, data.status || 'saved');
          return true;
        } else {
          console.warn('[Hostinger DB Sync] API returned warning:', res?.error);
          return false;
        }
      } catch (err) {
        console.warn('[Hostinger DB Sync] Network error syncing user update:', err);
        return false;
      }
    }
    return true;
  };

  const deactivateUser = (userId: string): Promise<boolean> => {
    return updateUser(userId, { status: 'INACTIVE' });
  };

  const activateUser = (userId: string): Promise<boolean> => {
    return updateUser(userId, { status: 'ACTIVE' });
  };

  // Delete User (strictly scoped to current tenant unless Super Admin)
  const deleteUser = async (userId: string): Promise<boolean> => {
    const target = users.find((u) => u.id === userId);
    if (!target || target.role === 'Super Admin') return false;
    // Governance protection: Business Manager cannot delete Business Admin
    if (currentUser?.role === 'Business Manager' && target.role === 'Admin') return false;
    if (currentUser && currentUser.role !== 'Super Admin') {
      const currentHospId = currentUser.hospitalId || 'HOSP-001';
      const sameTenant = target.hospitalId ? target.hospitalId === currentHospId : currentHospId === 'HOSP-001';
      if (!sameTenant) return false;
    }
    const remaining = users.filter((u) => u.id !== userId);
    setUsers(remaining);
    try {
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(remaining));
    } catch (e) {}

    try {
      await api.apiUpdateUserStatus({
        id: target.id,
        username: target.username,
        employeeId: target.employeeId,
        status: 'INACTIVE',
      });
    } catch (e) {}
    return true;
  };

  // Delete all users belonging to a deleted hospital business
  const deleteUsersForHospital = async (hospitalId: string, adminUsername?: string, adminEmail?: string): Promise<boolean> => {
    // Record into persistent deleted tombstones
    try {
      const rawU = localStorage.getItem('pulse_emr_deleted_usernames_v5');
      const delUserSet = new Set<string>(rawU ? JSON.parse(rawU) : []);
      if (adminUsername) delUserSet.add(adminUsername.toLowerCase());
      if (adminEmail) delUserSet.add(adminEmail.toLowerCase());
      localStorage.setItem('pulse_emr_deleted_usernames_v5', JSON.stringify(Array.from(delUserSet)));

      const rawH = localStorage.getItem('pulse_emr_deleted_hospitals_v5');
      const delHospSet = new Set<string>(rawH ? JSON.parse(rawH) : []);
      delHospSet.add(hospitalId);
      localStorage.setItem('pulse_emr_deleted_hospitals_v5', JSON.stringify(Array.from(delHospSet)));
    } catch (e) {}

    const toRemove = users.filter((u) => {
      if (u.role === 'Super Admin') return false;
      if (u.hospitalId === hospitalId) return true;
      if (adminUsername && u.username.toLowerCase() === adminUsername.toLowerCase()) return true;
      if (adminEmail && u.email.toLowerCase() === adminEmail.toLowerCase()) return true;
      return false;
    });

    const remaining = users.filter((u) => !toRemove.some((rem) => rem.id === u.id));
    setUsers(remaining);
    try {
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(remaining));
    } catch (e) {}

    // Invalidate session if current user was deleted
    if (currentUser && toRemove.some((rem) => rem.id === currentUser.id)) {
      logout();
    }

    // Persist status change to backend so they do not resurrect on refresh
    for (const u of toRemove) {
      try {
        await api.apiUpdateUserStatus({
          id: u.id,
          username: u.username,
          employeeId: u.employeeId,
          status: 'INACTIVE',
        });
      } catch (e) {}
    }
    return true;
  };

  const resetUserPassword = (userId: string, newPassword: string) => {
    updateUser(userId, { password: newPassword });
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser) return { success: false, error: 'Not authenticated.' };
    if (newPassword.length < 8) {
      return { success: false, error: 'New password must be at least 8 characters.' };
    }

    if (api.API_BASE_URL) {
      const res = await api.apiChangePassword(currentUser.id, newPassword);
      if (!res?.success) {
        return { success: false, error: res?.error || 'Failed to update password on server.' };
      }
      return { success: true };
    }

    if (currentUser.password && currentUser.password !== '••••••••' && currentUser.password !== currentPassword) {
      return { success: false, error: 'Current password does not match.' };
    }

    await updateUser(currentUser.id, { password: newPassword });
    return { success: true };
  };

  const updateProfile = (data: Partial<AppUser>) => {
    if (!currentUser) return;
    // Don't allow changing role or status from profile
    const { role, status, permissions, ...allowed } = data;
    updateUser(currentUser.id, allowed);
  };

  const createInitialAdmin = (data?: { name?: string; username?: string; email?: string; password?: string }) => {
    const adminUser = {
      name: data?.name?.trim() || 'Hospital Administrator',
      username: (data?.username?.trim() || 'admin').toLowerCase(),
      email: data?.email?.trim() || 'admin@hospital.org',
      password: data?.password || 'admin123',
      role: 'Admin' as UserRole,
      department: 'Hospital Administration',
    };
    addUser(adminUser).then((res) => {
      if (res.success && res.user) {
        setCurrentUser(res.user);
        try {
          localStorage.setItem(STORAGE_KEY_AUTH_USER, JSON.stringify(res.user));
        } catch (e) {}
        navigate('/admin/dashboard');
      }
    });
    return { success: true };
  };

  const dismissSessionWarning = () => {
    setIsSessionWarningOpen(false);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        users,
        isAuthenticated: !!currentUser,
        previewRole,
        effectiveRole,
        effectiveUser,
        currentRoute,
        navigate,
        login,
        logout,
        switchRole,
        startRolePreview,
        exitRolePreview,
        hasPermission,
        canAccessRoute,
        addUser,
        refreshUsersFromBackend,
        updateUser,
        deactivateUser,
        activateUser,
        deleteUser,
        deleteUsersForHospital,
        resetUserPassword,
        changePassword,
        updateProfile,
        createInitialAdmin,
        isSessionWarningOpen,
        dismissSessionWarning,
        currentSessionId,
        revokeSessionById,
        revokeAllSessions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
