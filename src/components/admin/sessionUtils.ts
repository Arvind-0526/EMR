import { AppUser, getRoleDisplayLabel } from '../../types/auth';
import {
  ActiveSessionsSummary,
  AuthSessionRecord,
  LoginEvent,
  LoginHistoryRecord,
} from '../../types/admin';

export const STORAGE_KEY_SESSIONS = 'pulse_emr_sessions_v5';
export const STORAGE_KEY_TAB_SESSION_ID = 'pulse_emr_tab_session_id_v5';
export const SESSION_MAX_LIFETIME_MS = 8 * 60 * 60 * 1000; // 8 hours max absolute lifetime
export const SESSION_DEFAULT_IDLE_MINUTES = 30;

export type SessionDateRangePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

export interface ParsedDeviceDetails {
  deviceOs: string;
  browser: string;
  deviceType: 'PC / Desktop' | 'Mobile / Tablet';
}

/**
 * Parses a browser User-Agent string into OS, browser, and device category.
 */
export function parseBrowserAndDevice(uaRaw?: string): ParsedDeviceDetails {
  const ua = uaRaw || (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  let deviceOs = 'Unknown OS';
  let browser = 'Web Browser';
  let deviceType: 'PC / Desktop' | 'Mobile / Tablet' = 'PC / Desktop';

  if (/iPhone|iPad|iPod/i.test(ua)) {
    deviceOs = /iPad/i.test(ua) ? 'iPadOS' : 'iOS';
    deviceType = 'Mobile / Tablet';
  } else if (/Android/i.test(ua)) {
    const match = ua.match(/Android\s*([0-9]+)?/i);
    deviceOs = match?.[1] ? `Android ${match[1]}` : 'Android';
    deviceType = 'Mobile / Tablet';
  } else if (/Windows NT 10\.0/i.test(ua)) {
    // Distinguish Windows 11 when platform hints exist, otherwise clean Windows 11 / 10 label
    deviceOs = 'Windows 11';
  } else if (/Windows NT 6\.3/i.test(ua)) {
    deviceOs = 'Windows 8.1';
  } else if (/Windows/i.test(ua)) {
    deviceOs = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    deviceOs = 'macOS';
  } else if (/CrOS/i.test(ua)) {
    deviceOs = 'ChromeOS';
  } else if (/Linux/i.test(ua)) {
    deviceOs = 'Linux';
  }

  if (/Edg\//i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/Firefox\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Chrome\/|CriOS/i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari\//i.test(ua)) {
    browser = 'Safari';
  }

  return { deviceOs, browser, deviceType };
}

/**
 * Strips any parenthetical label from stored IP strings (e.g., "127.0.0.1 (Workstation)" -> "127.0.0.1").
 */
export function normalizeIpAddress(ipRaw?: string): string {
  if (!ipRaw) return '127.0.0.1';
  const cleaned = ipRaw.replace(/\s*\(.*?\)\s*/g, '').trim();
  return cleaned || '127.0.0.1';
}

/**
 * Classifies an IP address into Local Network, Hospital Network (RFC1918), or External Network.
 */
export function classifyNetworkLocation(ipRaw?: string): string {
  const ip = normalizeIpAddress(ipRaw);
  if (ip === '127.0.0.1' || ip === '::1' || ip.toLowerCase().includes('localhost')) {
    return 'Local Network';
  }
  if (
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)
  ) {
    return 'Hospital Network';
  }
  return 'External Network';
}

/**
 * Parses timestamps in ISO-8601 or MySQL "YYYY-MM-DD HH:mm(:ss)" format into a Date object.
 */
export function parseSessionTimestamp(raw?: string | null): Date | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const isoCandidate = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const d = new Date(isoCandidate);
  if (!Number.isNaN(d.getTime())) return d;
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Formats a timestamp to match the reference UI: "Nov 24, 2026 10:24 AM".
 */
