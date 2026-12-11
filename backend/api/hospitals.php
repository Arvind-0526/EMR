<?php
/**
 * NexeraWe EMR — Hospital / Business Instances Persistence API (MySQL Source of Truth)
 *
 * Endpoints:
 *   GET    ?action=list           -> Fetch registered hospital_instances from MySQL
 *   GET    ?action=current        -> Fetch current authenticated user's hospital record
 *   GET    ?action=audit_logs     -> Fetch persistent Super Admin governance audit logs
 *   POST   ?action=provision      -> Atomically insert hospital_instances + Business Admin user + user_roles + settings
 *   PUT    ?action=status         -> Activate / Suspend / Deactivate hospital + cascade to users & sessions
 *   PUT    ?action=update         -> Update hospital legal/location/operational fields + sync hospital_settings
 *   PUT    ?action=reset_password -> Reset hospital Business Admin password_hash + revoke active sessions
 *   DELETE ?id=<hospital_id>      -> Permanently delete hospital instance and its scoped users
 */

if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}
require_once __DIR__ . '/session_helper.php';
require_once __DIR__ . '/department_defaults.php';

$pdo = getDbConnection();
ensureSessionSchema($pdo);
ensureHospitalSchema($pdo);
ensureDepartmentsSchema($pdo);

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? ($method === 'GET' ? 'list' : ($method === 'POST' ? 'provision' : ($method === 'DELETE' ? 'delete' : 'update')));

// Validate session token if provided so revoked/expired sessions are immediately rejected with 401
$callerSession = null;
if (extractSessionToken() !== null) {
    $callerSession = authenticateSession($pdo, true, true);
}

/**
 * Ensures hospital_instances, users.hospital_id, and super_admin_audit_logs exist on existing deployments.
 */
