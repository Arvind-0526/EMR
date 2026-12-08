<?php
/**
 * NexeraWe EMR — Phase 1 Admin Console & Per-Hospital Settings API
 * Supports strict per-hospital setting_key isolation (general_<hospitalId>) and tenant scoping.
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
$action = $_GET['action'] ?? 'dashboard_metrics';

// Always validate session token when presented so revoked/expired sessions are immediately rejected with 401
$callerSession = null;
if (extractSessionToken() !== null) {
    $callerSession = authenticateSession($pdo, true, true);
}

$isCallerSuperAdmin = $callerSession !== null && isSuperAdminRole(
    $callerSession['role'] ?? null,
    $callerSession['username'] ?? $callerSession['user_name'] ?? null
);

function resolveAdminHospitalId(?array $callerSession, bool $isSuperAdmin, array $input = []): string {
    if ($callerSession !== null && !$isSuperAdmin && !empty($callerSession['hospital_id'])) {
        return trim((string)$callerSession['hospital_id']);
    }
    $fromQuery = trim((string)($_GET['hospitalId'] ?? $_GET['hospital_id'] ?? ''));
    if ($fromQuery !== '') return $fromQuery;
    $fromBody = trim((string)($input['hospitalId'] ?? $input['hospital_id'] ?? ($input['settings']['hospitalId'] ?? '')));
    return $fromBody;
}

if ($action === 'dashboard_metrics') {
    try {
        $hospId = resolveAdminHospitalId($callerSession, $isCallerSuperAdmin);

        if ($hospId !== '' && !$isCallerSuperAdmin) {
            $uStmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE hospital_id = :hid AND role <> 'Super Admin'");
            $uStmt->execute([':hid' => $hospId]);
            $usersCount = (int)$uStmt->fetchColumn();

            $auStmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE hospital_id = :hid AND role <> 'Super Admin' AND status = 'active'");
            $auStmt->execute([':hid' => $hospId]);
            $activeUsers = (int)$auStmt->fetchColumn();

            $rlStmt = $pdo->prepare("SELECT * FROM login_events WHERE hospital_id = :hid AND role <> 'Super Admin' ORDER BY occurred_at DESC LIMIT 10");
            $rlStmt->execute([':hid' => $hospId]);
            $recentLogins = $rlStmt->fetchAll();
        } else {
            $usersCount = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role <> 'Super Admin'")->fetchColumn();
            $activeUsers = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE status = 'active' AND role <> 'Super Admin'")->fetchColumn();
            $recentLogins = $pdo->query("SELECT * FROM login_events WHERE role <> 'Super Admin' ORDER BY occurred_at DESC LIMIT 10")->fetchAll();
        }

        $staffCount = (int)$pdo->query("SELECT COUNT(*) FROM staff_profiles")->fetchColumn();
        $deptCount = (int)$pdo->query("SELECT COUNT(*) FROM departments WHERE is_active = 1")->fetchColumn();
        $servicesCount = (int)$pdo->query("SELECT COUNT(*) FROM services WHERE is_active = 1")->fetchColumn();
        $priceChangesCount = (int)$pdo->query("SELECT COUNT(*) FROM service_prices")->fetchColumn();
        $recentAudit = $pdo->query("SELECT * FROM audit_logs ORDER BY occurred_at DESC LIMIT 10")->fetchAll();

        jsonResponse([
            'success' => true,
            'metrics' => [
                'totalUsers'        => $usersCount,
                'activeUsers'       => $activeUsers,
                'totalStaff'        => $staffCount,
                'activeDepartments' => $deptCount,
                'activeServices'    => $servicesCount,
                'priceChangesCount' => $priceChangesCount,
            ],
            'recentLogins' => $recentLogins,
            'recentAudit'  => $recentAudit,
        ]);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

if ($action === 'get_settings') {
    try {
        $hospId = resolveAdminHospitalId($callerSession, $isCallerSuperAdmin);
        $row = null;

        if ($hospId !== '') {
            $stmt = $pdo->prepare("SELECT setting_value FROM hospital_settings WHERE setting_key = :k LIMIT 1");
            $stmt->execute([':k' => 'general_' . $hospId]);
            $row = $stmt->fetch();
        }

        if (!$row) {
            $stmt = $pdo->prepare("SELECT setting_value FROM hospital_settings WHERE setting_key = 'general' LIMIT 1");
            $stmt->execute();
            $row = $stmt->fetch();
        }

        $settings = $row ? json_decode((string)$row['setting_value'], true) : [];
        if (!is_array($settings)) {
            $settings = [];
        }

        jsonResponse(['success' => true, 'settings' => $settings]);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

if ($action === 'save_settings' && $method === 'POST') {
    try {
        if ($callerSession !== null) {
            verifyCsrfProtection($callerSession);
            if (!$isCallerSuperAdmin && !isSessionManagerRole($callerSession['role'] ?? null)) {
                jsonResponse(['success' => false, 'error' => 'Only Business Admin or Business Manager can update hospital settings'], 403);
            }
        }
        $input = getJsonInput();
        $hospId = resolveAdminHospitalId($callerSession, $isCallerSuperAdmin, $input);
        $settingKey = $hospId !== '' ? ('general_' . $hospId) : 'general';
        $actor = $callerSession['user_name'] ?? ($input['updatedBy'] ?? 'Admin');

        $settingsPayload = is_array($input['settings'] ?? null) ? $input['settings'] : [];
        if ($hospId !== '') {
            $settingsPayload['hospitalId'] = $hospId;
        }
        $jsonStr = json_encode($settingsPayload, JSON_UNESCAPED_UNICODE);

        $stmt = $pdo->prepare(
            "INSERT INTO hospital_settings (setting_key, setting_value, updated_by)
             VALUES (:k, :val, :actor)
             ON DUPLICATE KEY UPDATE setting_value = :val2, updated_by = :actor2"
        );
        $stmt->execute([
            ':k'      => $settingKey,
            ':val'    => $jsonStr,
            ':actor'  => $actor,
            ':val2'   => $jsonStr,
            ':actor2' => $actor,
        ]);

        // Audit log
        writeSessionAuditLog(
            $pdo,
            (string)$actor,
            (string)($callerSession['role'] ?? 'Admin'),
            'Hospital Settings Updated',
            'Updated hospital operational profile and defaults' . ($hospId !== '' ? " ({$hospId})" : '')
        );

        jsonResponse(['success' => true, 'message' => 'Settings saved successfully']);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

if ($action === 'get_login_events') {
    try {
        $limit = isset($_GET['limit']) ? min(500, max(1, (int)$_GET['limit'])) : 100;
        $hospId = resolveAdminHospitalId($callerSession, $isCallerSuperAdmin);

        if ($hospId !== '' && !$isCallerSuperAdmin) {
            $stmt = $pdo->prepare(
                "SELECT * FROM login_events
                 WHERE hospital_id = :hid AND role <> 'Super Admin'
                 ORDER BY occurred_at DESC
                 LIMIT :lim"
            );
            $stmt->bindValue(':hid', $hospId, PDO::PARAM_STR);
            $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
            $stmt->execute();
        } else {
            $stmt = $pdo->prepare("SELECT * FROM login_events WHERE role <> 'Super Admin' ORDER BY occurred_at DESC LIMIT :lim");
            $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
            $stmt->execute();
        }

        $events = $stmt->fetchAll();
        jsonResponse(['success' => true, 'events' => $events]);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

if ($action === 'log_event' && $method === 'POST') {
    try {
        $input = getJsonInput();
        $ip = getClientIpAddress();
        $ua = substr($_SERVER['HTTP_USER_AGENT'] ?? 'Web Browser', 0, 500);
        $parsed = parseUserAgentDetails($ua);
        $location = classifyNetworkLocation($ip);
        $hospId = resolveAdminHospitalId($callerSession, $isCallerSuperAdmin, $input) ?: 'HOSP-001';

        $stmt = $pdo->prepare(
            "INSERT INTO login_events
                (session_id, hospital_id, identifier_submitted, event_type, ip_address, user_agent,
                 device_os, browser, device_type, location_network, user_name, role, failure_reason_code)
             VALUES
                (:sid, :hosp, :id, :type, :ip, :ua, :os, :browser, :dtype, :loc, :uname, :role, :reason)"
        );
        $stmt->execute([
            ':sid'     => $input['sessionId'] ?? null,
            ':hosp'    => $hospId,
            ':id'      => $input['identifierSubmitted'] ?? '',
            ':type'    => $input['eventType'] ?? 'LOGIN_SUCCESS',
            ':ip'      => $ip,
            ':ua'      => $ua,
            ':os'      => $parsed['deviceOs'],
            ':browser' => $parsed['browser'],
            ':dtype'   => $parsed['deviceType'],
            ':loc'     => $location,
            ':uname'   => $input['userName'] ?? 'User',
            ':role'    => $input['role'] ?? 'Staff',
            ':reason'  => $input['failureReasonCode'] ?? null,
        ]);
        jsonResponse(['success' => true]);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

jsonResponse(['success' => false, 'error' => 'Invalid action'], 400);
