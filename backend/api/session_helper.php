<?php
/**
 * NexeraWe EMR — Server-Side Session Lifecycle, Security & CSRF Helper
 * Enforces SHA-256 token verification, idle timeout from hospital_settings,
 * 8-hour absolute max lifetime, CSRF validation, and Business Admin/Manager RBAC.
 */

const SESSION_MAX_LIFETIME_HOURS = 8;
const SESSION_DEFAULT_IDLE_MINUTES = 30;
const SESSION_COOKIE_NAME = 'nexerawe_emr_session';

/**
 * Inspects table columns safely with native PDO prepared statements (ATTR_EMULATE_PREPARES => false).
 * Avoids MySQL's unsupported `SHOW COLUMNS ... LIKE :param` syntax error.
 */
function getTableColumns(PDO $pdo, string $table, bool $refresh = false): array {
    static $cache = [];
    $key = strtolower(trim($table));
    if (!$refresh && isset($cache[$key])) {
        return $cache[$key];
    }

    try {
        $stmt = $pdo->prepare(
            'SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tbl
             ORDER BY ORDINAL_POSITION ASC'
        );
        $stmt->execute([':tbl' => $table]);
        $cols = $stmt->fetchAll(PDO::FETCH_COLUMN);
        if (is_array($cols) && count($cols) > 0) {
            $cache[$key] = array_map('strval', $cols);
            return $cache[$key];
        }
    } catch (Throwable $e) {
        // Fallback below if INFORMATION_SCHEMA access is restricted
    }

    if (preg_match('/^[a-zA-Z0-9_]+$/', $table)) {
        try {
            $cols = $pdo->query("SHOW COLUMNS FROM `{$table}`")->fetchAll(PDO::FETCH_COLUMN);
            if (is_array($cols)) {
                $cache[$key] = array_map('strval', $cols);
                return $cache[$key];
            }
        } catch (Throwable $e) {
            // Table does not exist
        }
    }

    $cache[$key] = [];
    return [];
}

function tableHasColumn(PDO $pdo, string $table, string $column, bool $refresh = false): bool {
    return in_array($column, getTableColumns($pdo, $table, $refresh), true);
}

function tableExists(PDO $pdo, string $table): bool {
    return count(getTableColumns($pdo, $table)) > 0;
}

/**
 * Safely ensures enhanced columns exist on auth_sessions and login_events
 * so existing Hostinger MySQL deployments upgrade cleanly on first call.
 */
