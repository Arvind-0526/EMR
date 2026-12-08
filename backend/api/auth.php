<?php
/**
 * NexeraWe EMR — Authentication API (MySQL Source of Truth)
 * Validates users against MySQL users + hospital_instances, enforces tenant status,
 * creates database-backed auth_sessions, and returns authoritative hospital metadata.
 */

if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}
require_once __DIR__ . '/session_helper.php';

$pdo = getDbConnection();
ensureSessionSchema($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? 'login';

/**
 * Legacy seed hash from database.sql for initial superadmin bootstrap upgrade.
 */
const LEGACY_SUPERADMIN_SEED_HASH = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

/**
 * Helper to record failed/locked login attempts with device & IP metadata.
 */
function recordFailedLoginEvent(PDO $pdo, string $identifier, ?array $user, string $eventType, string $reason): void {
    try {
        $ip = getClientIpAddress();
        $ua = substr($_SERVER['HTTP_USER_AGENT'] ?? 'Web Browser', 0, 500);
        $parsed = parseUserAgentDetails($ua);
        $location = classifyNetworkLocation($ip);
        $role = $user['role'] ?? 'Unknown';
        $userName = $user['full_name'] ?? $identifier;
        if (isSuperAdminRole($role, $userName)) return;

        $stmt = $pdo->prepare(
            "INSERT INTO login_events
                (user_id, hospital_id, user_name, role, identifier_submitted, event_type,
                 ip_address, user_agent, device_os, browser, device_type, location_network, failure_reason_code)
             VALUES
                (:uid, :hosp, :uname, :role, :ident, :etype,
                 :ip, :ua, :os, :browser, :dtype, :loc, :reason)"
        );
        $stmt->execute([
            ':uid'     => $user ? (int)$user['id'] : null,
            ':hosp'    => $user['hospital_id'] ?? 'HOSP-001',
            ':uname'   => $userName,
            ':role'    => $role,
            ':ident'   => $identifier,
            ':etype'   => $eventType,
            ':ip'      => $ip,
            ':ua'      => $ua,
            ':os'      => $parsed['deviceOs'],
            ':browser' => $parsed['browser'],
            ':dtype'   => $parsed['deviceType'],
            ':loc'     => $location,
            ':reason'  => $reason,
        ]);
    } catch (Throwable $e) {
        // Non-fatal failure log
    }
}

/**
 * Formats hospital_instances DB row into frontend HospitalInstance structure.
 */
function formatAuthHospitalRow(array $row): array {
    $accRaw = $row['accreditations'] ?? '';
    $accreditations = [];
    if (is_string($accRaw) && trim($accRaw) !== '') {
        $decoded = json_decode($accRaw, true);
        if (is_array($decoded)) {
            $accreditations = array_values(array_filter(array_map('strval', $decoded)));
        } else {
            $accreditations = array_values(array_filter(array_map('trim', explode(',', $accRaw))));
        }
    }

    return [
        'id'                          => (string)$row['id'],
        'hospitalCode'                => (string)$row['hospital_code'],
        'status'                      => (string)($row['status'] ?: 'ACTIVE'),
        'createdAt'                   => substr((string)($row['created_at'] ?? date('Y-m-d H:i')), 0, 16),
        'updatedAt'                   => substr((string)($row['updated_at'] ?? date('Y-m-d H:i')), 0, 16),
        'adminName'                   => (string)($row['admin_name'] ?? ''),
        'adminUsername'               => (string)($row['admin_username'] ?? ''),
        'adminEmail'                  => (string)($row['admin_email'] ?? ''),
        'adminPhone'                  => (string)($row['admin_phone'] ?? ''),
        'hospitalName'                => (string)($row['hospital_name'] ?? ''),
        'hospitalTagline'             => (string)($row['hospital_tagline'] ?? ''),
        'registrationNumber'          => (string)($row['registration_number'] ?? ''),
        'taxNumber'                   => (string)($row['tax_number'] ?? ''),
        'accreditations'              => $accreditations,
        'address'                     => (string)($row['address'] ?? ''),
        'city'                        => (string)($row['city'] ?? ''),
        'state'                       => (string)($row['state'] ?? ''),
        'postalCode'                  => (string)($row['postal_code'] ?? ''),
        'country'                     => (string)($row['country'] ?? 'India'),
        'contactPhone'                => (string)($row['contact_phone'] ?? ''),
        'emergencyPhone'              => (string)($row['emergency_phone'] ?? ''),
        'officialEmail'               => (string)($row['official_email'] ?? ''),
        'currencyCode'                => (string)($row['currency_code'] ?? 'INR'),
        'currencySymbol'              => (string)($row['currency_symbol'] ?? '₹'),
        'timezone'                    => (string)($row['timezone'] ?? 'Asia/Kolkata (IST, UTC+05:30)'),
        'invoicePrefix'               => (string)($row['invoice_prefix'] ?? 'INV-2026-'),
        'consultationGracePeriodDays' => (int)($row['consultation_grace_period_days'] ?? 7),
        'activeDepartmentsCount'      => 1,
        'activeStaffCount'            => 1,
        'lastActive'                  => 'Synced with MySQL',
    ];
}

if ($method === 'GET' && $action === 'me') {
    $session = authenticateSession($pdo, false, true);
    if (!$session) {
        jsonResponse(['success' => true, 'authenticated' => false]);
    }

    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
    $uStmt->execute([':id' => (int)$session['user_id']]);
    $user = $uStmt->fetch();
    if (!$user || strtolower((string)$user['status']) !== 'active') {
        clearSecureSessionCookie();
        jsonResponse(['success' => true, 'authenticated' => false]);
    }

    $isSuperAdmin = isSuperAdminRole($user['role'] ?? null, $user['username'] ?? null);
    $hospitalRow = null;
    if (!$isSuperAdmin) {
        $hospId = trim((string)($user['hospital_id'] ?? $session['hospital_id'] ?? ''));
        if ($hospId !== '') {
            $hStmt = $pdo->prepare('SELECT * FROM hospital_instances WHERE id = :hid LIMIT 1');
            $hStmt->execute([':hid' => $hospId]);
            $hospitalRow = $hStmt->fetch();
        }
        if (!$hospitalRow || strtoupper((string)$hospitalRow['status']) !== 'ACTIVE') {
            clearSecureSessionCookie();
            jsonResponse(['success' => true, 'authenticated' => false]);
        }
    }

    // Rotate CSRF token for the active session so mutations work seamlessly after page reload
    $freshCsrf = bin2hex(random_bytes(24));
    $freshCsrfHash = hash('sha256', $freshCsrf);
    try {
        $updCsrf = $pdo->prepare('UPDATE auth_sessions SET csrf_token_hash = :chash WHERE id = :sid');
        $updCsrf->execute([':chash' => $freshCsrfHash, ':sid' => $session['id']]);
    } catch (Throwable $e) {}

    $payload = [
        'success'       => true,
        'authenticated' => true,
        'sessionId'     => (string)$session['id'],
        'csrfToken'     => $freshCsrf,
        'user'          => [
            'id'         => (string)$user['id'],
            'hospitalId' => $isSuperAdmin ? null : (string)($hospitalRow['id'] ?? $user['hospital_id']),
            'employeeId' => (string)($user['employee_code'] ?? ($user['employee_id'] ?? '')),
            'username'   => (string)$user['username'],
            'name'       => (string)$user['full_name'],
            'email'      => (string)$user['email'],
            'role'       => (string)$user['role'],
            'department' => (string)$user['department'],
            'phone'      => (string)($user['phone'] ?? ''),
            'status'     => 'ACTIVE',
            'lastLogin'  => (string)($user['last_login_at'] ?? date('Y-m-d H:i')),
        ],
    ];
    if ($hospitalRow) {
        $payload['hospital'] = formatAuthHospitalRow($hospitalRow);
    }
    jsonResponse($payload);
}

if ($method === 'POST') {
    $input = getJsonInput();

    if ($action === 'login') {
        $usernameOrEmail = trim((string)($input['username'] ?? $input['email'] ?? ''));
        $password = (string)($input['password'] ?? '');

        if ($usernameOrEmail === '' || $password === '') {
            jsonResponse(['success' => false, 'error' => 'Username/Email and password are required'], 400);
        }

        $termLower = strtolower($usernameOrEmail);

        $stmt = $pdo->prepare('SELECT * FROM users WHERE (LOWER(username) = :u1 OR LOWER(email) = :u2) LIMIT 1');
        $stmt->execute([':u1' => $termLower, ':u2' => $termLower]);
        $user = $stmt->fetch();

        // One-time bootstrap ONLY if the platform superadmin row was never seeded in a fresh DB
        if (!$user && ($termLower === 'superadmin' || $termLower === 'superadmin@nexerawe.com') && $password === 'superadmin123') {
            try {
                $saHash = password_hash('superadmin123', PASSWORD_DEFAULT);
                $saEmpCol = tableHasColumn($pdo, 'users', 'employee_code')
                    ? 'employee_code'
                    : (tableHasColumn($pdo, 'users', 'employee_id') ? 'employee_id' : null);
                if ($saEmpCol !== null) {
                    $insSa = $pdo->prepare(
                        "INSERT INTO users (`{$saEmpCol}`, username, password_hash, email, phone, full_name, role, department, status, created_at)
                         VALUES ('EMP-SUPER-001', 'superadmin', :phash, 'superadmin@nexerawe.com', '+1 800 555 0199', 'Global Platform Super Admin', 'Super Admin', 'Global Platform Governance', 'active', NOW())"
                    );
                } else {
                    $insSa = $pdo->prepare(
                        "INSERT INTO users (username, password_hash, email, phone, full_name, role, department, status, created_at)
                         VALUES ('superadmin', :phash, 'superadmin@nexerawe.com', '+1 800 555 0199', 'Global Platform Super Admin', 'Super Admin', 'Global Platform Governance', 'active', NOW())"
                    );
                }
                $insSa->execute([':phash' => $saHash]);
                $stmt->execute([':u1' => 'superadmin', ':u2' => 'superadmin@nexerawe.com']);
                $user = $stmt->fetch();
            } catch (Throwable $e) {
                // Fall through if insert fails
            }
        }

        if (!$user) {
            recordFailedLoginEvent($pdo, $usernameOrEmail, null, 'LOGIN_FAILURE', 'INVALID_CREDENTIALS');
            jsonResponse(['success' => false, 'error' => 'Invalid username or password'], 401);
        }

        $isSuperAdmin = isSuperAdminRole($user['role'] ?? null, $user['username'] ?? null);

        // Verify password strictly against stored bcrypt hash (with one-time upgrade for legacy seeded superadmin hash)
        $valid = password_verify($password, (string)$user['password_hash']);
        if (
            !$valid &&
            $isSuperAdmin &&
            (string)$user['password_hash'] === LEGACY_SUPERADMIN_SEED_HASH &&
            $password === 'superadmin123'
        ) {
            $upgradedHash = password_hash('superadmin123', PASSWORD_DEFAULT);
            try {
                $up = $pdo->prepare('UPDATE users SET password_hash = :phash WHERE id = :id');
                $up->execute([':phash' => $upgradedHash, ':id' => $user['id']]);
            } catch (Throwable $e) {}
            $valid = true;
        }

        if (!$valid) {
            recordFailedLoginEvent($pdo, $usernameOrEmail, $user, 'LOGIN_FAILURE', 'INVALID_PASSWORD');
            jsonResponse(['success' => false, 'error' => 'Invalid username or password'], 401);
        }

        // Resolve and verify hospital_instances mapping for every non-Super Admin user (never creates duplicates)
        $hospitalRow = null;
        if (!$isSuperAdmin) {
            $userHospitalId = trim((string)($user['hospital_id'] ?? ''));

            try {
                if ($userHospitalId !== '') {
                    $hStmt = $pdo->prepare('SELECT * FROM hospital_instances WHERE id = :hid LIMIT 1');
                    $hStmt->execute([':hid' => $userHospitalId]);
                    $hospitalRow = $hStmt->fetch();
                }

                // Fallback lookup by admin username/email for legacy rows missing users.hospital_id (backfills link, never creates)
                if (!$hospitalRow) {
                    $hStmt2 = $pdo->prepare(
                        'SELECT * FROM hospital_instances
                         WHERE LOWER(admin_username) = :au1 OR LOWER(admin_email) = :ae1
                         LIMIT 1'
                    );
                    $hStmt2->execute([
                        ':au1' => strtolower((string)$user['username']),
                        ':ae1' => strtolower((string)$user['email']),
                    ]);
                    $hospitalRow = $hStmt2->fetch();
                    if ($hospitalRow) {
                        $user['hospital_id'] = (string)$hospitalRow['id'];
                        try {
                            $bf = $pdo->prepare('UPDATE users SET hospital_id = :hid WHERE id = :uid');
                            $bf->execute([':hid' => $hospitalRow['id'], ':uid' => $user['id']]);
                        } catch (Throwable $e) {}
                    }
                }
            } catch (Throwable $e) {
                // hospital_instances table check
            }

            if (!$hospitalRow) {
                recordFailedLoginEvent($pdo, $usernameOrEmail, $user, 'LOGIN_FAILURE', 'NO_HOSPITAL_INSTANCE');
                jsonResponse([
                    'success' => false,
                    'error'   => 'Access Denied: No active hospital business exists for this account.',
                ], 403);
            }

            $hospStatus = strtoupper((string)($hospitalRow['status'] ?? 'ACTIVE'));
            if ($hospStatus === 'SUSPENDED') {
                recordFailedLoginEvent($pdo, $usernameOrEmail, $user, 'ACCOUNT_LOCKED', 'HOSPITAL_SUSPENDED');
                jsonResponse([
                    'success' => false,
                    'error'   => 'Access Denied: The hospital instance "' . $hospitalRow['hospital_name'] . '" is currently SUSPENDED by Global Super Administration.',
                ], 403);
            }
            if ($hospStatus === 'DEACTIVATED') {
                recordFailedLoginEvent($pdo, $usernameOrEmail, $user, 'ACCOUNT_LOCKED', 'HOSPITAL_DEACTIVATED');
                jsonResponse([
                    'success' => false,
                    'error'   => 'Access Denied: The hospital instance "' . $hospitalRow['hospital_name'] . '" has been DEACTIVATED.',
                ], 403);
            }

            $user['hospital_id'] = (string)$hospitalRow['id'];
        }

        // Enforce active user account status (after verifying hospital status so error messages are accurate)
        if (strtolower((string)$user['status']) !== 'active') {
            recordFailedLoginEvent($pdo, $usernameOrEmail, $user, 'ACCOUNT_LOCKED', 'ACCOUNT_INACTIVE');
            $stUpper = strtoupper((string)$user['status']);
            jsonResponse([
                'success' => false,
                'error'   => $stUpper === 'SUSPENDED'
                    ? 'Your account has been suspended. Please contact the administrator.'
                    : 'This account has been deactivated or is inactive. Please contact the administrator.',
            ], 403);
        }

        // Update last_login_at (with fallback for legacy last_login column)
        try {
            $upd = $pdo->prepare('UPDATE users SET last_login_at = NOW(), failed_login_count = 0 WHERE id = :id');
            $upd->execute([':id' => $user['id']]);
        } catch (Throwable $e) {
            try {
                $updLegacy = $pdo->prepare('UPDATE users SET last_login = NOW() WHERE id = :id');
                $updLegacy->execute([':id' => $user['id']]);
            } catch (Throwable $e2) {}
        }

        // Create secure database-backed session mapped to the verified hospital_id
        $sessionMeta = createAuthSession($pdo, $user);

        // Record audit log entry (Super Admin is automatically excluded inside writeSessionAuditLog)
        writeSessionAuditLog(
            $pdo,
            (string)$user['full_name'],
            (string)$user['role'],
            'User Login',
            'Logged in from ' . $sessionMeta['deviceOs'] . ' · ' . $sessionMeta['browser'] . ' (' . $sessionMeta['ipAddress'] . ')'
        );

        unset($user['password_hash']);

        $responsePayload = [
            'success' => true,
            'message' => 'Login successful',
            'user' => [
                'id'         => (string)$user['id'],
                'hospitalId' => $isSuperAdmin ? null : (string)$user['hospital_id'],
                'employeeId' => (string)($user['employee_code'] ?? ($user['employee_id'] ?? '')),
                'username'   => (string)$user['username'],
                'name'       => (string)$user['full_name'],
                'email'      => (string)$user['email'],
                'role'       => (string)$user['role'],
                'department' => (string)$user['department'],
                'phone'      => (string)($user['phone'] ?? ''),
                'status'     => 'ACTIVE',
                'lastLogin'  => date('Y-m-d H:i'),
            ],
            'sessionId' => $sessionMeta['sessionId'],
            'token'     => $sessionMeta['token'],
            'csrfToken' => $sessionMeta['csrfToken'],
            'expiresAt' => $sessionMeta['expiresAt'],
            'session'   => $sessionMeta,
        ];

        if ($hospitalRow) {
            $responsePayload['hospital'] = formatAuthHospitalRow($hospitalRow);
        }

        jsonResponse($responsePayload);
    }

    if ($action === 'logout') {
        $session = authenticateSession($pdo, true, false);
        verifyCsrfProtection($session);

        $upd = $pdo->prepare("UPDATE auth_sessions SET status = 'LOGGED_OUT', revoked_at = NOW(), revoked_by = :actor WHERE id = :id AND status = 'ACTIVE'");
        $upd->execute([
            ':actor' => $session['user_name'],
            ':id'    => $session['id'],
        ]);

        if (!isSuperAdminRole($session['role'] ?? null, $session['user_name'] ?? null)) {
            $le = $pdo->prepare(
                "INSERT INTO login_events
                    (session_id, user_id, hospital_id, user_name, role, identifier_submitted, event_type,
                     ip_address, user_agent, device_os, browser, device_type, location_network)
                 VALUES
                    (:sid, :uid, :hosp, :uname, :role, :ident, 'LOGOUT',
                     :ip, :ua, :os, :browser, :dtype, :loc)"
            );
            $le->execute([
                ':sid'     => $session['id'],
                ':uid'     => (int)$session['user_id'],
                ':hosp'    => $session['hospital_id'] ?? 'HOSP-001',
                ':uname'   => $session['user_name'],
                ':role'    => $session['role'],
                ':ident'   => $session['username'] ?? $session['user_name'],
                ':ip'      => $session['ip_address'] ?? getClientIpAddress(),
                ':ua'      => $session['user_agent'] ?? '',
                ':os'      => $session['device_os'] ?? 'Unknown OS',
                ':browser' => $session['browser'] ?? 'Web Browser',
                ':dtype'   => $session['device_type'] ?? 'PC / Desktop',
                ':loc'     => $session['location_network'] ?? 'Local Network',
            ]);
        }

        writeSessionAuditLog($pdo, (string)$session['user_name'], (string)$session['role'], 'User Logout', 'Signed out of session ' . $session['id']);
        clearSecureSessionCookie();

        jsonResponse(['success' => true, 'message' => 'Logged out successfully']);
    }

    if ($action === 'change_password') {
        $session = authenticateSession($pdo, true, true);
        verifyCsrfProtection($session);

        $userId = (int)($input['userId'] ?? 0);
        $newPassword = (string)($input['newPassword'] ?? '');

        if (!$userId || strlen($newPassword) < 6) {
            jsonResponse(['success' => false, 'error' => 'Valid User ID and a new password (min 6 characters) are required'], 400);
        }

        // Enforce self-or-admin authorization
        $isSelf = (int)$session['user_id'] === $userId;
        if (!$isSelf && !isSessionManagerRole($session['role'] ?? null) && !isSuperAdminRole($session['role'] ?? null)) {
            jsonResponse(['success' => false, 'error' => 'You do not have permission to change another user password'], 403);
        }

        $hash = password_hash($newPassword, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare('UPDATE users SET password_hash = :p WHERE id = :id');
        $stmt->execute([':p' => $hash, ':id' => $userId]);

        jsonResponse(['success' => true, 'message' => 'Password updated successfully']);
    }
}

jsonResponse(['success' => false, 'error' => 'Unsupported action'], 400);