export function formatSessionDateTime(raw?: string | null): string {
  const d = parseSessionTimestamp(raw);
  if (!d) return raw || '—';
  const month = d.toLocaleString('en-US', { month: 'short' });
  const day = String(d.getDate()).padStart(2, '0');
  const year = d.getFullYear();
  const time = d.toLocaleString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${month} ${day}, ${year} ${time}`;
}

/**
 * Formats duration in compact readable form: "2h 36m", "14m", "< 1m".
 */
export function formatDurationCompact(
  startRaw?: string | null,
  endRaw?: string | null,
  fallbackSeconds?: number | null,
  nowMs: number = Date.now()
): string {
  let totalSec: number | null = null;
  if (typeof fallbackSeconds === 'number' && !Number.isNaN(fallbackSeconds) && fallbackSeconds >= 0) {
    totalSec = Math.floor(fallbackSeconds);
  } else {
    const start = parseSessionTimestamp(startRaw);
    if (start) {
      const end = endRaw ? parseSessionTimestamp(endRaw) : new Date(nowMs);
      if (end) {
        totalSec = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
      }
    }
  }
  if (totalSec === null) return '—';
  if (totalSec < 60) return '< 1m';
  const totalMin = Math.floor(totalSec / 60);
  const hours = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

/**
 * Formats last activity timestamp into relative text: "Just now", "2 min ago", "1h ago".
 */
export function formatRelativeActivity(
  lastActivityRaw?: string | null,
  nowMs: number = Date.now()
): string {
  const d = parseSessionTimestamp(lastActivityRaw);
  if (!d) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - d.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

/**
 * Checks if a timestamp falls within the selected date range preset.
 */
export function matchesSessionDateRange(
  rawTimestamp: string | null | undefined,
  preset: SessionDateRangePreset,
  customStart?: string,
  customEnd?: string
): boolean {
  if (preset === 'all') return true;
  const d = parseSessionTimestamp(rawTimestamp);
  if (!d) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (preset === 'today') {
    return d >= startOfToday && d <= endOfToday;
  }
  if (preset === '7d') {
    const start = new Date(startOfToday);
    start.setDate(start.getDate() - 6);
    return d >= start && d <= endOfToday;
  }
  if (preset === '30d') {
    const start = new Date(startOfToday);
    start.setDate(start.getDate() - 29);
    return d >= start && d <= endOfToday;
  }
  if (preset === 'custom') {
    if (!customStart && !customEnd) return true;
    const start = customStart ? new Date(`${customStart}T00:00:00`) : new Date(0);
    const end = customEnd ? new Date(`${customEnd}T23:59:59.999`) : new Date(8640000000000000);
    return d >= start && d <= end;
  }
  return true;
}

/**
 * Reads the configured idle session timeout (in minutes) from Hospital Settings storage.
 */
export function getHospitalIdleTimeoutMinutesFromStorage(hospitalId: string = 'HOSP-001'): number {
  try {
    const key = `pulse_emr_admin_v5_settings_${hospitalId}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      const val = Number(parsed?.sessionTimeoutMinutes);
      if (Number.isFinite(val) && val >= 5 && val <= 480) {
        return Math.floor(val);
      }
    }
  } catch {
    // Fallback to default
  }
  return SESSION_DEFAULT_IDLE_MINUTES;
}

/**
 * Emits a Software Access Audit Log entry into NexeraWe EMR's System Audit Logs store.
 */
export function dispatchSessionAuditEvent(
  action: string,
  details: string,
  actorName: string,
  actorRole: string,
  hospitalId: string
): void {
  if (typeof window === 'undefined') return;
  if (actorRole === 'Super Admin' || actorName.toLowerCase().includes('superadmin')) return;
  try {
    window.dispatchEvent(
      new CustomEvent('pulse-emr-audit-log', {
        detail: {
          action,
          details,
          user: actorName,
          role: getRoleDisplayLabel(actorRole as any),
          hospitalId: hospitalId || 'HOSP-001',
        },
      })
    );
  } catch {
    // Non-fatal
  }
}