function ensureSessionSchema(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;

    try {
        $cols = $pdo->query("SHOW COLUMNS FROM auth_sessions")->fetchAll(PDO::FETCH_COLUMN);
        $missing = [];
        if (!in_array('hospital_id', $cols, true)) $missing[] = "ADD COLUMN hospital_id VARCHAR(50) NULL AFTER user_id";
        if (!in_array('user_name', $cols, true)) $missing[] = "ADD COLUMN user_name VARCHAR(150) NOT NULL DEFAULT '' AFTER hospital_id";
        if (!in_array('role', $cols, true)) $missing[] = "ADD COLUMN role VARCHAR(50) NOT NULL DEFAULT 'Staff' AFTER user_name";
        if (!in_array('csrf_token_hash', $cols, true)) $missing[] = "ADD COLUMN csrf_token_hash CHAR(64) NOT NULL DEFAULT '' AFTER session_token_hash";
        if (!in_array('device_os', $cols, true)) $missing[] = "ADD COLUMN device_os VARCHAR(80) NOT NULL DEFAULT 'Unknown OS' AFTER user_agent";
        if (!in_array('browser', $cols, true)) $missing[] = "ADD COLUMN browser VARCHAR(80) NOT NULL DEFAULT 'Web Browser' AFTER device_os";
        if (!in_array('device_type', $cols, true)) $missing[] = "ADD COLUMN device_type VARCHAR(40) NOT NULL DEFAULT 'PC / Desktop' AFTER browser";
        if (!in_array('location_network', $cols, true)) $missing[] = "ADD COLUMN location_network VARCHAR(100) NOT NULL DEFAULT 'Local Network' AFTER device_type";
        if (!in_array('status', $cols, true)) $missing[] = "ADD COLUMN status ENUM('ACTIVE','LOGGED_OUT','REVOKED','EXPIRED') NOT NULL DEFAULT 'ACTIVE' AFTER location_network";
        if (!in_array('revoked_by', $cols, true)) $missing[] = "ADD COLUMN revoked_by VARCHAR(150) NULL AFTER revoked_at";
        if (!empty($missing)) {
            $pdo->exec("ALTER TABLE auth_sessions " . implode(', ', $missing));
        }

        $leCols = $pdo->query("SHOW COLUMNS FROM login_events")->fetchAll(PDO::FETCH_COLUMN);
        $leMissing = [];
        if (!in_array('session_id', $leCols, true)) $leMissing[] = "ADD COLUMN session_id VARCHAR(64) NULL AFTER id";
        if (!in_array('hospital_id', $leCols, true)) $leMissing[] = "ADD COLUMN hospital_id VARCHAR(50) NULL AFTER user_id";
        if (!in_array('device_os', $leCols, true)) $leMissing[] = "ADD COLUMN device_os VARCHAR(80) NULL AFTER user_agent";
        if (!in_array('browser', $leCols, true)) $leMissing[] = "ADD COLUMN browser VARCHAR(80) NULL AFTER device_os";
        if (!in_array('device_type', $leCols, true)) $leMissing[] = "ADD COLUMN device_type VARCHAR(40) NULL AFTER browser";
        if (!in_array('location_network', $leCols, true)) $leMissing[] = "ADD COLUMN location_network VARCHAR(100) NULL AFTER device_type";
        if (!empty($leMissing)) {
            $pdo->exec("ALTER TABLE login_events " . implode(', ', $leMissing));
        }
    } catch (Throwable $e) {
        // Ignore if database user lacks ALTER privileges; schema migration file handles initial setup
    }
}

/**
 * Extracts client IP address cleanly (prefers REMOTE_ADDR; reads first X-Forwarded-For only if valid IP).
 */
function getClientIpAddress(): string {
    $remote = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
        $candidate = trim($parts[0]);
        if (filter_var($candidate, FILTER_VALIDATE_IP)) {
            return $candidate;
        }
    }
    return filter_var($remote, FILTER_VALIDATE_IP) ? $remote : '127.0.0.1';
}

/**
 * Classifies network location cleanly without third-party geolocation dependencies.
 */
function classifyNetworkLocation(string $ip): string {
    $trimmed = trim($ip);
    if ($trimmed === '127.0.0.1' || $trimmed === '::1' || stripos($trimmed, 'localhost') !== false) {
        return 'Local Network';
    }
    if (
        preg_match('/^10\./', $trimmed) ||
        preg_match('/^192\.168\./', $trimmed) ||
        preg_match('/^172\.(1[6-9]|2[0-9]|3[0-1])\./', $trimmed)
    ) {
        return 'Hospital Network';
    }
    return 'External Network';
}

/**
 * Parses User-Agent into OS, Browser, and Device Type.
 */
function parseUserAgentDetails(string $ua): array {
    $os = 'Unknown OS';
    $browser = 'Web Browser';
    $deviceType = 'PC / Desktop';

    if (preg_match('/iPhone|iPad|iPod/i', $ua)) {
        $os = preg_match('/iPad/i', $ua) ? 'iPadOS' : 'iOS';
        $deviceType = 'Mobile / Tablet';
    } elseif (preg_match('/Android\s*([0-9]+)?/i', $ua, $m)) {
        $os = !empty($m[1]) ? 'Android ' . $m[1] : 'Android';
        $deviceType = 'Mobile / Tablet';
    } elseif (preg_match('/Windows NT 10\.0/i', $ua)) {
        $os = 'Windows 10/11';
    } elseif (preg_match('/Windows NT 6\.3/i', $ua)) {
        $os = 'Windows 8.1';
    } elseif (preg_match('/Windows/i', $ua)) {
        $os = 'Windows';
    } elseif (preg_match('/Mac OS X|Macintosh/i', $ua)) {
        $os = 'macOS';
    } elseif (preg_match('/CrOS/i', $ua)) {
        $os = 'ChromeOS';
    } elseif (preg_match('/Linux/i', $ua)) {
        $os = 'Linux';
    }

    if (preg_match('/Edg\//i', $ua)) {
        $browser = 'Edge';
    } elseif (preg_match('/OPR\/|Opera/i', $ua)) {
        $browser = 'Opera';
    } elseif (preg_match('/Firefox\//i', $ua)) {
        $browser = 'Firefox';
    } elseif (preg_match('/Chrome\/|CriOS/i', $ua)) {
        $browser = 'Chrome';
    } elseif (preg_match('/Safari\//i', $ua)) {
        $browser = 'Safari';
    }

    return [
        'deviceOs' => $os,
        'browser' => $browser,
        'deviceType' => $deviceType,
    ];
}