function ensureHospitalSchema(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;

    try {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `hospital_instances` (
              `id` VARCHAR(50) PRIMARY KEY,
              `hospital_code` VARCHAR(50) NOT NULL UNIQUE,
              `hospital_name` VARCHAR(255) NOT NULL,
              `hospital_tagline` VARCHAR(255) DEFAULT '',
              `registration_number` VARCHAR(100) NOT NULL,
              `tax_number` VARCHAR(100) NOT NULL,
              `accreditations` TEXT,
              `address` VARCHAR(255) NOT NULL,
              `city` VARCHAR(100) NOT NULL,
              `state` VARCHAR(100) DEFAULT '',
              `postal_code` VARCHAR(30) DEFAULT '',
              `country` VARCHAR(100) NOT NULL DEFAULT 'India',
              `contact_phone` VARCHAR(50) NOT NULL,
              `emergency_phone` VARCHAR(50) DEFAULT '',
              `official_email` VARCHAR(254) NOT NULL DEFAULT '',
              `admin_name` VARCHAR(150) NOT NULL,
              `admin_username` VARCHAR(50) NOT NULL UNIQUE,
              `admin_email` VARCHAR(254) NOT NULL UNIQUE,
              `admin_phone` VARCHAR(50) DEFAULT '',
              `currency_code` VARCHAR(10) NOT NULL DEFAULT 'INR',
              `currency_symbol` VARCHAR(10) NOT NULL DEFAULT '₹',
              `timezone` VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata (IST, UTC+05:30)',
              `invoice_prefix` VARCHAR(30) NOT NULL DEFAULT 'INV-2026-',
              `consultation_grace_period_days` INT NOT NULL DEFAULT 7,
              `status` ENUM('ACTIVE', 'SUSPENDED', 'DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
              `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
              `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              INDEX `idx_hospitals_code` (`hospital_code`),
              INDEX `idx_hospitals_status` (`status`),
              INDEX `idx_hospitals_admin_email` (`admin_email`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $cols = getTableColumns($pdo, 'hospital_instances', true);
        if (!empty($cols) && !in_array('admin_phone', $cols, true)) {
            $pdo->exec("ALTER TABLE hospital_instances ADD COLUMN admin_phone VARCHAR(50) DEFAULT '' AFTER admin_email");
            getTableColumns($pdo, 'hospital_instances', true);
        }

        $userCols = getTableColumns($pdo, 'users', true);
        if (!empty($userCols) && !in_array('hospital_id', $userCols, true)) {
            $pdo->exec("ALTER TABLE users ADD COLUMN hospital_id VARCHAR(50) NULL AFTER id");
            getTableColumns($pdo, 'users', true);
        }

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `hospital_settings` (
              `id` INT AUTO_INCREMENT PRIMARY KEY,
              `setting_key` VARCHAR(80) NOT NULL UNIQUE,
              `setting_value` JSON NOT NULL,
              `updated_by` VARCHAR(100) DEFAULT 'Admin',
              `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `super_admin_audit_logs` (
              `id` VARCHAR(64) PRIMARY KEY,
              `occurred_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
              `actor` VARCHAR(150) NOT NULL DEFAULT 'Global Super Admin',
              `action` VARCHAR(64) NOT NULL,
              `hospital_id` VARCHAR(50) NOT NULL,
              `hospital_name` VARCHAR(255) NOT NULL,
              `details` TEXT NOT NULL,
              `status` ENUM('SUCCESS', 'FAILED') NOT NULL DEFAULT 'SUCCESS',
              INDEX `idx_sa_audit_time` (`occurred_at`),
              INDEX `idx_sa_audit_hospital` (`hospital_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        if (tableExists($pdo, 'roles')) {
            $pdo->exec("
                INSERT IGNORE INTO `roles` (`name`, `display_name`, `description`, `is_system_role`, `is_active`) VALUES
                ('Admin', 'Business Admin', 'Primary hospital administrator provisioned by Super Admin', 1, 1),
                ('Business Manager', 'Business Manager', 'Delegated hospital operations manager with administrative privileges', 1, 1)
            ");
        }
    } catch (Throwable $e) {
        // Non-fatal if DB user lacks DDL privileges; migration SQL handles initial setup
    }
}

function resolveUsersEmployeeColumn(PDO $pdo): ?string {
    $cols = getTableColumns($pdo, 'users');
    if (in_array('employee_code', $cols, true)) {
        return 'employee_code';
    }
    if (in_array('employee_id', $cols, true)) {
        return 'employee_id';
    }
    return null;
}

function requireSuperAdminMutation(PDO $pdo, ?array $callerSession): array {
    if ($callerSession === null) {
        $callerSession = authenticateSession($pdo, true, true);
    }
    if (!isSuperAdminRole($callerSession['role'] ?? null, $callerSession['username'] ?? $callerSession['user_name'] ?? null)) {
        jsonResponse([
            'success' => false,
            'error'   => 'Forbidden: Global Super Administrator authorization is required for this operation.',
        ], 403);
    }
    verifyCsrfProtection($callerSession);
    return $callerSession;
}

function writeSuperAdminAudit(
    PDO $pdo,
    string $actor,
    string $action,
    string $hospitalId,
    string $hospitalName,
    string $details,
    string $status = 'SUCCESS'
): array {
    $id = 'slog-' . bin2hex(random_bytes(8));
    $now = date('Y-m-d H:i:s');
    try {
        $stmt = $pdo->prepare(
            "INSERT INTO super_admin_audit_logs (id, occurred_at, actor, action, hospital_id, hospital_name, details, status)
             VALUES (:id, :ts, :actor, :act, :hid, :hname, :details, :st)"
        );
        $stmt->execute([
            ':id'      => $id,
            ':ts'      => $now,
            ':actor'   => $actor,
            ':act'     => $action,
            ':hid'     => $hospitalId,
            ':hname'   => $hospitalName,
            ':details' => $details,
            ':st'      => $status,
        ]);
    } catch (Throwable $e) {
        // Non-fatal
    }
    return [
        'id'           => $id,
        'timestamp'    => substr($now, 0, 16),
        'actor'        => $actor,
        'action'       => $action,
        'hospitalId'   => $hospitalId,
        'hospitalName' => $hospitalName,
        'details'      => $details,
        'status'       => $status,
    ];
}

function formatHospitalRow(array $row, int $staffCount = 1, int $deptCount = 1): array {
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

        'activeDepartmentsCount'      => max(1, $deptCount),
        'activeStaffCount'            => max(1, $staffCount),
        'lastActive'                  => 'Synced with MySQL',
    ];
}

function getStaffCountsByHospital(PDO $pdo): array {
    $counts = [];
    try {
        $stmt = $pdo->query("SELECT hospital_id, COUNT(*) AS cnt FROM users WHERE hospital_id IS NOT NULL AND role <> 'Super Admin' GROUP BY hospital_id");
        foreach ($stmt->fetchAll() as $r) {
            $counts[(string)$r['hospital_id']] = (int)$r['cnt'];
        }
    } catch (Throwable $e) {}
    return $counts;
}

function syncHospitalSettingsRow(PDO $pdo, array $hospitalData, string $actor, bool $throwOnError = false): void {
    try {
        if (!tableExists($pdo, 'hospital_settings')) {
            return;
        }
        $settingKey = 'general_' . $hospitalData['id'];
        $existing = [];
        $sel = $pdo->prepare("SELECT setting_value FROM hospital_settings WHERE setting_key = :k LIMIT 1");
        $sel->execute([':k' => $settingKey]);
        $row = $sel->fetch();
        if ($row && !empty($row['setting_value'])) {
            $decoded = json_decode((string)$row['setting_value'], true);
            if (is_array($decoded)) $existing = $decoded;
        }

        $merged = array_merge([
            'autoLockoutAttempts'   => 5,
            'sessionTimeoutMinutes' => 30,
        ], $existing, [
            'hospitalId'                  => $hospitalData['id'],
            'hospitalName'                => $hospitalData['hospitalName'],
            'hospitalTagline'             => $hospitalData['hospitalTagline'],
            'registrationNumber'          => $hospitalData['registrationNumber'],
            'taxNumber'                   => $hospitalData['taxNumber'],
            'accreditation'               => is_array($hospitalData['accreditations'])
                ? implode(', ', $hospitalData['accreditations'])
                : (string)$hospitalData['accreditations'],
            'address'                     => $hospitalData['address'],
            'city'                        => $hospitalData['city'],
            'state'                       => $hospitalData['state'],
            'postalCode'                  => $hospitalData['postalCode'],
            'country'                     => $hospitalData['country'],
            'contactPhone'                => $hospitalData['contactPhone'],
            'emergencyPhone'              => $hospitalData['emergencyPhone'],
            'contactEmail'                => $hospitalData['officialEmail'] ?: $hospitalData['adminEmail'],
            'currencyCode'                => $hospitalData['currencyCode'],
            'currencySymbol'              => $hospitalData['currencySymbol'],
            'timezone'                    => $hospitalData['timezone'],
            'invoicePrefix'               => $hospitalData['invoicePrefix'],
            'consultationGracePeriodDays' => (int)$hospitalData['consultationGracePeriodDays'],
            'updatedBy'                   => $actor,
            'updatedAt'                   => date('Y-m-d H:i'),
        ]);

        $jsonStr = json_encode($merged, JSON_UNESCAPED_UNICODE);
        $ins = $pdo->prepare(
            "INSERT INTO hospital_settings (setting_key, setting_value, updated_by)
             VALUES (:k, :v1, :a1)
             ON DUPLICATE KEY UPDATE setting_value = :v2, updated_by = :a2"
        );
        $ins->execute([
            ':k'  => $settingKey,
            ':v1' => $jsonStr,
            ':a1' => $actor,
            ':v2' => $jsonStr,
            ':a2' => $actor,
        ]);
    } catch (Throwable $e) {
        if ($throwOnError) {
            throw $e;
        }
    }
}

// ============================================================================
// 1. GET HOSPITAL LIST (Scoped by caller role)
// ============================================================================
if ($method === 'GET' && $action === 'list') {
    try {
        $staffCounts = getStaffCountsByHospital($pdo);

        // If authenticated as a regular hospital user (non-Super Admin), strictly scope to their own hospital
        if ($callerSession !== null && !isSuperAdminRole($callerSession['role'] ?? null, $callerSession['username'] ?? null)) {
            $hospId = $callerSession['hospital_id'] ?? '';
            $stmt = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :hid LIMIT 1");
            $stmt->execute([':hid' => $hospId]);
            $rows = $stmt->fetchAll();
            $formatted = array_map(
                fn($r) => formatHospitalRow($r, $staffCounts[(string)$r['id']] ?? 1),
                $rows
            );
            jsonResponse([
                'success'   => true,
                'hospitals' => $formatted,
            ]);
        }

        // Super Admin or pre-login directory bootstrap: load all registered businesses from MySQL
        $stmt = $pdo->query("SELECT * FROM hospital_instances ORDER BY created_at ASC");
        $rows = $stmt->fetchAll();
        $formatted = array_map(
            fn($r) => formatHospitalRow($r, $staffCounts[(string)$r['id']] ?? 1),
            $rows
        );

        $response = [
            'success'   => true,
            'hospitals' => $formatted,
        ];

        // Include persistent Super Admin audit logs only when authenticated as Super Admin
        if ($callerSession !== null && isSuperAdminRole($callerSession['role'] ?? null, $callerSession['username'] ?? null)) {
            $logStmt = $pdo->query("SELECT * FROM super_admin_audit_logs ORDER BY occurred_at DESC LIMIT 200");
            $response['auditLogs'] = array_map(function ($l) {
                return [
                    'id'           => (string)$l['id'],
                    'timestamp'    => substr((string)$l['occurred_at'], 0, 16),
                    'actor'        => (string)$l['actor'],
                    'action'       => (string)$l['action'],
                    'hospitalId'   => (string)$l['hospital_id'],
                    'hospitalName' => (string)$l['hospital_name'],
                    'details'      => (string)$l['details'],
                    'status'       => (string)$l['status'],
                ];
            }, $logStmt->fetchAll());
        }

        jsonResponse($response);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => 'Failed to load hospital instances: ' . $e->getMessage()], 500);
    }
}

// ============================================================================
// 2. GET CURRENT USER'S HOSPITAL RECORD
// ============================================================================
if ($method === 'GET' && $action === 'current') {
    $session = $callerSession ?? authenticateSession($pdo, true, true);
    $hospId = $session['hospital_id'] ?? '';
    $stmt = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :hid LIMIT 1");
    $stmt->execute([':hid' => $hospId]);
    $row = $stmt->fetch();

    if (!$row) {
        jsonResponse(['success' => false, 'error' => 'Hospital record not found for current user.'], 404);
    }

    $staffCounts = getStaffCountsByHospital($pdo);
    jsonResponse([
        'success'  => true,
        'hospital' => formatHospitalRow($row, $staffCounts[(string)$row['id']] ?? 1),
    ]);
}

// ============================================================================
// 3. GET SUPER ADMIN AUDIT LOGS
// ============================================================================
if ($method === 'GET' && $action === 'audit_logs') {
    $session = $callerSession ?? authenticateSession($pdo, true, true);
    if (!isSuperAdminRole($session['role'] ?? null, $session['username'] ?? null)) {
        jsonResponse(['success' => false, 'error' => 'Forbidden: Super Admin access required.'], 403);
    }
    $logStmt = $pdo->query("SELECT * FROM super_admin_audit_logs ORDER BY occurred_at DESC LIMIT 200");
    $logs = array_map(function ($l) {
        return [
            'id'           => (string)$l['id'],
            'timestamp'    => substr((string)$l['occurred_at'], 0, 16),
            'actor'        => (string)$l['actor'],
            'action'       => (string)$l['action'],
            'hospitalId'   => (string)$l['hospital_id'],
            'hospitalName' => (string)$l['hospital_name'],
            'details'      => (string)$l['details'],
            'status'       => (string)$l['status'],
        ];
    }, $logStmt->fetchAll());

    jsonResponse(['success' => true, 'auditLogs' => $logs]);
}

// ============================================================================
// 4. PROVISION NEW HOSPITAL BUSINESS (Atomic MySQL Transaction)
// ============================================================================
if ($method === 'POST' && $action === 'provision') {
    $session = requireSuperAdminMutation($pdo, $callerSession);
    $input = getJsonInput();

    $adminName      = trim((string)($input['adminName'] ?? ''));
    $adminUsername  = strtolower(trim((string)($input['adminUsername'] ?? '')));
    $adminEmail     = strtolower(trim((string)($input['adminEmail'] ?? '')));
    $adminPassword  = (string)($input['adminPassword'] ?? '');
    $adminPhone     = trim((string)($input['adminPhone'] ?? ''));

    $hospitalName       = trim((string)($input['hospitalName'] ?? ''));
    $hospitalTagline    = trim((string)($input['hospitalTagline'] ?? ''));
    $registrationNumber = trim((string)($input['registrationNumber'] ?? ''));
    $taxNumber          = trim((string)($input['taxNumber'] ?? ''));
    $accreditations     = is_array($input['accreditations'] ?? null) ? $input['accreditations'] : [];

    $address        = trim((string)($input['address'] ?? ''));
    $city           = trim((string)($input['city'] ?? ''));
    $state          = trim((string)($input['state'] ?? ''));
    $postalCode     = trim((string)($input['postalCode'] ?? ''));
    $country        = trim((string)($input['country'] ?? 'India'));
    $contactPhone   = trim((string)($input['contactPhone'] ?? ''));
    $emergencyPhone = trim((string)($input['emergencyPhone'] ?? ''));
    $rawOfficialEmail = strtolower(trim((string)($input['officialEmail'] ?? '')));
    $officialEmail    = $rawOfficialEmail !== '' ? $rawOfficialEmail : $adminEmail;

    $currencyCode   = strtoupper(trim((string)($input['currencyCode'] ?? 'INR'))) ?: 'INR';
    $currencySymbol = trim((string)($input['currencySymbol'] ?? '₹')) ?: '₹';
    $timezone       = trim((string)($input['timezone'] ?? 'Asia/Kolkata (IST, UTC+05:30)'));
    $invoicePrefix  = trim((string)($input['invoicePrefix'] ?? 'INV-2026-')) ?: 'INV-2026-';
    $graceDays      = max(0, min(60, (int)($input['consultationGracePeriodDays'] ?? 7)));

    // Input validation
    if ($adminName === '' || strlen($adminUsername) < 3 || strlen($adminUsername) > 50 || !filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(['success' => false, 'error' => 'Valid Administrator Name, Username (3-50 chars), and Email are required.'], 400);
    }
    if (strlen($adminPassword) < 6) {
        jsonResponse(['success' => false, 'error' => 'Administrator password must be at least 6 characters long.'], 400);
    }
    if ($hospitalName === '' || $registrationNumber === '' || $taxNumber === '' || $address === '' || $city === '' || $contactPhone === '') {
        jsonResponse(['success' => false, 'error' => 'Hospital Name, Registration Number, Tax ID, Address, City, and Contact Phone are required.'], 400);
    }
    if ($adminUsername === 'superadmin') {
        jsonResponse(['success' => false, 'error' => 'Reserved username "superadmin" cannot be assigned to a hospital business.'], 400);
    }

    // Inspect live MySQL schemas BEFORE starting the transaction (zero DDL inside transaction)
    $hospCols = getTableColumns($pdo, 'hospital_instances');
    $userCols = getTableColumns($pdo, 'users');
    $empCol = resolveUsersEmployeeColumn($pdo);
    $hasRolesTable = tableExists($pdo, 'roles') && tableExists($pdo, 'user_roles');
    $staffCols = getTableColumns($pdo, 'staff_profiles');
    $hasStaffProfiles = !empty($staffCols);

    try {
        $pdo->beginTransaction();

        // Duplicate prevention across BOTH hospital_instances AND users
        $dupHosp = $pdo->prepare(
            "SELECT id, hospital_name FROM hospital_instances
             WHERE LOWER(admin_username) = :u1 OR LOWER(admin_email) = :e1
             LIMIT 1"
        );
        $dupHosp->execute([':u1' => $adminUsername, ':e1' => $adminEmail]);
        if ($dupHosp->fetch()) {
            $pdo->rollBack();
            jsonResponse([
                'success' => false,
                'error'   => "A hospital business with administrator username \"{$adminUsername}\" or email \"{$adminEmail}\" already exists.",
            ], 409);
        }

        $dupUser = $pdo->prepare(
            "SELECT id FROM users
             WHERE LOWER(username) = :u1 OR LOWER(email) = :e1
             LIMIT 1"
        );
        $dupUser->execute([':u1' => $adminUsername, ':e1' => $adminEmail]);
        if ($dupUser->fetch()) {
            $pdo->rollBack();
            jsonResponse([
                'success' => false,
                'error'   => "A user account with username \"{$adminUsername}\" or email \"{$adminEmail}\" is already registered.",
            ], 409);
        }

        // Generate guaranteed-unique sequential hospital_id (HOSP-001, HOSP-002, ...)
        $existingIds = $pdo->query("SELECT id, hospital_code FROM hospital_instances FOR UPDATE")->fetchAll();
        $maxNum = 0;
        $existingCodes = [];
        foreach ($existingIds as $row) {
            if (preg_match('/(\d+)$/', (string)$row['id'], $m)) {
                $n = (int)$m[1];
                if ($n > $maxNum) $maxNum = $n;
            }
            $existingCodes[strtoupper((string)$row['hospital_code'])] = true;
        }
        $nextNum = $maxNum + 1;
        $hospitalId = 'HOSP-' . str_pad((string)$nextNum, 3, '0', STR_PAD_LEFT);

        $cityLetters = preg_replace('/[^a-zA-Z]/', '', $city);
        $cityPrefix = strtoupper(substr($cityLetters !== '' ? $cityLetters : 'HSP', 0, 3));
        $codeSuffix = $nextNum;
        $hospitalCode = $cityPrefix . '-' . str_pad((string)$codeSuffix, 2, '0', STR_PAD_LEFT);
        while (isset($existingCodes[$hospitalCode])) {
            $codeSuffix++;
            $hospitalCode = $cityPrefix . '-' . str_pad((string)$codeSuffix, 2, '0', STR_PAD_LEFT);
        }

        // 1. Insert business into hospital_instances (dynamically aligned to live columns)
        $hospFieldMap = [
            'id'                             => $hospitalId,
            'hospital_code'                  => $hospitalCode,
            'hospital_name'                  => substr($hospitalName, 0, 255),
            'hospital_tagline'               => substr($hospitalTagline, 0, 255),
            'registration_number'            => substr($registrationNumber, 0, 100),
            'tax_number'                     => substr($taxNumber, 0, 100),
            'accreditations'                 => json_encode(array_values($accreditations), JSON_UNESCAPED_UNICODE),
            'address'                        => substr($address, 0, 255),
            'city'                           => substr($city, 0, 100),
            'state'                          => substr($state, 0, 100),
            'postal_code'                    => substr($postalCode, 0, 30),
            'country'                        => substr($country, 0, 100),
            'contact_phone'                  => substr($contactPhone, 0, 50),
            'emergency_phone'                => substr($emergencyPhone, 0, 50),
            'official_email'                 => substr($officialEmail, 0, 254),
            'admin_name'                     => substr($adminName, 0, 150),
            'admin_username'                 => substr($adminUsername, 0, 50),
            'admin_email'                    => substr($adminEmail, 0, 254),
            'admin_phone'                    => substr($adminPhone, 0, 50),
            'currency_code'                  => substr($currencyCode, 0, 10),
            'currency_symbol'                => substr($currencySymbol, 0, 10),
            'timezone'                       => substr($timezone, 0, 100),
            'invoice_prefix'                 => substr($invoicePrefix, 0, 30),
            'consultation_grace_period_days' => $graceDays,
            'status'                         => 'ACTIVE',
        ];
        $hospInsertCols = [];
        $hospPlaceholders = [];
        $hospParams = [];
        foreach ($hospFieldMap as $col => $val) {
            if (empty($hospCols) || in_array($col, $hospCols, true)) {
                $hospInsertCols[] = "`{$col}`";
                $hospPlaceholders[] = ":{$col}";
                $hospParams[":{$col}"] = $val;
            }
        }
        $insHosp = $pdo->prepare(
            'INSERT INTO hospital_instances (' . implode(', ', $hospInsertCols) . ') VALUES (' . implode(', ', $hospPlaceholders) . ')'
        );
        $insHosp->execute($hospParams);

        // 2. Insert Business Admin into users table mapped to this hospital_id using actual column names (employee_code)
        $empCode = 'EMP-' . $hospitalCode . '-001';
        if ($empCol !== null) {
            $dupEmp = $pdo->prepare("SELECT id FROM users WHERE `{$empCol}` = :ec LIMIT 1");
            $dupEmp->execute([':ec' => $empCode]);
            if ($dupEmp->fetch()) {
                $empCode = 'EMP-' . $hospitalCode . '-' . random_int(100, 999);
            }
        }

        $passwordHash = password_hash($adminPassword, PASSWORD_DEFAULT);
        $userFieldMap = [
            'hospital_id'   => $hospitalId,
            'username'      => substr($adminUsername, 0, 50),
            'password_hash' => $passwordHash,
            'email'         => substr($adminEmail, 0, 254),
            'phone'         => substr($adminPhone, 0, 30),
            'full_name'     => substr($adminName, 0, 150),
            'role'          => 'Admin',
            'department'    => 'Executive Operations',
            'status'        => 'active',
        ];
        if ($empCol !== null) {
            $userFieldMap[$empCol] = $empCode;
        }

        $userInsertCols = [];
        $userPlaceholders = [];
        $userParams = [];
        foreach ($userFieldMap as $col => $val) {
            if (empty($userCols) || in_array($col, $userCols, true)) {
                $userInsertCols[] = "`{$col}`";
                $userPlaceholders[] = ":{$col}";
                $userParams[":{$col}"] = $val;
            }
        }
        if (in_array('created_at', $userCols, true)) {
            $userInsertCols[] = '`created_at`';
            $userPlaceholders[] = 'NOW()';
        }

        $insUser = $pdo->prepare(
            'INSERT INTO users (' . implode(', ', $userInsertCols) . ') VALUES (' . implode(', ', $userPlaceholders) . ')'
        );
        $insUser->execute($userParams);
        $newUserId = (int)$pdo->lastInsertId();

        // 3. Map user to Admin / Hospital Admin role in user_roles table
        if ($hasRolesTable) {
            $roleStmt = $pdo->query("SELECT id FROM roles WHERE name IN ('Admin', 'Hospital Admin') ORDER BY FIELD(name, 'Admin', 'Hospital Admin') LIMIT 1");
            $roleRow = $roleStmt->fetch();
            if ($roleRow) {
                $urCols = getTableColumns($pdo, 'user_roles');
                if (in_array('assigned_by', $urCols, true)) {
                    $urStmt = $pdo->prepare(
                        "INSERT IGNORE INTO user_roles (user_id, role_id, assigned_by) VALUES (:uid, :rid, :by)"
                    );
                    $urStmt->execute([
                        ':uid' => $newUserId,
                        ':rid' => (int)$roleRow['id'],
                        ':by'  => $session['user_name'] ?? 'Global Super Admin',
                    ]);
                } else {
                    $urStmt = $pdo->prepare(
                        "INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (:uid, :rid)"
                    );
                    $urStmt->execute([
                        ':uid' => $newUserId,
                        ':rid' => (int)$roleRow['id'],
                    ]);
                }
            }
        }

        // 4. Create matching Business Admin employment profile in staff_profiles (when table exists)
        if ($hasStaffProfiles) {
            $nameParts = preg_split('/\s+/', trim($adminName), 2);
            $firstName = substr($nameParts[0] ?? $adminName, 0, 80);
            $lastName  = substr($nameParts[1] ?? '', 0, 80);
            $staffEmpCol = in_array('employee_code', $staffCols, true)
                ? 'employee_code'
                : (in_array('employee_id', $staffCols, true) ? 'employee_id' : null);

            $staffFieldMap = [
                'user_id'           => $newUserId,
                'first_name'        => $firstName,
                'last_name'         => $lastName,
                'designation'       => 'Business Administrator',
                'department_name'   => 'Executive Operations',
                'role'              => 'Admin',
                'email'             => substr($adminEmail, 0, 254),
                'phone'             => substr($adminPhone, 0, 30),
                'joining_date'      => date('Y-m-d'),
                'employment_status' => 'FULL_TIME',
            ];
            if ($staffEmpCol !== null) {
                $staffFieldMap[$staffEmpCol] = $empCode;
            }
            if (in_array('hospital_id', $staffCols, true)) {
                $staffFieldMap['hospital_id'] = $hospitalId;
            }

            $sInsertCols = [];
            $sPlaceholders = [];
            $sParams = [];
            foreach ($staffFieldMap as $col => $val) {
                if (in_array($col, $staffCols, true)) {
                    $sInsertCols[] = "`{$col}`";
                    $sPlaceholders[] = ":{$col}";
                    $sParams[":{$col}"] = $val;
                }
            }
            if (!empty($sInsertCols)) {
                $insStaff = $pdo->prepare(
                    'INSERT IGNORE INTO staff_profiles (' . implode(', ', $sInsertCols) . ') VALUES (' . implode(', ', $sPlaceholders) . ')'
                );
                $insStaff->execute($sParams);
            }
        }

        // 5. Seed all default clinical departments for the newly provisioned hospital
        $seededDeptCount = seedDefaultDepartmentsForHospital($pdo, $hospitalId);

        // Fetch freshly inserted hospital row inside transaction
        $sel = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :id LIMIT 1");
        $sel->execute([':id' => $hospitalId]);
        $createdRow = $sel->fetch();
        $formattedHospital = formatHospitalRow($createdRow, 1, max(1, $seededDeptCount));

        // 6. Sync initial per-hospital operational settings inside the same atomic transaction
        $actorName = (string)($session['user_name'] ?? 'Global Super Admin');
        syncHospitalSettingsRow($pdo, $formattedHospital, $actorName, true);

        // 7. Persist Super Admin audit log inside the same atomic transaction
        $auditEntry = writeSuperAdminAudit(
            $pdo,
            $actorName,
            'PROVISION_HOSPITAL',
            $hospitalId,
            $hospitalName,
            "Provisioned hospital instance {$hospitalName} ({$hospitalCode}) with administrator {$adminUsername} ({$adminEmail}). Defaults: {$currencyCode} ({$currencySymbol}), {$city}, {$country}."
        );

        $pdo->commit();

        jsonResponse([
            'success'  => true,
            'message'  => 'Hospital business provisioned and saved to MySQL database.',
            'hospital' => $formattedHospital,
            'adminUser' => [
                'id'         => (string)$newUserId,
                'hospitalId' => $hospitalId,
                'employeeId' => $empCode,
                'username'   => $adminUsername,
                'name'       => $adminName,
                'email'      => $adminEmail,
                'role'       => 'Admin',
                'department' => 'Executive Operations',
                'phone'      => $adminPhone,
                'status'     => 'ACTIVE',
            ],
            'auditLog' => $auditEntry,
        ], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse([
            'success' => false,
            'error'   => 'Database error while provisioning hospital business: ' . $e->getMessage(),
        ], 500);
    }
}

// ============================================================================
// 5. UPDATE HOSPITAL STATUS (ACTIVE / SUSPENDED / DEACTIVATED)
// ============================================================================
if (($method === 'PUT' || $method === 'POST') && $action === 'status') {
    $session = requireSuperAdminMutation($pdo, $callerSession);
    $input = getJsonInput();

    $hospitalId = trim((string)($input['hospitalId'] ?? $input['id'] ?? ''));
    $newStatus  = strtoupper(trim((string)($input['status'] ?? '')));
    $reason     = trim((string)($input['reason'] ?? 'Administrative status change by Global Super Administration'));

    if (!$hospitalId || !in_array($newStatus, ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'], true)) {
        jsonResponse(['success' => false, 'error' => 'Valid hospitalId and status (ACTIVE, SUSPENDED, DEACTIVATED) are required.'], 400);
    }

    $sel = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :id LIMIT 1");
    $sel->execute([':id' => $hospitalId]);
    $hosp = $sel->fetch();
    if (!$hosp) {
        jsonResponse(['success' => false, 'error' => 'Hospital instance not found.'], 404);
    }

    try {
        $pdo->beginTransaction();

        $upd = $pdo->prepare("UPDATE hospital_instances SET status = :st, updated_at = NOW() WHERE id = :id");
        $upd->execute([':st' => $newStatus, ':id' => $hospitalId]);

        $userStatus = $newStatus === 'ACTIVE' ? 'active' : ($newStatus === 'SUSPENDED' ? 'suspended' : 'deactivated');
        $updUsers = $pdo->prepare("UPDATE users SET status = :st WHERE hospital_id = :hid AND role <> 'Super Admin'");
        $updUsers->execute([':st' => $userStatus, ':hid' => $hospitalId]);

        if ($newStatus !== 'ACTIVE') {
            $revSess = $pdo->prepare(
                "UPDATE auth_sessions SET status = 'REVOKED', revoked_at = NOW(), revoked_by = :by
                 WHERE hospital_id = :hid AND status = 'ACTIVE'"
            );
            $revSess->execute([
                ':by'  => $session['user_name'] ?? 'Global Super Admin',
                ':hid' => $hospitalId,
            ]);
        }

        $pdo->commit();

        $auditAction = $newStatus === 'ACTIVE' ? 'ACTIVATE_HOSPITAL' : ($newStatus === 'SUSPENDED' ? 'SUSPEND_HOSPITAL' : 'DEACTIVATE_HOSPITAL');
        $auditEntry = writeSuperAdminAudit(
            $pdo,
            $session['user_name'] ?? 'Global Super Admin',
            $auditAction,
            $hospitalId,
            $hosp['hospital_name'],
            "Hospital instance status updated to {$newStatus}. Reason: {$reason}"
        );

        jsonResponse([
            'success'  => true,
            'message'  => "Hospital status updated to {$newStatus}.",
            'status'   => $newStatus,
            'auditLog' => $auditEntry,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonResponse(['success' => false, 'error' => 'Failed updating hospital status: ' . $e->getMessage()], 500);
    }
}

// ============================================================================
// 6. UPDATE HOSPITAL DETAILS
// ============================================================================
if (($method === 'PUT' || $method === 'POST') && $action === 'update') {
    $session = requireSuperAdminMutation($pdo, $callerSession);
    $input = getJsonInput();
    $hospitalId = trim((string)($input['hospitalId'] ?? $input['id'] ?? ''));

    if (!$hospitalId) {
        jsonResponse(['success' => false, 'error' => 'hospitalId is required.'], 400);
    }

    $sel = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :id LIMIT 1");
    $sel->execute([':id' => $hospitalId]);
    $existing = $sel->fetch();
    if (!$existing) {
        jsonResponse(['success' => false, 'error' => 'Hospital instance not found.'], 404);
    }

    $updates = is_array($input['updates'] ?? null) ? $input['updates'] : $input;
    $accValue = isset($updates['accreditations'])
        ? json_encode(is_array($updates['accreditations']) ? array_values($updates['accreditations']) : [], JSON_UNESCAPED_UNICODE)
        : $existing['accreditations'];

    $stmt = $pdo->prepare(
        "UPDATE hospital_instances SET
            hospital_name = :hname,
            hospital_tagline = :tagline,
            registration_number = :reg,
            tax_number = :tax,
            accreditations = :acc,
            address = :addr,
            city = :city,
            state = :state,
            postal_code = :postal,
            country = :country,
            contact_phone = :cphone,
            emergency_phone = :ephone,
            official_email = :oemail,
            currency_code = :ccode,
            currency_symbol = :csym,
            timezone = :tz,
            invoice_prefix = :inv,
            consultation_grace_period_days = :grace,
            updated_at = NOW()
         WHERE id = :id"
    );
    $stmt->execute([
        ':hname'   => trim((string)($updates['hospitalName'] ?? $existing['hospital_name'])),
        ':tagline' => trim((string)($updates['hospitalTagline'] ?? $existing['hospital_tagline'])),
        ':reg'     => trim((string)($updates['registrationNumber'] ?? $existing['registration_number'])),
        ':tax'     => trim((string)($updates['taxNumber'] ?? $existing['tax_number'])),
        ':acc'     => $accValue,
        ':addr'    => trim((string)($updates['address'] ?? $existing['address'])),
        ':city'    => trim((string)($updates['city'] ?? $existing['city'])),
        ':state'   => trim((string)($updates['state'] ?? $existing['state'])),
        ':postal'  => trim((string)($updates['postalCode'] ?? $existing['postal_code'])),
        ':country' => trim((string)($updates['country'] ?? $existing['country'])),
        ':cphone'  => trim((string)($updates['contactPhone'] ?? $existing['contact_phone'])),
        ':ephone'  => trim((string)($updates['emergencyPhone'] ?? $existing['emergency_phone'])),
        ':oemail'  => trim((string)($updates['officialEmail'] ?? $existing['official_email'])),
        ':ccode'   => trim((string)($updates['currencyCode'] ?? $existing['currency_code'])),
        ':csym'    => trim((string)($updates['currencySymbol'] ?? $existing['currency_symbol'])),
        ':tz'      => trim((string)($updates['timezone'] ?? $existing['timezone'])),
        ':inv'     => trim((string)($updates['invoicePrefix'] ?? $existing['invoice_prefix'])),
        ':grace'   => (int)($updates['consultationGracePeriodDays'] ?? $existing['consultation_grace_period_days']),
        ':id'      => $hospitalId,
    ]);

    $sel2 = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :id LIMIT 1");
    $sel2->execute([':id' => $hospitalId]);
    $refreshed = formatHospitalRow($sel2->fetch(), getStaffCountsByHospital($pdo)[$hospitalId] ?? 1);

    syncHospitalSettingsRow($pdo, $refreshed, $session['user_name'] ?? 'Global Super Admin');
    $auditEntry = writeSuperAdminAudit(
        $pdo,
        $session['user_name'] ?? 'Global Super Admin',
        'UPDATE_HOSPITAL_DETAILS',
        $hospitalId,
        $refreshed['hospitalName'],
        "Updated legal entity, location, and operational parameters for {$refreshed['hospitalName']}."
    );

    jsonResponse([
        'success'  => true,
        'hospital' => $refreshed,
        'auditLog' => $auditEntry,
    ]);
}

// ============================================================================
// 7. RESET HOSPITAL ADMIN PASSWORD
// ============================================================================
if (($method === 'PUT' || $method === 'POST') && $action === 'reset_password') {
    $session = requireSuperAdminMutation($pdo, $callerSession);
    $input = getJsonInput();

    $hospitalId  = trim((string)($input['hospitalId'] ?? ''));
    $newPassword = (string)($input['newPassword'] ?? '');

    if (!$hospitalId || strlen($newPassword) < 6) {
        jsonResponse(['success' => false, 'error' => 'Valid hospitalId and new password (min 6 chars) are required.'], 400);
    }

    $sel = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :id LIMIT 1");
    $sel->execute([':id' => $hospitalId]);
    $hosp = $sel->fetch();
    if (!$hosp) {
        jsonResponse(['success' => false, 'error' => 'Hospital instance not found.'], 404);
    }

    $hash = password_hash($newPassword, PASSWORD_DEFAULT);
    $upd = $pdo->prepare(
        "UPDATE users SET password_hash = :phash
         WHERE (hospital_id = :hid AND role = 'Admin')
            OR LOWER(username) = LOWER(:auser)
            OR LOWER(email) = LOWER(:aemail)"
    );
    $upd->execute([
        ':phash'  => $hash,
        ':hid'    => $hospitalId,
        ':auser'  => $hosp['admin_username'],
        ':aemail' => $hosp['admin_email'],
    ]);

    // Revoke active sessions for that hospital admin so they re-authenticate with the new password
    try {
        $rev = $pdo->prepare(
            "UPDATE auth_sessions SET status = 'REVOKED', revoked_at = NOW(), revoked_by = :by
             WHERE hospital_id = :hid AND role IN ('Admin', 'Business Admin') AND status = 'ACTIVE'"
        );
        $rev->execute([':by' => $session['user_name'] ?? 'Global Super Admin', ':hid' => $hospitalId]);
    } catch (Throwable $e) {}

    $auditEntry = writeSuperAdminAudit(
        $pdo,
        $session['user_name'] ?? 'Global Super Admin',
        'RESET_ADMIN_PASSWORD',
        $hospitalId,
        $hosp['hospital_name'],
        "Administrator password reset for {$hosp['admin_username']} ({$hosp['admin_email']})."
    );

    jsonResponse([
        'success'  => true,
        'message'  => 'Administrator password updated in MySQL.',
        'auditLog' => $auditEntry,
    ]);
}

// ============================================================================
// 8. DELETE HOSPITAL INSTANCE (Permanently removes hospital & scoped users)
// ============================================================================
if ($method === 'DELETE' || ($method === 'POST' && $action === 'delete')) {
    $session = requireSuperAdminMutation($pdo, $callerSession);
    $input = $method === 'POST' ? getJsonInput() : [];
    $hospitalId = trim((string)($_GET['id'] ?? $input['hospitalId'] ?? $input['id'] ?? ''));

    if (!$hospitalId) {
        jsonResponse(['success' => false, 'error' => 'Hospital ID is required.'], 400);
    }

    $sel = $pdo->prepare("SELECT * FROM hospital_instances WHERE id = :id LIMIT 1");
    $sel->execute([':id' => $hospitalId]);
    $hosp = $sel->fetch();
    if (!$hosp) {
        jsonResponse(['success' => false, 'error' => 'Hospital instance not found.'], 404);
    }

    try {
        $pdo->beginTransaction();

        // Remove scoped non-Super Admin users belonging to this hospital (cascades sessions & roles)
        $delUsers = $pdo->prepare(
            "DELETE FROM users
             WHERE role <> 'Super Admin'
               AND (hospital_id = :hid OR LOWER(username) = LOWER(:auser) OR LOWER(email) = LOWER(:aemail))"
        );
        $delUsers->execute([
            ':hid'    => $hospitalId,
            ':auser'  => $hosp['admin_username'],
            ':aemail' => $hosp['admin_email'],
        ]);

        // Remove per-hospital settings
        $delSettings = $pdo->prepare("DELETE FROM hospital_settings WHERE setting_key = :k");
        $delSettings->execute([':k' => 'general_' . $hospitalId]);

        // Remove hospital instance
        $delHosp = $pdo->prepare("DELETE FROM hospital_instances WHERE id = :id");
        $delHosp->execute([':id' => $hospitalId]);

        $pdo->commit();

        $auditEntry = writeSuperAdminAudit(
            $pdo,
            $session['user_name'] ?? 'Global Super Admin',
            'DELETE_HOSPITAL',
            $hospitalId,
            $hosp['hospital_name'],
            "Deleted hospital instance {$hosp['hospital_name']} ({$hospitalId}) and purged administrator account {$hosp['admin_username']}."
        );

        jsonResponse([
            'success'  => true,
            'message'  => 'Hospital instance permanently deleted from MySQL.',
            'auditLog' => $auditEntry,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonResponse(['success' => false, 'error' => 'Failed deleting hospital instance: ' . $e->getMessage()], 500);
    }
}

jsonResponse(['success' => false, 'error' => 'Unsupported hospital action.'], 400);
