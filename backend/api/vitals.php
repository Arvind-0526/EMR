<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}

$pdo = getDbConnection();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

$input = getJsonInput();
$patientId = $input['patientId'] ?? '';
$vitals = $input['vitals'] ?? [];

if (!$patientId || empty($vitals)) {
    jsonResponse(['success' => false, 'error' => 'Patient ID and vitals payload are required'], 400);
}

// 1. Insert vitals
$stmt = $pdo->prepare('
    INSERT INTO vitals (
        patient_id, height, weight, bmi, bp_systolic, bp_diastolic, pulse, temperature,
        respiratory_rate, spo2, pain_score, allergies, current_medications, medical_history,
        nurse_notes, recorded_by, recorded_at
    ) VALUES (
        :pid, :h, :w, :bmi, :bps, :bpd, :pulse, :temp, :rr, :spo2, :pain,
        :all, :meds, :hist, :notes, :by, NOW()
    )
');

$stmt->execute([
    ':pid' => $patientId,
    ':h' => $vitals['height'] ?? null,
    ':w' => $vitals['weight'] ?? null,
    ':bmi' => $vitals['bmi'] ?? null,
    ':bps' => $vitals['bpSystolic'] ?? null,
    ':bpd' => $vitals['bpDiastolic'] ?? null,
    ':pulse' => $vitals['pulse'] ?? null,
    ':temp' => $vitals['temperature'] ?? null,
    ':rr' => $vitals['respiratoryRate'] ?? null,
    ':spo2' => $vitals['spO2'] ?? null,
    ':pain' => $vitals['painScore'] ?? null,
    ':all' => json_encode($vitals['allergies'] ?? []),
    ':meds' => json_encode($vitals['currentMedications'] ?? []),
    ':hist' => json_encode($vitals['medicalHistory'] ?? []),
    ':notes' => $vitals['nurseNotes'] ?? '',
    ':by' => $vitals['recordedBy'] ?? 'Nurse Priya Sharma'
]);

// 2. Update patient status to WAITING_FOR_DOCTOR
$stmtU = $pdo->prepare('UPDATE patients SET status = "WAITING_FOR_DOCTOR" WHERE id = :id');
$stmtU->execute([':id' => $patientId]);

// 3. Append to timeline
$tlId = 'TL-' . time() . '-' . rand(100, 999);
$stmtT = $pdo->prepare('
    INSERT INTO timeline_events (id, patient_id, time, title, description, actor, role, stage)
    VALUES (:id, :pid, :time, :title, :desc, :act, :role, :stage)
');
$bpStr = ($vitals['bpSystolic'] ?? '-') . '/' . ($vitals['bpDiastolic'] ?? '-') . ' mmHg';
$stmtT->execute([
    ':id' => $tlId,
    ':pid' => $patientId,
    ':time' => date('h:i A'),
    ':title' => 'Triage Vitals Captured by Nurse',
    ':desc' => "BP: {$bpStr}, Pulse: " . ($vitals['pulse'] ?? '-') . " bpm, SpO2: " . ($vitals['spO2'] ?? '-') . "%, Temp: " . ($vitals['temperature'] ?? '-') . "°F. Patient handed over to doctor queue.",
    ':act' => $vitals['recordedBy'] ?? 'Nurse',
    ':role' => 'Nurse',
    ':stage' => 'Triage'
]);

// 4. Audit Log
$audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, details) VALUES (:u, "Nurse", "Recorded Vitals", :pid, :det)');
$audit->execute([
    ':u' => $vitals['recordedBy'] ?? 'Nurse',
    ':pid' => $patientId,
    ':det' => "Recorded complete vital signs and triage parameters."
]);

jsonResponse(['success' => true, 'message' => 'Vitals recorded successfully']);
