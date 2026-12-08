<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}

$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    try {
        $stmt = $pdo->query("SELECT * FROM departments ORDER BY name ASC");
        $departments = $stmt->fetchAll();
        jsonResponse(['success' => true, 'departments' => $departments]);
    } catch (Exception $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

if ($method === 'POST') {
    $input = getJsonInput();
    $action = $_GET['action'] ?? 'create';

    if ($action === 'create') {
        $code = trim($input['code'] ?? '');
        $name = trim($input['name'] ?? '');
        $desc = trim($input['description'] ?? '');
        $head = trim($input['headDoctorName'] ?? '');

        if (!$code || !$name) {
            jsonResponse(['success' => false, 'error' => 'Department code and name are required'], 400);
        }

        try {
            $stmt = $pdo->prepare("INSERT INTO departments (code, name, description, head_doctor_name, is_active)
                                   VALUES (:code, :name, :desc, :head, 1)");
            $stmt->execute([
                ':code' => $code,
                ':name' => $name,
                ':desc' => $desc,
                ':head' => $head
            ]);
            $id = $pdo->lastInsertId();

            $audit = $pdo->prepare("INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details, outcome)
                                    VALUES ('Admin', 'Admin', 'Department Created', 'Department', :id, :det, 'SUCCESS')");
            $audit->execute([':id' => (string)$id, ':det' => "Created department $name ($code)"]);

            jsonResponse(['success' => true, 'id' => $id, 'message' => 'Department created successfully']);
        } catch (Exception $e) {
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    if ($action === 'update') {
        $id = (int)($input['id'] ?? 0);
        $name = trim($input['name'] ?? '');
        $desc = trim($input['description'] ?? '');
        $head = trim($input['headDoctorName'] ?? '');
        $isActive = isset($input['isActive']) ? (int)$input['isActive'] : 1;

        if (!$id) {
            jsonResponse(['success' => false, 'error' => 'Department ID is required'], 400);
        }

        try {
            $stmt = $pdo->prepare("UPDATE departments SET name = :name, description = :desc, head_doctor_name = :head, is_active = :act WHERE id = :id");
            $stmt->execute([
                ':name' => $name,
                ':desc' => $desc,
                ':head' => $head,
                ':act' => $isActive,
                ':id' => $id
            ]);

            jsonResponse(['success' => true, 'message' => 'Department updated successfully']);
        } catch (Exception $e) {
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }
}