/**
 * Loads non-secret session metadata records for standalone local mode.
 * NOTE: Raw authentication / CSRF tokens are NEVER stored in localStorage.
 */
export function loadLocalSessions(): AuthSessionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SESSIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalSessions(records: AuthSessionRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_SESSIONS, JSON.stringify(records.slice(0, 300)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulse-emr-sessions-updated'));
    }
  } catch {
    // Ignore quota errors
  }
}

/**
 * Enforces idle timeout (from Hospital Settings) and 8-hour absolute max lifetime locally.
 */
export function expireLocalSessions(hospitalId: string = 'HOSP-001'): AuthSessionRecord[] {
  const sessions = loadLocalSessions();
  if (sessions.length === 0) return sessions;

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const idleMs = getHospitalIdleTimeoutMinutesFromStorage(hospitalId) * 60 * 1000;
  let changed = false;

  const updated = sessions.map((s) => {
    if (s.status !== 'ACTIVE') return s;
    const expDate = parseSessionTimestamp(s.expiresAt);
    const lastActDate = parseSessionTimestamp(s.lastActivityAt) || parseSessionTimestamp(s.loginTime);
    const expiredByAbsolute = expDate ? expDate.getTime() <= nowMs : false;
    const expiredByIdle = lastActDate ? nowMs - lastActDate.getTime() >= idleMs : false;

    if (expiredByAbsolute || expiredByIdle) {
      changed = true;
      return {
        ...s,
        status: 'EXPIRED' as const,
        logoutTime: s.logoutTime || nowIso,
        revokedBy: 'System (Session Expired)',
      };
    }
    return s;
  });

  if (changed) {
    saveLocalSessions(updated);
  }
  return updated;
}

/**
 * Creates a new non-secret local session metadata entry upon login.
 */
