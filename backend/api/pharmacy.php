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
    // Return submitted prescriptions with patient details (exclude saved drafts)
    $stmt = $pdo->query("
        SELECT rx.*, p.name as patient_name, p.token, p.age, p.gender, p.doctor as doctor_name
        FROM prescriptions rx
        JOIN patients p ON rx.patient_id = p.id
        WHERE rx.status != 'Draft'
        ORDER BY rx.created_at DESC
    ");
    $prescriptions = $stmt->fetchAll();
    jsonResponse(['success' => true, 'prescriptions' => $prescriptions]);
}

if ($method === 'PUT') {
    $input = getJsonInput();
    $patientId = $input['patientId'] ?? '';
    $status = $input['status'] ?? 'Dispensed'; // Dispensed / Ready
    $dispensedBy = $input['dispensedBy'] ?? 'Rajesh Patel (PharmD)';

    if (!$patientId) {
        jsonResponse(['success' => false, 'error' => 'Patient ID is required'], 400);
    }

    // Update prescription status
    $stmt = $pdo->prepare('UPDATE prescriptions SET status = :s WHERE patient_id = :pid');
    $stmt->execute([':s' => $status, ':pid' => $patientId]);

    // If fully dispensed, mark patient as COMPLETED
    if ($status === 'Dispensed') {
        $stmtP = $pdo->prepare('UPDATE patients SET status = "COMPLETED" WHERE id = :pid');
        $stmtP->execute([':pid' => $patientId]);

        // Add timeline event
        $tlId = 'TL-' . time() . '-' . rand(100, 999);
        $stmtT = $pdo->prepare('INSERT INTO timeline_events (id, patient_id, time, title, description, actor, role, stage) VALUES (:id, :pid, :time, :title, :desc, :act, :role, :stage)');
        $stmtT->execute([
            ':id' => $tlId,
            ':pid' => $patientId,
            ':time' => date('h:i A'),
            ':title' => 'Medications Dispensed by Pharmacy',
            ':desc' => 'Prescription fulfilled and counseling instructions provided to patient.',
            ':act' => $dispensedBy,
            ':role' => 'Pharmacy',
            ':stage' => 'Pharmacy'
        ]);

        // Audit Log
        $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, details) VALUES (:u, "Pharmacy", "Dispensed Medications", :pid, "Prescription fulfilled")');
        $audit->execute([':u' => $dispensedBy, ':pid' => $patientId]);
    }

    jsonResponse(['success' => true, 'message' => "Prescription status updated to {$status}"]);
}
