<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}

require_once __DIR__ . '/session_helper.php';

$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->query('
        SELECT lo.*, p.name as patient_name, p.token, p.age, p.gender, p.doctor as doctor_name, p.visit_status, p.active_visit_id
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
    $orderId = trim((string)($input['orderId'] ?? ''));
    $status = trim((string)($input['status'] ?? 'Completed'));
    $results = $input['results'] ?? [];
    $techNotes = trim((string)($input['technicianNotes'] ?? ''));
    $techName = trim((string)($input['technicianName'] ?? '')) ?: 'Anita Desai (CLT)';

    if ($orderId === '') {
        jsonResponse(['success' => false, 'error' => 'Order ID is required'], 400);
    }

    $pdo->beginTransaction();
    try {
        $stmtP = $pdo->prepare('SELECT patient_id, consultation_id, test_name FROM lab_orders WHERE id = :id LIMIT 1 FOR UPDATE');
        $stmtP->execute([':id' => $orderId]);
        $lo = $stmtP->fetch();

        if (!$lo) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Lab order not found'], 404);
        }

        if ($status === 'Completed') {
            $stmt = $pdo->prepare('
                UPDATE lab_orders
                SET status = :s, results_json = :res, technician_notes = :notes, completed_at = NOW()
                WHERE id = :id
            ');
        } elseif ($status === 'Sample Collected') {
            $stmt = $pdo->prepare('
                UPDATE lab_orders
                SET status = :s, results_json = :res, technician_notes = :notes, sample_collected_at = COALESCE(sample_collected_at, NOW())
                WHERE id = :id
            ');
        } else {
            $stmt = $pdo->prepare('
                UPDATE lab_orders
                SET status = :s, results_json = :res, technician_notes = :notes
                WHERE id = :id
            ');
        }
        $stmt->execute([
            ':s' => $status,
            ':res' => json_encode($results),
            ':notes' => $techNotes,
            ':id' => $orderId,
        ]);

        $patientId = (string)$lo['patient_id'];
        $consultId = $lo['consultation_id'] ? (int)$lo['consultation_id'] : null;

        if ($consultId !== null) {
            $stmtPending = $pdo->prepare('SELECT COUNT(*) FROM lab_orders WHERE consultation_id = :cid AND status != "Completed"');
            $stmtPending->execute([':cid' => $consultId]);
        } else {
            $stmtPending = $pdo->prepare('SELECT COUNT(*) FROM lab_orders WHERE patient_id = :pid AND status != "Completed"');
            $stmtPending->execute([':pid' => $patientId]);
        }
        $pendingCount = (int)$stmtPending->fetchColumn();

        $nextVisitStatus = ($status === 'Completed' && $pendingCount === 0)
            ? 'LAB_REPORT_READY'
            : 'IN_LAB';

        $patCols = getTableColumns($pdo, 'patients', true);
        if (in_array('visit_status', $patCols, true)) {
            $stmtU = $pdo->prepare('UPDATE patients SET status = :s, visit_status = :vs WHERE id = :id');
            $stmtU->execute([':s' => $nextVisitStatus, ':vs' => $nextVisitStatus, ':id' => $patientId]);
        } else {
            $stmtU = $pdo->prepare('UPDATE patients SET status = :s WHERE id = :id');
            $stmtU->execute([':s' => $nextVisitStatus, ':id' => $patientId]);
        }

        if ($status === 'Completed') {
            $tlId = 'TL-' . time() . '-' . rand(100, 999);
            $stmtT = $pdo->prepare('INSERT INTO timeline_events (id, patient_id, time, title, description, actor, role, stage) VALUES (:id, :pid, :time, :title, :desc, :act, :role, :stage)');
            $stmtT->execute([
                ':id' => $tlId,
                ':pid' => $patientId,
                ':time' => date('h:i A'),
                ':title' => 'Lab Investigation Completed',
                ':desc' => "{$lo['test_name']} verified and published by laboratory. Results attached to visit chart.",
                ':act' => $techName,
                ':role' => 'Laboratory',
                ':stage' => 'Laboratory',
            ]);

            try {
                $auditCols = getTableColumns($pdo, 'audit_logs', true);
                if (in_array('actor_name', $auditCols, true)) {
                    $audit = $pdo->prepare('INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details) VALUES (:u, "Laboratory", "Published Lab Report", "Patient", :pid, :det)');
                } else {
                    $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, details) VALUES (:u, "Laboratory", "Published Lab Report", :pid, :det)');
                }
                $audit->execute([':u' => $techName, ':pid' => $patientId, ':det' => "Completed test {$lo['test_name']} (visit status: {$nextVisitStatus})"]);
            } catch (Throwable $auditErr) {
                // Non-fatal
            }
        }

        $pdo->commit();
        jsonResponse([
            'success' => true,
            'message' => "Lab order updated to {$status}",
            'visitStatus' => $nextVisitStatus,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['success' => false, 'error' => 'Failed to update lab order: ' . $e->getMessage()], 500);
    }
}
