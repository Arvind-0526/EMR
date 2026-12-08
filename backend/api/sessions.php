<?php
/**
 * NexeraWe EMR — Login History & Active Session Management API
 * Endpoints:
 *   GET  ?action=active      -> Active sessions + KPI counts (Business Admin / Business Manager)
 *   GET  ?action=history     -> Paginated Login History combining sessions & failed attempts
 *   POST ?action=heartbeat   -> Validates active session & updates last_activity_at
 *   POST ?action=logout      -> Terminates caller's own session (CSRF protected)
 *   POST ?action=revoke      -> Terminates a specific active session (CSRF + permission verified)
 *   POST ?action=revoke_all  -> Terminates all hospital active sessions (optional includeCurrent, CSRF protected)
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
$action = $_GET['action'] ?? ($method === 'GET' ? 'active' : 'heartbeat');

// ============================================================================
// 1. HEARTBEAT (Any authenticated user)
// ============================================================================
if ($action === 'heartbeat' && ($method === 'POST' || $method === 'GET')) {
    $session = authenticateSession($pdo, true, true);
    jsonResponse([
        'success' => true,
        'valid'   => true,
        'session' => formatSessionRow($session, $session['id']),
    ]);
}

// ============================================================================
// 2. SELF LOGOUT (Any authenticated user, CSRF protected)
// ============================================================================
if ($action === 'logout' && $method === 'POST') {
    $session = authenticateSession($pdo, true, false);
    verifyCsrfProtection($session);

    $upd = $pdo->prepare(
        "UPDATE auth_sessions
         SET status = 'LOGGED_OUT', revoked_at = NOW(), revoked_by = :by
         WHERE id = :id AND status = 'ACTIVE'"
    );
    $upd->execute([
        ':by' => $session['user_name'],
        ':id' => $session['id'],
    ]);

    if (!isSuperAdminRole($session['role'], $session['user_name'])) {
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
            ':uid'     => $session['user_id'],
            ':hosp'    => $session['hospital_id'],
            ':uname'   => $session['user_name'],
            ':role'    => $session['role'],
            ':ident'   => $session['username'] ?? $session['user_name'],
            ':ip'      => $session['ip_address'],
            ':ua'      => $session['user_agent'],
            ':os'      => $session['device_os'],
            ':browser' => $session['browser'],
            ':dtype'   => $session['device_type'],
            ':loc'     => $session['location_network'],
        ]);

        writeSessionAuditLog(
            $pdo,
            $session['user_name'],
            $session['role'] === 'Admin' ? 'Business Admin' : $session['role'],
            'User Logout',
            "{$session['user_name']} signed out of the hospital EMR portal."
        );
    }

    clearSecureSessionCookie();
    jsonResponse(['success' => true, 'message' => 'Logged out successfully.']);
}

// ============================================================================
// 3. LIST ACTIVE SESSIONS (Business Admin & Business Manager only)
// ============================================================================
if ($action === 'active' && $method === 'GET') {
    $session = authenticateSession($pdo, true, true);
    if (!isSessionManagerRole($session['role'])) {
        jsonResponse([
            'success' => false,
            'error'   => 'Forbidden: Only Business Admins and Business Managers can view active hospital sessions.',
        ], 403);
    }

    $hospitalId = $session['hospital_id'] ?? 'HOSP-001';
    $stmt = $pdo->prepare(
        "SELECT s.*, u.username
         FROM auth_sessions s
         LEFT JOIN users u ON u.id = s.user_id
         WHERE s.status = 'ACTIVE'
           AND s.revoked_at IS NULL
           AND s.role <> 'Super Admin'
           AND (s.hospital_id = :hosp OR (s.hospital_id IS NULL AND :hosp2 = 'HOSP-001'))
         ORDER BY s.last_activity_at DESC"
    );
    $stmt->execute([':hosp' => $hospitalId, ':hosp2' => $hospitalId]);
    $rows = $stmt->fetchAll();

    $formatted = array_map(
        fn($r) => formatSessionRow($r, $session['id']),
        $rows
    );

    $uniqueUsers = [];
    $uniqueDevices = [];
    foreach ($formatted as $s) {
        $uniqueUsers[$s['userId']] = true;
        $uniqueDevices[$s['ipAddress'] . '|' . $s['deviceOs'] . '|' . $s['browser']] = true;
    }

    jsonResponse([
        'success' => true,
        'summary' => [
            'activeSessions' => count($formatted),
            'uniqueUsers'    => count($uniqueUsers),
            'devices'        => count($uniqueDevices),
        ],
        'sessions' => $formatted,
    ]);
}

// ============================================================================
// 4. LIST LOGIN HISTORY (Business Admin & Business Manager only)
// ============================================================================
if ($action === 'history' && $method === 'GET') {
    $session = authenticateSession($pdo, true, true);
    if (!isSessionManagerRole($session['role'])) {
        jsonResponse([
            'success' => false,
            'error'   => 'Forbidden: Only Business Admins and Business Managers can view login history.',
        ], 403);
    }

    $hospitalId = $session['hospital_id'] ?? 'HOSP-001';
    $search = trim($_GET['search'] ?? '');
    $dateRange = trim($_GET['dateRange'] ?? '7d');
    $customStart = trim($_GET['startDate'] ?? '');
    $customEnd = trim($_GET['endDate'] ?? '');
    $page = max(1, (int)($_GET['page'] ?? 1));
    $pageSize = min(100, max(5, (int)($_GET['pageSize'] ?? 10)));

    // Resolve date filter bounds safely
    $startSql = null;
    $endSql = null;
    if ($dateRange === 'today') {
        $startSql = date('Y-m-d 00:00:00');
        $endSql = date('Y-m-d 23:59:59');
    } elseif ($dateRange === '7d') {
        $startSql = date('Y-m-d 00:00:00', strtotime('-6 days'));
        $endSql = date('Y-m-d 23:59:59');
    } elseif ($dateRange === '30d') {
        $startSql = date('Y-m-d 00:00:00', strtotime('-29 days'));
        $endSql = date('Y-m-d 23:59:59');
    } elseif ($dateRange === 'custom' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $customStart) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $customEnd)) {
        $startSql = $customStart . ' 00:00:00';
        $endSql = $customEnd . ' 23:59:59';
    }

    // 4a. Fetch session history
    $sessSql = "SELECT s.*, u.username
                FROM auth_sessions s
                LEFT JOIN users u ON u.id = s.user_id
                WHERE s.role <> 'Super Admin'
                  AND (s.hospital_id = :hosp OR (s.hospital_id IS NULL AND :hosp2 = 'HOSP-001'))";
    $sessParams = [':hosp' => $hospitalId, ':hosp2' => $hospitalId];
    if ($startSql && $endSql) {
        $sessSql .= " AND s.created_at BETWEEN :s1 AND :e1";
        $sessParams[':s1'] = $startSql;
        $sessParams[':e1'] = $endSql;
    }
    $sessSql .= " ORDER BY s.created_at DESC LIMIT 500";
    $stmtS = $pdo->prepare($sessSql);
    $stmtS->execute($sessParams);
    $sessionRows = $stmtS->fetchAll();

    // 4b. Fetch failed / locked login events
    $failSql = "SELECT *
                FROM login_events
                WHERE event_type IN ('LOGIN_FAILURE', 'ACCOUNT_LOCKED')
                  AND (role IS NULL OR role <> 'Super Admin')
                  AND (hospital_id = :hosp OR (hospital_id IS NULL AND :hosp2 = 'HOSP-001'))";
    $failParams = [':hosp' => $hospitalId, ':hosp2' => $hospitalId];
    if ($startSql && $endSql) {
        $failSql .= " AND occurred_at BETWEEN :s2 AND :e2";
        $failParams[':s2'] = $startSql;
        $failParams[':e2'] = $endSql;
    }
    $failSql .= " ORDER BY occurred_at DESC LIMIT 200";
    $stmtF = $pdo->prepare($failSql);
    $stmtF->execute($failParams);
    $failRows = $stmtF->fetchAll();

    // Merge into unified history records
    $combined = [];
    foreach ($sessionRows as $r) {
        $fmt = formatSessionRow($r, $session['id']);
        $fmt['recordType'] = 'SESSION';
        $fmt['failureReason'] = null;
        $combined[] = $fmt;
    }
    foreach ($failRows as $f) {
        $ua = $f['user_agent'] ?? '';
        $parsed = (!empty($f['device_os']) && !empty($f['browser']))
            ? ['deviceOs' => $f['device_os'], 'browser' => $f['browser'], 'deviceType' => $f['device_type'] ?: 'PC / Desktop']
            : parseUserAgentDetails($ua);
        $ip = $f['ip_address'] ?: '127.0.0.1';
        $combined[] = [
            'id'                     => 'EVT-' . $f['id'],
            'recordType'             => $f['event_type'],
            'userId'                 => (string)($f['user_id'] ?? ''),
            'hospitalId'             => $f['hospital_id'] ?? $hospitalId,
            'userName'               => $f['user_name'] ?: $f['identifier_submitted'],
            'username'               => $f['identifier_submitted'] ?? '',
            'role'                   => ($f['role'] === 'Admin') ? 'Business Admin' : ($f['role'] ?: 'Unverified'),
            'ipAddress'              => $ip,
            'userAgent'              => $ua,
            'deviceOs'               => $parsed['deviceOs'],
            'browser'                => $parsed['browser'],
            'deviceType'             => $parsed['deviceType'],
            'locationNetwork'        => $f['location_network'] ?: classifyNetworkLocation($ip),
            'status'                 => $f['event_type'] === 'ACCOUNT_LOCKED' ? 'LOCKED' : 'FAILED',
            'loginTime'              => $f['occurred_at'],
            'logoutTime'             => null,
            'lastActivityAt'         => $f['occurred_at'],
            'expiresAt'              => null,
            'revokedBy'              => null,
            'durationSeconds'        => null,
            'lastActivitySecondsAgo' => null,
            'isCurrentSession'       => false,
            'failureReason'          => $f['failure_reason_code'] ?: 'Invalid credentials',
        ];
    }

    // Apply search filter (user, username, role, IP)
    if ($search !== '') {
        $q = strtolower($search);
        $combined = array_values(array_filter($combined, function ($item) use ($q) {
            return str_contains(strtolower($item['userName']), $q)
                || str_contains(strtolower($item['username']), $q)
                || str_contains(strtolower($item['role']), $q)
                || str_contains(strtolower($item['ipAddress']), $q)
                || str_contains(strtolower($item['deviceOs'] . ' ' . $item['browser']), $q);
        }));
    }

    // Sort newest loginTime first
    usort($combined, function ($a, $b) {
        return strtotime($b['loginTime'] ?? '1970-01-01') <=> strtotime($a['loginTime'] ?? '1970-01-01');
    });

    $total = count($combined);
    $offset = ($page - 1) * $pageSize;
    $paged = array_slice($combined, $offset, $pageSize);

    jsonResponse([
        'success'  => true,
        'total'    => $total,
        'page'     => $page,
        'pageSize' => $pageSize,
        'records'  => $paged,
    ]);
}

// ============================================================================
// 5. REVOKE SINGLE SESSION (Self OR Business Admin / Business Manager in same tenant, CSRF protected)
// ============================================================================
if ($action === 'revoke' && $method === 'POST') {
    $session = authenticateSession($pdo, true, true);
    verifyCsrfProtection($session);

    $input = getJsonInput();
    $targetId = trim($input['sessionId'] ?? '');
    if (!$targetId) {
        jsonResponse(['success' => false, 'error' => 'Session ID is required.'], 400);
    }

    $stmt = $pdo->prepare("SELECT * FROM auth_sessions WHERE id = :id LIMIT 1");
    $stmt->execute([':id' => $targetId]);
    $target = $stmt->fetch();

    if (!$target) {
        jsonResponse(['success' => false, 'error' => 'Session not found.'], 404);
    }

    // Enforce permission & hospital tenant isolation
    $isOwn = ($target['id'] === $session['id']) || ((string)$target['user_id'] === (string)$session['user_id']);
    $callerHosp = $session['hospital_id'] ?? 'HOSP-001';
    $targetHosp = $target['hospital_id'] ?? 'HOSP-001';

    if (!$isOwn) {
        if (!isSessionManagerRole($session['role'])) {
            jsonResponse(['success' => false, 'error' => 'Forbidden: Insufficient permissions to terminate another user\'s session.'], 403);
        }
        if ($targetHosp !== $callerHosp || isSuperAdminRole($target['role'], $target['user_name'])) {
            jsonResponse(['success' => false, 'error' => 'Forbidden: Cannot terminate sessions outside your hospital scope.'], 403);
        }
    }

    $isSelfCurrent = ($target['id'] === $session['id']);
    $nextStatus = $isSelfCurrent ? 'LOGGED_OUT' : 'REVOKED';
    $eventType = $isSelfCurrent ? 'LOGOUT' : 'SESSION_REVOKED';

    $upd = $pdo->prepare(
        "UPDATE auth_sessions
         SET status = :st, revoked_at = NOW(), revoked_by = :by
         WHERE id = :id AND status = 'ACTIVE'"
    );
    $upd->execute([
        ':st' => $nextStatus,
        ':by' => $session['user_name'],
        ':id' => $target['id'],
    ]);

    if (!isSuperAdminRole($target['role'], $target['user_name'])) {
        $le = $pdo->prepare(
            "INSERT INTO login_events
                (session_id, user_id, hospital_id, user_name, role, identifier_submitted, event_type,
                 ip_address, user_agent, device_os, browser, device_type, location_network, failure_reason_code)
             VALUES
                (:sid, :uid, :hosp, :uname, :role, :ident, :etype,
                 :ip, :ua, :os, :browser, :dtype, :loc, :reason)"
        );
        $le->execute([
            ':sid'     => $target['id'],
            ':uid'     => $target['user_id'],
            ':hosp'    => $targetHosp,
            ':uname'   => $target['user_name'],
            ':role'    => $target['role'],
            ':ident'   => $target['user_name'],
            ':etype'   => $eventType,
            ':ip'      => $target['ip_address'],
            ':ua'      => $target['user_agent'],
            ':os'      => $target['device_os'],
            ':browser' => $target['browser'],
            ':dtype'   => $target['device_type'],
            ':loc'     => $target['location_network'],
            ':reason'  => $isSelfCurrent ? null : "Terminated by {$session['user_name']}",
        ]);

        writeSessionAuditLog(
            $pdo,
            $session['user_name'],
            $session['role'] === 'Admin' ? 'Business Admin' : $session['role'],
            $isSelfCurrent ? 'User Logout' : 'Session Revoked',
            $isSelfCurrent
                ? "{$session['user_name']} ended their active session on {$target['device_os']} ({$target['browser']})."
                : "{$session['user_name']} terminated active session for {$target['user_name']} ({$target['role']}) on {$target['device_os']} · {$target['browser']} ({$target['ip_address']})."
        );
    }

    if ($isSelfCurrent) {
        clearSecureSessionCookie();
    }

    jsonResponse([
        'success'               => true,
        'revokedSessionId'      => $target['id'],
        'revokedCurrentSession' => $isSelfCurrent,
        'message'               => 'Session terminated successfully.',
    ]);
}

// ============================================================================
// 6. REVOKE ALL ACTIVE SESSIONS (Business Admin & Business Manager, CSRF protected)
// ============================================================================
if ($action === 'revoke_all' && $method === 'POST') {
    $session = authenticateSession($pdo, true, true);
    verifyCsrfProtection($session);

    if (!isSessionManagerRole($session['role'])) {
        jsonResponse([
            'success' => false,
            'error'   => 'Forbidden: Only Business Admins and Business Managers can terminate hospital sessions.',
        ], 403);
    }

    $input = getJsonInput();
    $includeCurrent = !empty($input['includeCurrent']);
    $hospitalId = $session['hospital_id'] ?? 'HOSP-001';

    $selectSql = "SELECT * FROM auth_sessions
                  WHERE status = 'ACTIVE'
                    AND revoked_at IS NULL
                    AND role <> 'Super Admin'
                    AND (hospital_id = :hosp OR (hospital_id IS NULL AND :hosp2 = 'HOSP-001'))";
    $params = [':hosp' => $hospitalId, ':hosp2' => $hospitalId];
    if (!$includeCurrent) {
        $selectSql .= " AND id <> :curId";
        $params[':curId'] = $session['id'];
    }

    $stmt = $pdo->prepare($selectSql);
    $stmt->execute($params);
    $targets = $stmt->fetchAll();

    $revokedCount = 0;
    $revokedCurrent = false;

    $updStmt = $pdo->prepare(
        "UPDATE auth_sessions
         SET status = :st, revoked_at = NOW(), revoked_by = :by
         WHERE id = :id AND status = 'ACTIVE'"
    );
    $leStmt = $pdo->prepare(
        "INSERT INTO login_events
            (session_id, user_id, hospital_id, user_name, role, identifier_submitted, event_type,
             ip_address, user_agent, device_os, browser, device_type, location_network, failure_reason_code)
         VALUES
            (:sid, :uid, :hosp, :uname, :role, :ident, :etype,
             :ip, :ua, :os, :browser, :dtype, :loc, :reason)"
    );

    foreach ($targets as $t) {
        $isSelf = ($t['id'] === $session['id']);
        $updStmt->execute([
            ':st' => $isSelf ? 'LOGGED_OUT' : 'REVOKED',
            ':by' => $session['user_name'],
            ':id' => $t['id'],
        ]);
        if ($updStmt->rowCount() > 0) {
            $revokedCount++;
            if ($isSelf) $revokedCurrent = true;

            $leStmt->execute([
                ':sid'     => $t['id'],
                ':uid'     => $t['user_id'],
                ':hosp'    => $t['hospital_id'] ?? $hospitalId,
                ':uname'   => $t['user_name'],
                ':role'    => $t['role'],
                ':ident'   => $t['user_name'],
                ':etype'   => $isSelf ? 'LOGOUT' : 'SESSION_REVOKED',
                ':ip'      => $t['ip_address'],
                ':ua'      => $t['user_agent'],
                ':os'      => $t['device_os'],
                ':browser' => $t['browser'],
                ':dtype'   => $t['device_type'],
                ':loc'     => $t['location_network'],
                ':reason'  => $isSelf ? 'Logged out from all devices' : "Bulk logout by {$session['user_name']}",
            ]);
        }
    }

    writeSessionAuditLog(
        $pdo,
        $session['user_name'],
        $session['role'] === 'Admin' ? 'Business Admin' : $session['role'],
        'Session Revoked',
        "{$session['user_name']} terminated {$revokedCount} active hospital session(s) (" .
        ($includeCurrent ? 'all devices including current' : 'all other devices') . ")."
    );

    if ($revokedCurrent) {
        clearSecureSessionCookie();
    }

    jsonResponse([
        'success'               => true,
        'revokedCount'          => $revokedCount,
        'revokedCurrentSession' => $revokedCurrent,
        'message'               => "Terminated {$revokedCount} active session(s).",
    ]);
}

jsonResponse(['success' => false, 'error' => 'Unsupported sessions action.'], 400);
