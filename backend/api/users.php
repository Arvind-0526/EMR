<?php
/**
 * NexeraWe EMR — Staff & Administrator Users API (MySQL Source of Truth)
 * Enforces hospital_id tenant mapping, duplicate prevention, ENUM status safety, and role mapping.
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

function hasColumn(PDO $pdo, string $table, string $column, bool $refresh = false): bool {
    return tableHasColumn($pdo, $table, $column, $refresh);
}

function ensureUsersHospitalColumn(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        if (!hasColumn($pdo, 'users', 'hospital_id', true)) {
            $pdo->exec("ALTER TABLE users ADD COLUMN hospital_id VARCHAR(50) NULL AFTER id");
            getTableColumns($pdo, 'users', true);
        }
    } catch (Throwable $e) {
        // Non-fatal if DB user lacks ALTER privileges
    }
}

function normalizeDbUserStatus(string $status): string {
    $upper = strtoupper(trim($status));
    if ($upper === 'INACTIVE' || $upper === 'DEACTIVATED' || $upper === '0') {
        return 'deactivated';
    }
    if ($upper === 'SUSPENDED') {
        return 'suspended';
    }
    if ($upper === 'INVITED') {
        return 'invited';
    }
    return 'active';
}

function formatApiUserStatus(?string $dbStatus): string {
    $upper = strtoupper(trim((string)$dbStatus));
    if ($upper === 'DEACTIVATED' || $upper === 'INACTIVE' || $upper === '0') {
        return 'INACTIVE';
    }
    if ($upper === 'SUSPENDED') {
        return 'SUSPENDED';
    }
    return 'ACTIVE';
}

ensureUsersHospitalColumn($pdo);

// Validate session token if provided so revoked/expired sessions are immediately rejected with 401
$callerSession = null;
if (extractSessionToken() !== null) {
    $callerSession = authenticateSession($pdo, true, true);
}

$isCallerSuperAdmin = $callerSession !== null && isSuperAdminRole(
    $callerSession['role'] ?? null,
    $callerSession['username'] ?? $callerSession['user_name'] ?? null
);

// ============================================================================
// GET USERS (Mapped with hospitalId; strictly tenant-scoped for hospital staff)
// ============================================================================
if ($method === 'GET') {
    try {
        $empCol = hasColumn($pdo, 'users', 'employee_code')
            ? 'employee_code'
            : (hasColumn($pdo, 'users', 'employee_id') ? 'employee_id' : 'id');
        $lastLoginCol = hasColumn($pdo, 'users', 'last_login_at')
            ? 'last_login_at'
            : (hasColumn($pdo, 'users', 'last_login') ? 'last_login' : 'created_at');
        $hasHospitalId = hasColumn($pdo, 'users', 'hospital_id');
        $hospSelect = $hasHospitalId ? 'hospital_id' : 'NULL AS hospital_id';

        $where = [];
        $params = [];

        if (hasColumn($pdo, 'users', 'deleted_at')) {
            $where[] = 'deleted_at IS NULL';
        }

        if ($callerSession !== null && !$isCallerSuperAdmin) {
            $callerHospId = (string)($callerSession['hospital_id'] ?? '');
            $where[] = "role <> 'Super Admin'";
            if ($hasHospitalId && $callerHospId !== '') {
                $where[] = 'hospital_id = :hid';
                $params[':hid'] = $callerHospId;
            }
        } elseif (!empty($_GET['hospitalId']) && $hasHospitalId) {
            $where[] = "(hospital_id = :hid OR role = 'Super Admin')";
            $params[':hid'] = trim((string)$_GET['hospitalId']);
        }

        $sql = "SELECT id, {$hospSelect}, {$empCol} AS employee_id, username, full_name, email, role, department, phone, status, {$lastLoginCol} AS last_login, created_at
                FROM users"
            . (!empty($where) ? ' WHERE ' . implode(' AND ', $where) : '')
            . ' ORDER BY id ASC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $users = array_map(function ($u) {
            return [
                'id'         => (string)$u['id'],
                'hospitalId' => $u['hospital_id'] ? (string)$u['hospital_id'] : null,
                'employeeId' => (string)($u['employee_id'] ?? ''),
                'username'   => (string)$u['username'],
                'name'       => (string)$u['full_name'],
                'email'      => (string)$u['email'],
                'role'       => (string)$u['role'],
                'department' => (string)($u['department'] ?? 'General OPD'),
                'phone'      => (string)($u['phone'] ?? ''),
                'status'     => formatApiUserStatus($u['status'] ?? 'active'),
                'lastLogin'  => (string)($u['last_login'] ?? ''),
                'created_at' => (string)($u['created_at'] ?? ''),
            ];
        }, $stmt->fetchAll());

        jsonResponse(['success' => true, 'users' => $users]);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => 'Failed to load users: ' . $e->getMessage()], 500);
    }
}

// ============================================================================
// CREATE USER (With hospital_id, duplicate check, role mapping & RBAC)
// ============================================================================
if ($method === 'POST') {
    if ($callerSession !== null) {
        verifyCsrfProtection($callerSession);
        if (!$isCallerSuperAdmin && !isSessionManagerRole($callerSession['role'] ?? null)) {
            jsonResponse(['success' => false, 'error' => 'Forbidden: Only Business Admin, Business Manager, or Super Admin can create users.'], 403);
        }
    }

    $input = getJsonInput();
    $username = strtolower(trim((string)($input['username'] ?? '')));
    $fullName = trim((string)($input['name'] ?? $input['full_name'] ?? ''));
    $email    = strtolower(trim((string)($input['email'] ?? '')));
    $role     = trim((string)($input['role'] ?? 'Front Desk'));
    $dept     = trim((string)($input['department'] ?? 'General OPD'));
    $phone    = trim((string)($input['phone'] ?? ''));
    $password = (string)($input['password'] ?? 'hospital123');
    $dbStatus = normalizeDbUserStatus((string)($input['status'] ?? 'active'));

    if ($username === '' || $fullName === '' || $email === '') {
        jsonResponse(['success' => false, 'error' => 'Username, full name, and email are required.'], 400);
    }

    if ($role === 'Super Admin' && !$isCallerSuperAdmin) {
        jsonResponse(['success' => false, 'error' => 'Forbidden: Cannot create a Super Admin user from this portal.'], 403);
    }

    // Governance: Business Manager cannot create Business Admin or Business Manager
    if ($callerSession !== null && ($callerSession['role'] ?? '') === 'Business Manager' && in_array($role, ['Admin', 'Business Manager'], true)) {
        jsonResponse(['success' => false, 'error' => 'Only Business Admin can create Business Manager or Admin accounts.'], 403);
    }

    // Resolve authoritative hospital_id (never let a tenant user spoof another hospital_id)
    $hospitalId = null;
    if ($callerSession !== null && !$isCallerSuperAdmin) {
        $hospitalId = (string)($callerSession['hospital_id'] ?? '');
    } else {
        $hospitalId = trim((string)($input['hospitalId'] ?? $input['hospital_id'] ?? ''));
    }

    if ($role !== 'Super Admin' && $hospitalId === '') {
        jsonResponse(['success' => false, 'error' => 'Valid hospitalId is required for hospital user accounts.'], 400);
    }

    // Verify hospital exists in hospital_instances if table is present
    if ($role !== 'Super Admin' && $hospitalId !== '') {
        try {
            $hCheck = $pdo->prepare("SELECT id, status FROM hospital_instances WHERE id = :hid LIMIT 1");
            $hCheck->execute([':hid' => $hospitalId]);
            $hRow = $hCheck->fetch();
            if (!$hRow) {
                jsonResponse(['success' => false, 'error' => "Hospital instance \"{$hospitalId}\" does not exist in database."], 404);
            }
        } catch (Throwable $e) {
            // Legacy DB without hospital_instances table
        }
    }

    // Duplicate prevention on username & email
    $dupStmt = $pdo->prepare("SELECT id, username, email FROM users WHERE LOWER(username) = :u1 OR LOWER(email) = :e1 LIMIT 1");
    $dupStmt->execute([':u1' => $username, ':e1' => $email]);
    $dup = $dupStmt->fetch();
    if ($dup) {
        jsonResponse([
            'success' => false,
            'error'   => "A user account with username \"{$username}\" or email \"{$email}\" already exists.",
        ], 409);
    }

    $empId = trim((string)($input['employeeId'] ?? '')) ?: ('EMP-' . strtoupper(substr(preg_replace('/[^a-zA-Z]/', '', $role) ?: 'STF', 0, 3)) . '-' . random_int(1000, 9999));
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $userCols = getTableColumns($pdo, 'users');
    $empCol = in_array('employee_code', $userCols, true)
        ? 'employee_code'
        : (in_array('employee_id', $userCols, true) ? 'employee_id' : null);

    // Prevent unique employee_code collision
    if ($empCol !== null) {
        $dupEmp = $pdo->prepare("SELECT id FROM users WHERE `{$empCol}` = :ec LIMIT 1");
        $dupEmp->execute([':ec' => $empId]);
        if ($dupEmp->fetch()) {
            $empId = 'EMP-' . strtoupper(substr(preg_replace('/[^a-zA-Z]/', '', $role) ?: 'STF', 0, 3)) . '-' . random_int(10000, 99999);
        }
    }

    try {
        $userFieldMap = [
            'hospital_id'   => $role === 'Super Admin' ? null : $hospitalId,
            'username'      => substr($username, 0, 50),
            'password_hash' => $hash,
            'full_name'     => substr($fullName, 0, 150),
            'email'         => substr($email, 0, 254),
            'role'          => $role,
            'department'    => substr($dept, 0, 100),
            'phone'         => substr($phone, 0, 30),
            'status'        => $dbStatus,
        ];
        if ($empCol !== null) {
            $userFieldMap[$empCol] = $empId;
        }

        $insertCols = [];
        $insertPlaceholders = [];
        $insertParams = [];
        foreach ($userFieldMap as $col => $val) {
            if (empty($userCols) || in_array($col, $userCols, true)) {
                $insertCols[] = "`{$col}`";
                $insertPlaceholders[] = ":{$col}";
                $insertParams[":{$col}"] = $val;
            }
        }
        if (in_array('created_at', $userCols, true)) {
            $insertCols[] = '`created_at`';
            $insertPlaceholders[] = 'NOW()';
        }

        $stmt = $pdo->prepare(
            'INSERT INTO users (' . implode(', ', $insertCols) . ') VALUES (' . implode(', ', $insertPlaceholders) . ')'
        );
        $stmt->execute($insertParams);

        $newId = (int)$pdo->lastInsertId();

        // Map user_roles relation when roles table is present
        try {
            $roleLookup = $pdo->prepare("SELECT id FROM roles WHERE name = :rname LIMIT 1");
            $roleLookup->execute([':rname' => $role]);
            $roleRow = $roleLookup->fetch();
            if ($roleRow) {
                $ur = $pdo->prepare("INSERT IGNORE INTO user_roles (user_id, role_id, assigned_by) VALUES (:uid, :rid, :by)");
                $ur->execute([
                    ':uid' => $newId,
                    ':rid' => (int)$roleRow['id'],
                    ':by'  => $callerSession['user_name'] ?? 'Admin',
                ]);
            }
        } catch (Throwable $e) {}

        // If role is Doctor, also insert into doctors table so Front Desk can route immediately
        if ($role === 'Doctor') {
            try {
                $docStmt = $pdo->prepare(
                    'INSERT INTO doctors (doctor_code, name, department, specialization, room, phone, status)
                     VALUES (:code, :name, :dept, :spec, :room, :phone, "Available")'
                );
                $docStmt->execute([
                    ':code'  => 'DOC-' . random_int(1000, 9999),
                    ':name'  => $fullName,
                    ':dept'  => $dept,
                    ':spec'  => trim((string)($input['specialization'] ?? 'Consultant Physician')),
                    ':room'  => trim((string)($input['room'] ?? 'Room 106')),
                    ':phone' => $phone,
                ]);
            } catch (Throwable $e) {}
        }

        writeSessionAuditLog(
            $pdo,
            $callerSession['user_name'] ?? 'Admin',
            $callerSession['role'] ?? 'Admin',
            'User Created',
            "Created {$role} account for {$fullName} ({$username}) in {$hospitalId}"
        );

        jsonResponse([
            'success' => true,
            'message' => 'Staff user created successfully in MySQL',
            'user'    => [
                'id'         => (string)$newId,
                'hospitalId' => $role === 'Super Admin' ? null : $hospitalId,
                'employeeId' => $empId,
                'username'   => $username,
                'name'       => $fullName,
                'email'      => $email,
                'role'       => $role,
                'department' => $dept,
                'phone'      => $phone,
                'status'     => formatApiUserStatus($dbStatus),
            ],
        ], 201);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => 'Failed to create user: ' . $e->getMessage()], 500);
    }
}

// ============================================================================
// UPDATE USER (Status, password, profile fields with tenant isolation)
// ============================================================================
if ($method === 'PUT') {
    if ($callerSession !== null) {
        verifyCsrfProtection($callerSession);
    }

    $input = getJsonInput();
    $rawId      = $input['id'] ?? null;
    $username   = trim((string)($input['username'] ?? ''));
    $employeeId = trim((string)($input['employeeId'] ?? $input['employee_id'] ?? $input['employeeCode'] ?? ''));
    $status     = trim((string)($input['status'] ?? ''));
    $password   = trim((string)($input['password'] ?? ''));
    $fullName   = trim((string)($input['name'] ?? $input['full_name'] ?? ''));
    $email      = trim((string)($input['email'] ?? ''));
    $phone      = isset($input['phone']) ? trim((string)$input['phone']) : null;
    $department = trim((string)($input['department'] ?? ''));
    $role       = trim((string)($input['role'] ?? ''));

    if (!$rawId && $username === '' && $employeeId === '') {
        jsonResponse(['success' => false, 'error' => 'User identifier (id, username, or employeeId) is required.'], 400);
    }

    $updates = [];
    $params = [];

    if ($status !== '') {
        $dbStatus = normalizeDbUserStatus($status);
        $updates[] = 'status = :status';
        $params[':status'] = $dbStatus;
    }

    if ($password !== '') {
        $updates[] = 'password_hash = :password_hash';
        $params[':password_hash'] = password_hash($password, PASSWORD_DEFAULT);
    }

    if ($fullName !== '') {
        $updates[] = 'full_name = :fname';
        $params[':fname'] = $fullName;
    }

    if ($email !== '') {
        $updates[] = 'email = :email';
        $params[':email'] = strtolower($email);
    }

    if ($phone !== null) {
        $updates[] = 'phone = :phone';
        $params[':phone'] = $phone;
    }

    if ($department !== '') {
        $updates[] = 'department = :dept';
        $params[':dept'] = $department;
    }

    if ($role !== '' && $role !== 'Super Admin') {
        $updates[] = 'role = :role';
        $params[':role'] = $role;
    }

    if (empty($updates)) {
        jsonResponse(['success' => false, 'error' => 'No fields provided to update.'], 400);
    }

    // Build WHERE clause: match by username, numeric id, or employee ID
    $whereClauses = [];
    if ($username !== '') {
        $whereClauses[] = 'LOWER(username) = LOWER(:u)';
        $params[':u'] = $username;
    }

    $numericId = is_numeric($rawId) ? (int)$rawId : 0;
    if ($numericId > 0) {
        $whereClauses[] = 'id = :num_id';
        $params[':num_id'] = $numericId;
    } elseif (is_string($rawId) && preg_match('/^USR-(\d+)$/', $rawId, $m)) {
        $whereClauses[] = 'id = :extracted_id';
        $params[':extracted_id'] = (int)$m[1];
    }

    if ($employeeId !== '') {
        $empCol = hasColumn($pdo, 'users', 'employee_code')
            ? 'employee_code'
            : (hasColumn($pdo, 'users', 'employee_id') ? 'employee_id' : null);
        if ($empCol !== null) {
            $whereClauses[] = "`{$empCol}` = :eid";
            $params[':eid'] = $employeeId;
        }
    }

    if (empty($whereClauses)) {
        jsonResponse(['success' => false, 'error' => 'Could not determine user record to update.'], 400);
    }

    $scopeClause = '';
    if ($callerSession !== null && !$isCallerSuperAdmin) {
        // Non-Super Admins can only update users within their own hospital_id
        $callerHospId = (string)($callerSession['hospital_id'] ?? '');
        if ($callerHospId !== '' && hasColumn($pdo, 'users', 'hospital_id')) {
            $scopeClause = " AND hospital_id = :scope_hid AND role <> 'Super Admin'";
            $params[':scope_hid'] = $callerHospId;
        }
    }

    $sql = 'UPDATE users SET ' . implode(', ', $updates) . ' WHERE (' . implode(' OR ', $whereClauses) . ')' . $scopeClause;
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    jsonResponse([
        'success'       => true,
        'message'       => 'User updated successfully in MySQL database',
        'updatedStatus' => isset($params[':status']) ? formatApiUserStatus($params[':status']) : null,
    ]);
}

jsonResponse(['success' => false, 'error' => 'Unsupported HTTP method'], 405);