/**
 * Reads configured idle timeout from hospital_settings (default 30 min, clamped 5..480 min).
 */
function getHospitalIdleTimeoutMinutes(PDO $pdo): int {
    try {
        $stmt = $pdo->prepare("SELECT setting_value FROM hospital_settings WHERE setting_key = 'general' LIMIT 1");
        $stmt->execute();
        $row = $stmt->fetch();
        if ($row && !empty($row['setting_value'])) {
            $decoded = json_decode($row['setting_value'], true);
            if (is_array($decoded) && isset($decoded['sessionTimeoutMinutes'])) {
                $val = (int)$decoded['sessionTimeoutMinutes'];
                if ($val >= 5 && $val <= 480) {
                    return $val;
                }
            }
        }
    } catch (Throwable $e) {
        // Fallback to default
    }
    return SESSION_DEFAULT_IDLE_MINUTES;
}

/**
 * Authorization check: Business Admin and Business Manager manage all hospital sessions.
 */
function isSessionManagerRole(?string $role): bool {
    if (!$role) return false;
    $r = trim($role);
    return $r === 'Admin' || $r === 'Business Admin' || $r === 'Business Manager';
}

function isSuperAdminRole(?string $role, ?string $userName = null): bool {
    if ($role && trim($role) === 'Super Admin') return true;
    if ($userName && stripos($userName, 'superadmin') !== false) return true;
    return false;
}

/**
 * Emits or clears the secure HttpOnly session cookie when HTTPS is active.
 */
function setSecureSessionCookie(string $rawToken, int $expiresTimestamp): void {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
               (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    setcookie(SESSION_COOKIE_NAME, $rawToken, [
        'expires'  => $expiresTimestamp,
        'path'     => '/',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => $isHttps ? 'None' : 'Lax',
    ]);
}

function clearSecureSessionCookie(): void {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
               (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    setcookie(SESSION_COOKIE_NAME, '', [
        'expires'  => time() - 3600,
        'path'     => '/',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => $isHttps ? 'None' : 'Lax',
    ]);
}

/**
 * Extracts raw Bearer token from Authorization header (or secure cookie fallback).
 */
function extractSessionToken(): ?string {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (empty($authHeader) && function_exists('getallheaders')) {
        $headers = getallheaders();
        foreach ($headers as $k => $v) {
            if (strtolower($k) === 'authorization') {
                $authHeader = $v;
                break;
            }
        }
    }
    if ($authHeader && preg_match('/^Bearer\s+([a-f0-9]{32,128})$/i', trim($authHeader), $m)) {
        return $m[1];
    }
    if (!empty($_COOKIE[SESSION_COOKIE_NAME]) && preg_match('/^[a-f0-9]{32,128}$/i', $_COOKIE[SESSION_COOKIE_NAME])) {
        return $_COOKIE[SESSION_COOKIE_NAME];
    }
    return null;
}

/**
 * Extracts X-CSRF-Token header safely.
 */
function extractCsrfHeader(): string {
    if (!empty($_SERVER['HTTP_X_CSRF_TOKEN'])) {
        return trim($_SERVER['HTTP_X_CSRF_TOKEN']);
    }
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower($k) === 'x-csrf-token') {
                return trim($v);
            }
        }
    }
    return '';
}

