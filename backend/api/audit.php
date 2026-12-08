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
    $stmt = $pdo->query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200');
    $logs = array_map(function($l) {
        return [
            'id' => (string)$l['id'],
            'time' => $l['created_at'],
            'user' => $l['user_name'],
            'role' => $l['role'],
            'action' => $l['action'],
            'patientId' => $l['patient_id'],
            'patientName' => $l['patient_name'],
            'details' => $l['details']
        ];
    }, $stmt->fetchAll());
    jsonResponse(['success' => true, 'auditLogs' => $logs]);
}

if ($method === 'POST') {
    $input = getJsonInput();
    $stmt = $pdo->prepare('
        INSERT INTO audit_logs (user_name, role, action, patient_id, patient_name, details, created_at)
        VALUES (:u, :r, :a, :pid, :pname, :d, NOW())
    ');
    $stmt->execute([
        ':u' => $input['user'] ?? 'System',
        ':r' => $input['role'] ?? 'Staff',
        ':a' => $input['action'] ?? 'Action',
        ':pid' => $input['patientId'] ?? null,
        ':pname' => $input['patientName'] ?? null,
        ':d' => $input['details'] ?? ''
    ]);
    jsonResponse(['success' => true, 'message' => 'Audit log recorded']);
}
