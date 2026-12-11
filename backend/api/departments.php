<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}
require_once __DIR__ . '/department_defaults.php';

$pdo = getDbConnection();
ensureDepartmentsSchema($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    try {
        $hospitalId = trim($_GET['hospitalId'] ?? '') ?: 'HOSP-001';
        $hasHosp = tableHasColumn($pdo, 'departments', 'hospital_id');

        // Ensure all standard hospital departments exist for this business non-destructively
        seedDefaultDepartmentsForHospital($pdo, $hospitalId);

        if ($hasHosp) {
            $stmt = $pdo->prepare("SELECT * FROM departments WHERE hospital_id = :hid ORDER BY name ASC");
            $stmt->execute([':hid' => $hospitalId]);
        } else {
            $stmt = $pdo->query("SELECT * FROM departments ORDER BY name ASC");
        }
        $departments = $stmt->fetchAll();
        jsonResponse(['success' => true, 'departments' => $departments]);
    } catch (Exception $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

if ($method === 'POST') {
    $input = getJsonInput();
    $action = $_GET['action'] ?? 'create';
    $hospitalId = trim($input['hospitalId'] ?? '') ?: 'HOSP-001';
    $hasHosp = tableHasColumn($pdo, 'departments', 'hospital_id');

    if ($action === 'seed_defaults') {
        $added = seedDefaultDepartmentsForHospital($pdo, $hospitalId);
        if ($hasHosp) {
            $stmt = $pdo->prepare("SELECT * FROM departments WHERE hospital_id = :hid ORDER BY name ASC");
            $stmt->execute([':hid' => $hospitalId]);
        } else {
            $stmt = $pdo->query("SELECT * FROM departments ORDER BY name ASC");
        }
        jsonResponse([
            'success' => true,
            'added' => $added,
            'departments' => $stmt->fetchAll(),
        ]);
    }

    if ($action === 'create') {
        $code = trim($input['code'] ?? '');
        $name = trim($input['name'] ?? '');
        $desc = trim($input['description'] ?? '');
        $head = trim($input['headDoctorName'] ?? '');
        $isActive = isset($input['isActive']) ? ((int)(bool)$input['isActive']) : 1;

        if (!$code || !$name) {
            jsonResponse(['success' => false, 'error' => 'Department code and name are required'], 400);
        }

        try {
            if ($hasHosp) {
                $stmt = $pdo->prepare("INSERT INTO departments (hospital_id, code, name, description, head_doctor_name, is_active)
                                       VALUES (:hid, :code, :name, :desc, :head, :act)");
                $stmt->execute([
                    ':hid' => $hospitalId,
                    ':code' => $code,
                    ':name' => $name,
                    ':desc' => $desc,
                    ':head' => $head !== '' ? $head : null,
                    ':act' => $isActive,
                ]);
            } else {
                $stmt = $pdo->prepare("INSERT INTO departments (code, name, description, head_doctor_name, is_active)
                                       VALUES (:code, :name, :desc, :head, :act)");
                $stmt->execute([
                    ':code' => $code,
                    ':name' => $name,
                    ':desc' => $desc,
                    ':head' => $head !== '' ? $head : null,
                    ':act' => $isActive,
                ]);
            }
            $id = $pdo->lastInsertId();

            try {
                $audit = $pdo->prepare("INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details, outcome)
                                        VALUES ('Admin', 'Admin', 'Department Created', 'Department', :id, :det, 'SUCCESS')");
                $audit->execute([':id' => (string)$id, ':det' => "Created department $name ($code)"]);
            } catch (Throwable $auditErr) {}

            jsonResponse(['success' => true, 'id' => (string)$id, 'message' => 'Department created successfully']);
        } catch (Exception $e) {
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    if ($action === 'update') {
        $rawId = trim((string)($input['id'] ?? ''));
        $lookupCode = trim((string)($input['previousCode'] ?? $input['code'] ?? ''));

        $sets = [];
        $params = [];

        if (array_key_exists('code', $input) && trim((string)$input['code']) !== '') {
            $sets[] = 'code = :code';
            $params[':code'] = trim((string)$input['code']);
        }
        if (array_key_exists('name', $input) && trim((string)$input['name']) !== '') {
            $sets[] = 'name = :name';
            $params[':name'] = trim((string)$input['name']);
        }
        if (array_key_exists('description', $input)) {
            $sets[] = 'description = :desc';
            $params[':desc'] = trim((string)($input['description'] ?? ''));
        }
        if (array_key_exists('headDoctorName', $input)) {
            $headVal = trim((string)($input['headDoctorName'] ?? ''));
            $sets[] = 'head_doctor_name = :head';
            $params[':head'] = $headVal !== '' ? $headVal : null;
        }
        if (array_key_exists('isActive', $input)) {
            $sets[] = 'is_active = :act';
            $params[':act'] = $input['isActive'] ? 1 : 0;
        }

        if (empty($sets)) {
            jsonResponse(['success' => false, 'error' => 'No department update fields provided'], 400);
        }

        try {
            if ($rawId !== '' && ctype_digit($rawId)) {
                $sql = 'UPDATE departments SET ' . implode(', ', $sets) . ' WHERE id = :id';
                $params[':id'] = (int)$rawId;
                if ($hasHosp) {
                    $sql .= ' AND hospital_id = :hid';
                    $params[':hid'] = $hospitalId;
                }
            } elseif ($lookupCode !== '') {
                $sql = 'UPDATE departments SET ' . implode(', ', $sets) . ' WHERE code = :lookupCode';
                $params[':lookupCode'] = $lookupCode;
                if ($hasHosp) {
                    $sql .= ' AND hospital_id = :hid';
                    $params[':hid'] = $hospitalId;
                }
            } else {
                jsonResponse(['success' => false, 'error' => 'Department ID or code is required'], 400);
            }

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);

            jsonResponse(['success' => true, 'message' => 'Department updated successfully']);
        } catch (Exception $e) {
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }
}