/**
 * Automatically expires sessions exceeding either idle timeout (Hospital Settings)
 * or the 8-hour maximum absolute lifetime.
 */
function expireStaleSessions(PDO $pdo): void {
    ensureSessionSchema($pdo);
    $idleMinutes = getHospitalIdleTimeoutMinutes($pdo);

    $stmt = $pdo->prepare(
        "UPDATE auth_sessions
         SET status = 'EXPIRED', revoked_at = COALESCE(revoked_at, NOW())
         WHERE status = 'ACTIVE'
           AND (
             expires_at <= NOW()
             OR TIMESTAMPDIFF(MINUTE, last_activity_at, NOW()) >= :idleMin
           )"
    );
    $stmt->execute([':idleMin' => $idleMinutes]);
}

/**
 * Creates a cryptographically secure session record in auth_sessions and logs LOGIN_SUCCESS.
 */
function createAuthSession(PDO $pdo, array $user): array {
    ensureSessionSchema($pdo);
    expireStaleSessions($pdo);

    $sessionId = 'SES-' . bin2hex(random_bytes(16));
    $rawToken = bin2hex(random_bytes(32));
    $rawCsrf = bin2hex(random_bytes(24));
    $tokenHash = hash('sha256', $rawToken);
    $csrfHash = hash('sha256', $rawCsrf);

    $ip = getClientIpAddress();
    $ua = substr($_SERVER['HTTP_USER_AGENT'] ?? 'Web Browser', 0, 500);
    $parsed = parseUserAgentDetails($ua);
    $location = classifyNetworkLocation($ip);

    $hospitalId = $user['hospital_id'] ?? $user['hospitalId'] ?? 'HOSP-001';
    $userName = $user['full_name'] ?? $user['name'] ?? $user['username'] ?? 'Staff Member';
    $role = $user['role'] ?? 'Staff';
    $expiresAtTs = time() + (SESSION_MAX_LIFETIME_HOURS * 3600);
    $expiresAtSql = date('Y-m-d H:i:s', $expiresAtTs);

    $stmt = $pdo->prepare(
        "INSERT INTO auth_sessions
            (id, user_id, hospital_id, user_name, role, session_token_hash, csrf_token_hash,
             ip_address, user_agent, device_os, browser, device_type, location_network,
             status, created_at, last_activity_at, expires_at)
         VALUES
            (:id, :uid, :hosp, :uname, :role, :thash, :chash,
             :ip, :ua, :os, :browser, :dtype, :loc,
             'ACTIVE', NOW(), NOW(), :exp)"
    );
    $stmt->execute([
        ':id'      => $sessionId,
        ':uid'     => (int)$user['id'],
        ':hosp'    => $hospitalId,
        ':uname'   => $userName,
        ':role'    => $role,
        ':thash'   => $tokenHash,
        ':chash'   => $csrfHash,
        ':ip'      => $ip,
        ':ua'      => $ua,
        ':os'      => $parsed['deviceOs'],
        ':browser' => $parsed['browser'],
        ':dtype'   => $parsed['deviceType'],
        ':loc'     => $location,
        ':exp'     => $expiresAtSql,
    ]);

    // Record LOGIN_SUCCESS in login_events (exclude Super Admin from tenant login_events)
    if (!isSuperAdminRole($role, $userName)) {
        $le = $pdo->prepare(
            "INSERT INTO login_events
                (session_id, user_id, hospital_id, user_name, role, identifier_submitted, event_type,
                 ip_address, user_agent, device_os, browser, device_type, location_network)
             VALUES
                (:sid, :uid, :hosp, :uname, :role, :ident, 'LOGIN_SUCCESS',
                 :ip, :ua, :os, :browser, :dtype, :loc)"
        );
        $le->execute([
            ':sid'     => $sessionId,
            ':uid'     => (int)$user['id'],
            ':hosp'    => $hospitalId,
            ':uname'   => $userName,
            ':role'    => $role,
            ':ident'   => $user['username'] ?? $userName,
            ':ip'      => $ip,
            ':ua'      => $ua,
            ':os'      => $parsed['deviceOs'],
            ':browser' => $parsed['browser'],
            ':dtype'   => $parsed['deviceType'],
            ':loc'     => $location,
        ]);
    }

    setSecureSessionCookie($rawToken, $expiresAtTs);

    return [
        'sessionId'       => $sessionId,
        'token'           => $rawToken,
        'csrfToken'       => $rawCsrf,
        'expiresAt'       => $expiresAtSql,
        'ipAddress'       => $ip,
        'deviceOs'        => $parsed['deviceOs'],
        'browser'         => $parsed['browser'],
        'deviceType'      => $parsed['deviceType'],
        'locationNetwork' => $location,
    ];
}