export function createLocalSessionRecord(
  user: AppUser,
  overrideSessionId?: string
): AuthSessionRecord | null {
  if (user.role === 'Super Admin' || user.username.toLowerCase() === 'superadmin') {
    return null;
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresIso = new Date(nowMs + SESSION_MAX_LIFETIME_MS).toISOString();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Browser';
  const parsed = parseBrowserAndDevice(ua);
  const ip = '127.0.0.1';
  const sessionId =
    overrideSessionId ||
    `SES-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  const record: AuthSessionRecord = {
    id: sessionId,
    userId: user.id,
    hospitalId: user.hospitalId || 'HOSP-001',
    userName: user.name || user.username,
    username: user.username,
    role: getRoleDisplayLabel(user.role),
    ipAddress: ip,
    userAgent: ua.slice(0, 300),
    deviceOs: parsed.deviceOs,
    browser: parsed.browser,
    deviceType: parsed.deviceType,
    locationNetwork: classifyNetworkLocation(ip),
    status: 'ACTIVE',
    loginTime: nowIso,
    logoutTime: null,
    lastActivityAt: nowIso,
    expiresAt: expiresIso,
    revokedBy: null,
  };

  const existing = expireLocalSessions(record.hospitalId);
  const filtered = existing.filter((s) => s.id !== sessionId);
  saveLocalSessions([record, ...filtered]);

  try {
    sessionStorage.setItem(STORAGE_KEY_TAB_SESSION_ID, sessionId);
  } catch {
    // Ignore
  }

  return record;
}

/**
 * Replaces a local temporary session ID with the authoritative backend session ID once API login resolves.
 */
export function upgradeLocalSessionId(
  oldId: string,
  newId: string,
  meta?: Partial<AuthSessionRecord>
): void {
  const existing = loadLocalSessions();
  const updated = existing.map((s) =>
    s.id === oldId
      ? {
          ...s,
          id: newId,
          ipAddress: meta?.ipAddress || s.ipAddress,
          deviceOs: meta?.deviceOs || s.deviceOs,
          browser: meta?.browser || s.browser,
          deviceType: meta?.deviceType || s.deviceType,
          locationNetwork: meta?.locationNetwork || s.locationNetwork,
          expiresAt: meta?.expiresAt || s.expiresAt,
        }
      : s
  );
  saveLocalSessions(updated);
  try {
    sessionStorage.setItem(STORAGE_KEY_TAB_SESSION_ID, newId);
  } catch {
    // Ignore
  }
}

/**
 * Updates lastActivityAt on an active local session.
 */
export function touchLocalSessionActivity(sessionId: string): boolean {
  const sessions = loadLocalSessions();
  const target = sessions.find((s) => s.id === sessionId);
  if (!target || target.status !== 'ACTIVE') return false;
  const nowIso = new Date().toISOString();
  const updated = sessions.map((s) =>
    s.id === sessionId ? { ...s, lastActivityAt: nowIso } : s
  );
  saveLocalSessions(updated);
  return true;
}

/**
 * Terminates a single session locally and returns whether it matched the caller's session.
 */
export function revokeLocalSessionRecord(
  sessionId: string,
  actorName: string,
  actorRole: string,
  currentSessionId: string | null
): { revoked: boolean; target?: AuthSessionRecord; wasCurrent: boolean } {
  const sessions = loadLocalSessions();
  const target = sessions.find((s) => s.id === sessionId);
  if (!target || target.status !== 'ACTIVE') {
    return { revoked: false, wasCurrent: false };
  }

  const wasCurrent = currentSessionId !== null && sessionId === currentSessionId;
  const nowIso = new Date().toISOString();
  const nextStatus = wasCurrent ? 'LOGGED_OUT' : 'REVOKED';

  const updated = sessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          status: nextStatus as 'LOGGED_OUT' | 'REVOKED',
          logoutTime: nowIso,
          revokedBy: actorName,
        }
      : s
  );
  saveLocalSessions(updated);

  dispatchSessionAuditEvent(
    wasCurrent ? 'User Logout' : 'Session Revoked',
    wasCurrent
      ? `${actorName} ended their active session on ${target.deviceOs} · ${target.browser}.`
      : `${actorName} terminated active session for ${target.userName} (${target.role}) on ${target.deviceOs} · ${target.browser} (${target.ipAddress}).`,
    actorName,
    actorRole,
    target.hospitalId
  );

  return { revoked: true, target, wasCurrent };
}

/**
 * Terminates all active sessions in a hospital tenant locally (optionally excluding current session).
 */
export function revokeAllLocalSessionsForHospital(
  hospitalId: string,
  currentSessionId: string | null,
  actorName: string,
  actorRole: string,
  includeCurrent: boolean
): { revokedCount: number; revokedCurrent: boolean } {
  const sessions = loadLocalSessions();
  const nowIso = new Date().toISOString();
  let revokedCount = 0;
  let revokedCurrent = false;

  const updated = sessions.map((s) => {
    if (s.status !== 'ACTIVE') return s;
    const sameTenant = s.hospitalId ? s.hospitalId === hospitalId : hospitalId === 'HOSP-001';
    if (!sameTenant) return s;
    if (s.role === 'Super Admin') return s;
    const isCurrent = currentSessionId !== null && s.id === currentSessionId;
    if (!includeCurrent && isCurrent) return s;

    revokedCount += 1;
    if (isCurrent) revokedCurrent = true;

    return {
      ...s,
      status: (isCurrent ? 'LOGGED_OUT' : 'REVOKED') as 'LOGGED_OUT' | 'REVOKED',
      logoutTime: nowIso,
      revokedBy: actorName,
    };
  });

  if (revokedCount > 0) {
    saveLocalSessions(updated);
    dispatchSessionAuditEvent(
      'Session Revoked',
      `${actorName} terminated ${revokedCount} active hospital session(s) (${
        includeCurrent ? 'all devices including current' : 'all other devices'
      }).`,
      actorName,
      actorRole,
      hospitalId
    );
  }

  return { revokedCount, revokedCurrent };
}

/**
 * Computes Active Sessions list + KPI summary cards strictly for the active hospital tenant.
 */
export function buildLocalActiveSessions(
  hospitalId: string,
  currentSessionId: string | null,
  nowMs: number = Date.now()
): { summary: ActiveSessionsSummary; sessions: AuthSessionRecord[] } {
  const all = expireLocalSessions(hospitalId);
  const active = all
    .filter((s) => {
      if (s.status !== 'ACTIVE') return false;
      if (s.role === 'Super Admin' || s.username.toLowerCase() === 'superadmin') return false;
      return s.hospitalId ? s.hospitalId === hospitalId : hospitalId === 'HOSP-001';
    })
    .map((s) => {
      const start = parseSessionTimestamp(s.loginTime);
      const lastAct = parseSessionTimestamp(s.lastActivityAt) || start;
      return {
        ...s,
        role: s.role === 'Admin' ? 'Business Admin' : s.role,
        ipAddress: normalizeIpAddress(s.ipAddress),
        durationSeconds: start ? Math.max(0, Math.floor((nowMs - start.getTime()) / 1000)) : 0,
        lastActivitySecondsAgo: lastAct ? Math.max(0, Math.floor((nowMs - lastAct.getTime()) / 1000)) : 0,
        isCurrentSession: currentSessionId !== null && s.id === currentSessionId,
      };
    })
    .sort((a, b) => {
      const ta = parseSessionTimestamp(a.lastActivityAt)?.getTime() || 0;
      const tb = parseSessionTimestamp(b.lastActivityAt)?.getTime() || 0;
      return tb - ta;
    });

  const uniqueUsers = new Set(active.map((s) => s.userId || s.username));
  const uniqueDevices = new Set(
    active.map((s) => `${s.ipAddress}|${s.deviceOs}|${s.browser}`)
  );

  return {
    summary: {
      activeSessions: active.length,
      uniqueUsers: uniqueUsers.size,
      devices: uniqueDevices.size,
    },
    sessions: active,
  };
}

/**
 * Builds unified Login History rows from local sessions + historical loginEvents (including failures/lockouts).
 */
export function buildLocalLoginHistory(
  hospitalId: string,
  loginEvents: LoginEvent[],
  currentSessionId: string | null,
  nowMs: number = Date.now()
): LoginHistoryRecord[] {
  const sessions = expireLocalSessions(hospitalId).filter((s) => {
    if (s.role === 'Super Admin' || s.username.toLowerCase() === 'superadmin') return false;
    return s.hospitalId ? s.hospitalId === hospitalId : hospitalId === 'HOSP-001';
  });

  const knownSessionIds = new Set(sessions.map((s) => s.id));
  const records: LoginHistoryRecord[] = [];

  for (const s of sessions) {
    const start = parseSessionTimestamp(s.loginTime);
    const end = s.status === 'ACTIVE' ? new Date(nowMs) : parseSessionTimestamp(s.logoutTime);
    const lastAct = parseSessionTimestamp(s.lastActivityAt) || start;
    records.push({
      id: s.id,
      recordType: 'SESSION',
      userId: s.userId,
      hospitalId: s.hospitalId,
      userName: s.userName,
      username: s.username,
      role: s.role === 'Admin' ? 'Business Admin' : s.role,
      ipAddress: normalizeIpAddress(s.ipAddress),
      userAgent: s.userAgent,
      deviceOs: s.deviceOs,
      browser: s.browser,
      deviceType: s.deviceType,
      locationNetwork: s.locationNetwork || classifyNetworkLocation(s.ipAddress),
      status: s.status,
      loginTime: s.loginTime,
      logoutTime: s.logoutTime,
      lastActivityAt: s.lastActivityAt,
      expiresAt: s.expiresAt,
      revokedBy: s.revokedBy || null,
      durationSeconds:
        start && end ? Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000)) : null,
      lastActivitySecondsAgo: lastAct
        ? Math.max(0, Math.floor((nowMs - lastAct.getTime()) / 1000))
        : null,
      isCurrentSession: currentSessionId !== null && s.id === currentSessionId,
      failureReason: null,
    });
  }

  // Include failed logins, lockouts, and legacy pre-upgrade login events that don't have an auth_session row
  for (const evt of loginEvents) {
    if (
      evt.role === 'Super Admin' ||
      (evt.identifierSubmitted || '').toLowerCase() === 'superadmin' ||
      (evt.userName && evt.userName.toLowerCase().includes('super admin'))
    ) {
      continue;
    }
    const sameTenant = evt.hospitalId ? evt.hospitalId === hospitalId : hospitalId === 'HOSP-001';
    if (!sameTenant) continue;

    // Skip events already represented by an auth_session record
    if (evt.sessionId && knownSessionIds.has(evt.sessionId)) continue;

    const evtType = String(evt.eventType);
    const isFailure = evtType === 'LOGIN_FAILURE' || evtType === 'LOGIN_FAILED';
    const isLocked = evtType === 'ACCOUNT_LOCKED';
    const isLegacySuccess = evtType === 'LOGIN_SUCCESS';

    // Only pull in failure/lockout OR legacy LOGIN_SUCCESS that pre-dated session tracking
    if (!isFailure && !isLocked && !isLegacySuccess) continue;

    // Avoid duplicating a session created within 3 seconds of a LOGIN_SUCCESS event for the same user
    if (isLegacySuccess) {
      const evtTs = parseSessionTimestamp(evt.occurredAt)?.getTime() || 0;
      const matchedSession = sessions.some((s) => {
        const sTs = parseSessionTimestamp(s.loginTime)?.getTime() || 0;
        const sameUser =
          (evt.userId && s.userId === evt.userId) ||
          (evt.identifierSubmitted &&
            s.username.toLowerCase() === evt.identifierSubmitted.toLowerCase());
        return sameUser && Math.abs(sTs - evtTs) < 65000;
      });
      if (matchedSession) continue;
    }

    const parsed = evt.deviceOs && evt.browser
      ? {
          deviceOs: evt.deviceOs,
          browser: evt.browser,
          deviceType: (evt.deviceType || 'PC / Desktop') as 'PC / Desktop' | 'Mobile / Tablet',
        }
      : parseBrowserAndDevice(evt.userAgent);
    const ip = normalizeIpAddress(evt.ipAddress);

    records.push({
      id: evt.id,
      recordType: isLocked ? 'ACCOUNT_LOCKED' : isFailure ? 'LOGIN_FAILURE' : 'SESSION',
      userId: evt.userId || '',
      hospitalId: evt.hospitalId || hospitalId,
      userName: evt.userName || evt.identifierSubmitted || 'Unknown User',
      username: evt.identifierSubmitted || '',
      role: evt.role === 'Admin' ? 'Business Admin' : evt.role || 'Unverified',
      ipAddress: ip,
      userAgent: evt.userAgent || '',
      deviceOs: parsed.deviceOs,
      browser: parsed.browser,
      deviceType: parsed.deviceType,
      locationNetwork: evt.locationNetwork || classifyNetworkLocation(ip),
      status: isLocked ? 'LOCKED' : isFailure ? 'FAILED' : 'LOGGED_OUT',
      loginTime: evt.occurredAt,
      logoutTime: isLegacySuccess ? evt.occurredAt : null,
      lastActivityAt: evt.occurredAt,
      expiresAt: null,
      revokedBy: null,
      durationSeconds: null,
      lastActivitySecondsAgo: null,
      isCurrentSession: false,
      failureReason: isFailure || isLocked ? evt.failureReasonCode || 'Invalid credentials' : null,
    });
  }

  return records.sort((a, b) => {
    const ta = parseSessionTimestamp(a.loginTime)?.getTime() || 0;
    const tb = parseSessionTimestamp(b.loginTime)?.getTime() || 0;
    return tb - ta;
  });
}
