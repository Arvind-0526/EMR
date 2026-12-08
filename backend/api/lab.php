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
    $stmt = $pdo->query('
        SELECT lo.*, p.name as patient_name, p.token, p.age, p.gender, p.doctor as doctor_name
        FROM lab_orders lo
        JOIN patients p ON lo.patient_id = p.id
        ORDER BY lo.ordered_at DESC
    ');
    $orders = array_map(function($o) {
        $o['results'] = json_decode($o['results_json'] ?? '[]', true) ?: [];
        return $o;
    }, $stmt->fetchAll());
    jsonResponse(['success' => true, 'labOrders' => $orders]);
}

if ($method === 'PUT') {
    $input = getJsonInput();
    $orderId = $input['orderId'] ?? '';
    $status = $input['status'] ?? 'Completed';
    $results = $input['results'] ?? [];
    $techNotes = $input['technicianNotes'] ?? '';
    $techName = $input['technicianName'] ?? 'Anita Desai (CLT)';

    if (!$orderId) {
        jsonResponse(['success' => false, 'error' => 'Order ID is required'], 400);
    }

    $stmt = $pdo->prepare('
        UPDATE lab_orders
        SET status = :s, results_json = :res, technician_notes = :notes, completed_at = NOW()
        WHERE id = :id
    ');
    $stmt->execute([
        ':s' => $status,
        ':res' => json_encode($results),
        ':notes' => $techNotes,
        ':id' => $orderId
    ]);

    // Find patient ID
    $stmtP = $pdo->prepare('SELECT patient_id, test_name FROM lab_orders WHERE id = :id');
    $stmtP->execute([':id' => $orderId]);
    $lo = $stmtP->fetch();

    if ($lo) {
        $patientId = $lo['patient_id'];
        if ($status === 'Completed') {
            $stmtU = $pdo->prepare('UPDATE patients SET status = "LAB_COMPLETED" WHERE id = :id');
            $stmtU->execute([':id' => $patientId]);

            // Add timeline event
            $tlId = 'TL-' . time() . '-' . rand(100, 999);
            $stmtT = $pdo->prepare('INSERT INTO timeline_events (id, patient_id, time, title, description, actor, role, stage) VALUES (:id, :pid, :time, :title, :desc, :act, :role, :stage)');
            $stmtT->execute([
                ':id' => $tlId,
                ':pid' => $patientId,
                ':time' => date('h:i A'),
                ':title' => 'Lab Investigation Completed',
                ':desc' => "{$lo['test_name']} verified and published by laboratory. Results attached to patient medical summary.",
                ':act' => $techName,
                ':role' => 'Laboratory',
                ':stage' => 'Laboratory'
            ]);

            // Audit
            $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, details) VALUES (:u, "Laboratory", "Published Lab Report", :pid, :det)');
            $audit->execute([':u' => $techName, ':pid' => $patientId, ':det' => "Completed test {$lo['test_name']}"]);
        }
    }

    jsonResponse(['success' => true, 'message' => "Lab order updated to {$status}"]);
}