/**
 * Validates the caller's session token against MySQL auth_sessions.
 * Blocks revoked, logged-out, or expired sessions with HTTP 401.
 */
function authenticateSession(PDO $pdo, bool $requireAuth = true, bool $touchActivity = true): ?array {
    ensureSessionSchema($pdo);
    expireStaleSessions($pdo);

    $rawToken = extractSessionToken();
    if (!$rawToken) {
        if ($requireAuth) {
            jsonResponse([
                'success' => false,
                'code'    => 'UNAUTHORIZED',
                'error'   => 'Active authentication session required.',
            ], 401);
        }
        return null;
    }

    $tokenHash = hash('sha256', $rawToken);
    $stmt = $pdo->prepare(
        "SELECT s.*, u.username, u.status AS user_status
         FROM auth_sessions s
         LEFT JOIN users u ON u.id = s.user_id
         WHERE s.session_token_hash = :thash
         LIMIT 1"
    );
    $stmt->execute([':thash' => $tokenHash]);
    $session = $stmt->fetch();

    if (!$session) {
        if ($requireAuth) {
            clearSecureSessionCookie();
            jsonResponse([
                'success' => false,
                'code'    => 'SESSION_INVALID',
                'error'   => 'Session is invalid or no longer exists. Please sign in again.',
            ], 401);
        }
        return null;
    }

    if ($session['status'] !== 'ACTIVE' || !empty($session['revoked_at'])) {
        if ($requireAuth) {
            clearSecureSessionCookie();
            $code = $session['status'] === 'EXPIRED' ? 'SESSION_EXPIRED' : 'SESSION_REVOKED';
            jsonResponse([
                'success' => false,
                'code'    => $code,
                'error'   => $code === 'SESSION_EXPIRED'
                    ? 'Your session has expired due to inactivity or max duration. Please sign in again.'
                    : 'This session has been terminated. Please sign in again.',
            ], 401);
        }
        return null;
    }

    if (isset($session['user_status']) && strtolower((string)$session['user_status']) !== 'active') {
        $upd = $pdo->prepare("UPDATE auth_sessions SET status = 'REVOKED', revoked_at = NOW(), revoked_by = 'System (Account Disabled)' WHERE id = :id");
        $upd->execute([':id' => $session['id']]);
        if ($requireAuth) {
            clearSecureSessionCookie();
            jsonResponse([
                'success' => false,
                'code'    => 'ACCOUNT_INACTIVE',
                'error'   => 'User account is no longer active.',
            ], 403);
        }
        return null;
    }

    if ($touchActivity) {
        $upd = $pdo->prepare("UPDATE auth_sessions SET last_activity_at = NOW() WHERE id = :id");
        $upd->execute([':id' => $session['id']]);
    }

    return $session;
}

/**
 * Verifies per-session CSRF token + origin boundary on state-changing mutations.
 */
function verifyCsrfProtection(array $session): void {
    $csrfToken = extractCsrfHeader();
    if (!$csrfToken || empty($session['csrf_token_hash'])) {
        jsonResponse([
            'success' => false,
            'code'    => 'CSRF_MISSING',
            'error'   => 'Missing CSRF security token.',
        ], 403);
    }

    $providedHash = hash('sha256', $csrfToken);
    if (!hash_equals($session['csrf_token_hash'], $providedHash)) {
        jsonResponse([
            'success' => false,
            'code'    => 'CSRF_INVALID',
            'error'   => 'Invalid CSRF security token.',
        ], 403);
    }

    // Origin check when Origin header is present
    if (!empty($_SERVER['HTTP_ORIGIN'])) {
        $originHost = parse_url($_SERVER['HTTP_ORIGIN'], PHP_URL_HOST);
        $serverHost = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '';
        $serverHostOnly = explode(':', $serverHost)[0];
        $xrw = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
        if ($originHost && $serverHostOnly && strcasecmp($originHost, $serverHostOnly) !== 0 && strtolower($xrw) !== 'xmlhttprequest') {
            jsonResponse([
                'success' => false,
                'code'    => 'ORIGIN_MISMATCH',
                'error'   => 'Cross-origin mutation rejected.',
            ], 403);
        }
    }
}

/**
 * Safely writes an audit entry supporting both Phase 1 audit_logs column schemas.
 */
function writeSessionAuditLog(PDO $pdo, string $actorName, string $role, string $action, string $details): void {
    if (isSuperAdminRole($role, $actorName)) return;
    try {
        $cols = $pdo->query("SHOW COLUMNS FROM audit_logs")->fetchAll(PDO::FETCH_COLUMN);
        if (in_array('actor_name', $cols, true)) {
            $stmt = $pdo->prepare(
                "INSERT INTO audit_logs (actor_name, role, action, entity_type, details, outcome)
                 VALUES (:act, :role, :action, 'Session', :details, 'SUCCESS')"
            );
            $stmt->execute([
                ':act'     => $actorName,
                ':role'    => $role,
                ':action'  => $action,
                ':details' => $details,
            ]);
        } elseif (in_array('user_name', $cols, true)) {
            $stmt = $pdo->prepare(
                "INSERT INTO audit_logs (user_name, role, action, details)
                 VALUES (:act, :role, :action, :details)"
            );
            $stmt->execute([
                ':act'     => $actorName,
                ':role'    => $role,
                ':action'  => $action,
                ':details' => $details,
            ]);
        }
    } catch (Throwable $e) {
        // Non-fatal audit write fallback
    }
}

/**
 * Formats an auth_sessions DB row for clean frontend consumption.
 */
function formatSessionRow(array $row, ?string $currentSessionId = null): array {
    $createdTs = !empty($row['created_at']) ? strtotime($row['created_at']) : time();
    $endTs = ($row['status'] === 'ACTIVE' || empty($row['revoked_at']))
        ? time()
        : strtotime($row['revoked_at']);
    $lastActTs = !empty($row['last_activity_at']) ? strtotime($row['last_activity_at']) : $createdTs;

    return [
        'id'                     => (string)$row['id'],
        'userId'                 => (string)$row['user_id'],
        'hospitalId'             => $row['hospital_id'] ?? 'HOSP-001',
        'userName'               => $row['user_name'] ?: ($row['username'] ?? 'Staff Member'),
        'username'               => $row['username'] ?? '',
        'role'                   => $row['role'] === 'Admin' ? 'Business Admin' : ($row['role'] ?? 'Staff'),
        'ipAddress'              => $row['ip_address'] ?: '127.0.0.1',
        'userAgent'              => $row['user_agent'] ?: '',
        'deviceOs'               => $row['device_os'] ?: 'Unknown OS',
        'browser'                => $row['browser'] ?: 'Web Browser',
        'deviceType'             => $row['device_type'] ?: 'PC / Desktop',
        'locationNetwork'        => $row['location_network'] ?: 'Local Network',
        'status'                 => $row['status'] ?: 'ACTIVE',
        'loginTime'              => $row['created_at'],
        'logoutTime'             => $row['revoked_at'] ?: null,
        'lastActivityAt'         => $row['last_activity_at'] ?: $row['created_at'],
        'expiresAt'              => $row['expires_at'] ?: null,
        'revokedBy'              => $row['revoked_by'] ?: null,
        'durationSeconds'        => max(0, $endTs - $createdTs),
        'lastActivitySecondsAgo' => max(0, time() - $lastActTs),
        'isCurrentSession'       => $currentSessionId !== null && $row['id'] === $currentSessionId,
    ];
}
