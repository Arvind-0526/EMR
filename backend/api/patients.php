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

function ensurePatientColumns(PDO $pdo): void
{
    static $checked = false;
    if ($checked)
        return;
    $checked = true;
    try {
        $cols = getTableColumns($pdo, 'patients', true);
        if (!empty($cols) && !in_array('patient_number', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN patient_number VARCHAR(50) NULL AFTER id");
        }
        if (!empty($cols) && !in_array('hospital_id', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN hospital_id VARCHAR(50) NULL AFTER registered_by");
        }
        if (!empty($cols) && !in_array('address', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN address TEXT NULL AFTER blood_group");
        }
        if (!empty($cols) && !in_array('emergency_contact', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN emergency_contact VARCHAR(100) NULL AFTER address");
        }
        if (!empty($cols) && !in_array('appointment_date', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN appointment_date DATE NULL AFTER appointment_type");
        }
        if (!empty($cols) && !in_array('appointment_time', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN appointment_time VARCHAR(20) NULL AFTER appointment_date");
        }
        if (!empty($cols) && !in_array('appointment_id', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN appointment_id VARCHAR(64) NULL AFTER appointment_type");
        }
        if (!empty($cols) && !in_array('appointment_status', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN appointment_status VARCHAR(30) NULL AFTER appointment_time");
        }
        if (!empty($cols) && !in_array('appointment_timezone', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN appointment_timezone VARCHAR(100) NULL AFTER appointment_status");
        }
        if (!empty($cols) && !in_array('visit_status', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN visit_status VARCHAR(50) NULL AFTER status");
        }
        if (!empty($cols) && !in_array('pharmacy_status', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN pharmacy_status VARCHAR(40) NOT NULL DEFAULT 'NONE' AFTER visit_status");
        }
        if (!empty($cols) && !in_array('active_visit_id', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN active_visit_id VARCHAR(64) NULL AFTER pharmacy_status");
        }
        if (!empty($cols) && !in_array('assigned_doctor_id', $cols, true)) {
            $pdo->exec("ALTER TABLE patients ADD COLUMN assigned_doctor_id VARCHAR(64) NULL AFTER active_visit_id");
        }
        $rxCols = getTableColumns($pdo, 'prescriptions', true);
        if (!empty($rxCols) && !in_array('is_locked', $rxCols, true)) {
            $pdo->exec("ALTER TABLE prescriptions ADD COLUMN is_locked TINYINT(1) NOT NULL DEFAULT 0 AFTER status");
        }
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `pharmacy_orders` (
                `id` VARCHAR(64) PRIMARY KEY,
                `hospital_id` VARCHAR(50) NULL,
                `patient_id` VARCHAR(50) NOT NULL,
                `visit_id` VARCHAR(64) NOT NULL,
                `consultation_id` INT NULL,
                `doctor_id` VARCHAR(64) NULL,
                `doctor_name` VARCHAR(150) NOT NULL DEFAULT '',
                `items_json` JSON NOT NULL,
                `pharmacy_note_json` JSON NULL,
                `pharmacy_status` ENUM('PHARMACY_PENDING', 'PHARMACY_READY', 'DISPENSED') NOT NULL DEFAULT 'PHARMACY_PENDING',
                `is_locked` TINYINT(1) NOT NULL DEFAULT 1,
                `sent_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                `dispensed_at` DATETIME NULL,
                `dispensed_by` VARCHAR(150) NULL,
                `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY `uniq_pharm_order_visit` (`patient_id`, `visit_id`),
                INDEX `idx_pharm_order_status` (`pharmacy_status`),
                INDEX `idx_pharm_order_patient` (`patient_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        getTableColumns($pdo, 'patients', true);
    } catch (Throwable $e) {
        // Non-fatal if DB user lacks DDL privileges
    }
}
ensurePatientColumns($pdo);

// Helper to format patient with full nested clinical object graph
function getFormattedPatient($pdo, $patientId)
{
    $stmt = $pdo->prepare('SELECT * FROM patients WHERE id = :id');
    $stmt->execute([':id' => $patientId]);
    $p = $stmt->fetch();
    if (!$p)
        return null;

    // 1. Vitals
    $stmtV = $pdo->prepare('SELECT * FROM vitals WHERE patient_id = :id ORDER BY id DESC LIMIT 1');
    $stmtV->execute([':id' => $patientId]);
    $v = $stmtV->fetch();
    $vitals = null;
    if ($v) {
        $vitals = [
            'height' => (float) $v['height'],
            'weight' => (float) $v['weight'],
            'bmi' => (float) $v['bmi'],
            'bpSystolic' => (int) $v['bp_systolic'],
            'bpDiastolic' => (int) $v['bp_diastolic'],
            'pulse' => (int) $v['pulse'],
            'temperature' => (float) $v['temperature'],
            'respiratoryRate' => (int) $v['respiratory_rate'],
            'spO2' => (int) $v['spo2'],
            'painScore' => (int) $v['pain_score'],
            'allergies' => json_decode($v['allergies'] ?? '[]', true) ?: [],
            'currentMedications' => json_decode($v['current_medications'] ?? '[]', true) ?: [],
            'medicalHistory' => json_decode($v['medical_history'] ?? '[]', true) ?: [],
            'nurseNotes' => $v['nurse_notes'] ?? '',
            'recordedAt' => $v['recorded_at'],
            'recordedBy' => $v['recorded_by']
        ];
    }

    // 2. Consultation
    $stmtC = $pdo->prepare('SELECT * FROM consultations WHERE patient_id = :id ORDER BY id DESC LIMIT 1');
    $stmtC->execute([':id' => $patientId]);
    $c = $stmtC->fetch();
    $consultation = null;
    if ($c) {
        $cId = $c['id'];
        // Diagnoses
        $stmtD = $pdo->prepare('SELECT * FROM diagnoses WHERE consultation_id = :cid');
        $stmtD->execute([':cid' => $cId]);
        $diagnoses = array_map(function ($d) {
            return [
                'code' => $d['code'],
                'name' => $d['name'],
                'type' => $d['type'],
                'notes' => $d['notes'] ?? ''
            ];
        }, $stmtD->fetchAll());

        // Prescriptions
        $stmtRx = $pdo->prepare('SELECT * FROM prescriptions WHERE consultation_id = :cid ORDER BY sort_order ASC, created_at ASC');
        $stmtRx->execute([':cid' => $cId]);
        $rxRawRows = $stmtRx->fetchAll();
        $nonDraftRx = array_values(array_filter($rxRawRows, function ($rx) {
            return ($rx['status'] ?? '') !== 'Draft';
        }));
        $allRxDispensed = !empty($nonDraftRx) && count(array_filter($nonDraftRx, function ($rx) {
            return ($rx['status'] ?? '') === 'Dispensed' || !empty($rx['stock_deducted']);
        })) === count($nonDraftRx);
        $prescriptions = array_map(function ($rx) {
            return [
                'id' => $rx['id'],
                'medicine' => $rx['medicine'],
                'medicineCode' => $rx['medicine_code'] ?? null,
                'genericName' => $rx['generic_name'] ?? null,
                'batchNumber' => $rx['batch_number'] ?? null,
                'expiryDate' => $rx['expiry_date'] ?? null,
                'unitType' => $rx['unit_type'] ?? null,
                'strength' => $rx['strength'],
                'form' => $rx['form'],
                'dosage' => $rx['dosage'],
                'frequency' => $rx['frequency'],
                'duration' => $rx['duration'],
                'quantity' => $rx['quantity'] ?? '',
                'prescribedQtyNum' => isset($rx['prescribed_qty_num']) ? (float) $rx['prescribed_qty_num'] : null,
                'buyingCost' => isset($rx['buying_cost']) ? (float) $rx['buying_cost'] : null,
                'retailUnitPrice' => isset($rx['retail_unit_price']) ? (float) $rx['retail_unit_price'] : null,
                'quantityManualOverride' => !empty($rx['quantity_manual_override']),
                'timing' => $rx['timing'],
                'route' => $rx['route'],
                'instructions' => $rx['instructions'] ?? '',
                'doctorId' => $rx['doctor_id'] ?? null
            ];
        }, $rxRawRows);

        // Lab Orders
        $stmtL = $pdo->prepare('SELECT * FROM lab_orders WHERE consultation_id = :cid');
        $stmtL->execute([':cid' => $cId]);
        $labOrders = array_map(function ($lo) {
            return [
                'id' => $lo['id'],
                'testName' => $lo['test_name'],
                'category' => $lo['category'],
                'urgency' => $lo['urgency'],
                'orderedBy' => $lo['ordered_by'],
                'orderedAt' => $lo['ordered_at'],
                'status' => $lo['status'],
                'sampleCollectedAt' => $lo['sample_collected_at'] ?? null,
                'completedAt' => $lo['completed_at'] ?? null,
                'results' => json_decode($lo['results_json'] ?? '[]', true) ?: [],
                'technicianNotes' => $lo['technician_notes'] ?? ''
            ];
        }, $stmtL->fetchAll());

        // Follow Up
        $followUp = null;
        try {
            $stmtFU = $pdo->prepare('SELECT * FROM follow_ups WHERE patient_id = :id ORDER BY id DESC LIMIT 1');
            $stmtFU->execute([':id' => $patientId]);
            $fu = $stmtFU->fetch();
            if ($fu) {
                $followUp = [
                    'date' => $fu['scheduled_date'],
                    'time' => $fu['scheduled_time'],
                    'doctor' => $fu['doctor'],
                    'doctorId' => $fu['doctor_id'] ?? null,
                    'consultationId' => $c['consultation_uid'] ?? (string) $cId,
                    'reason' => $fu['reason'] ?? '',
                    'instructions' => $fu['instructions'] ?? '',
                    'bringCheckNote' => $fu['bring_check_note'] ?? '',
                    'intervalLabel' => $fu['interval_label'] ?? '',
                    'timezone' => $fu['timezone'] ?? '',
                    'scheduledAt' => $fu['created_at']
                ];
            }
        } catch (Throwable $e) {
        }

        // Specialist Referral
        $referral = null;
        try {
            $stmtRef = $pdo->prepare('SELECT * FROM referrals WHERE patient_id = :id ORDER BY referred_at DESC LIMIT 1');
            $stmtRef->execute([':id' => $patientId]);
            $refRow = $stmtRef->fetch();
            if ($refRow) {
                $referral = [
                    'id' => $refRow['id'],
                    'patientId' => $refRow['patient_id'],
                    'consultationId' => $c['consultation_uid'] ?? (string) $cId,
                    'referringDoctorId' => $refRow['referring_doctor_id'] ?? null,
                    'referringDoctor' => $refRow['referring_doctor'],
                    'department' => $refRow['department'],
                    'specialistId' => $refRow['specialist_id'] ?? null,
                    'specialistName' => $refRow['specialist_name'] ?? '',
                    'reasons' => json_decode($refRow['reasons_json'] ?? '[]', true) ?: [],
                    'notes' => $refRow['notes'] ?? '',
                    'referredAt' => $refRow['referred_at'],
                    'status' => $refRow['status'] ?? 'Sent',
                    'hospitalId' => $refRow['hospital_id'] ?? null
                ];
            }
        } catch (Throwable $e) {
        }

        // Discharge
        $discharge = null;
        try {
            $stmtDC = $pdo->prepare('SELECT * FROM discharges WHERE patient_id = :id ORDER BY id DESC LIMIT 1');
            $stmtDC->execute([':id' => $patientId]);
            $dc = $stmtDC->fetch();
            if ($dc) {
                $discharge = [
                    'dischargedAt' => $dc['discharged_at'],
                    'dischargedBy' => $dc['discharged_by'],
                    'doctorId' => $dc['doctor_id'] ?? null,
                    'consultationId' => $c['consultation_uid'] ?? (string) $cId,
                    'dischargeCondition' => $dc['discharge_condition'],
                    'outcomeStatus' => $dc['outcome_status'] ?? $dc['discharge_condition'],
                    'dischargeAdvice' => json_decode($dc['discharge_advice'] ?? '[]', true) ?: [],
                    'additionalInstructions' => $dc['additional_instructions'] ?? '',
                    'dietAdvice' => $dc['diet_advice'] ?? '',
                    'emergencyInstructions' => $dc['emergency_instructions'] ?? ''
                ];
            }
        } catch (Throwable $e) {
        }

        $consultation = [
            'consultationId' => $c['consultation_uid'] ?? (string) $cId,
            'doctorId' => $c['doctor_id'] ?? null,
            'draftStatus' => ($c['status'] ?? 'DRAFT') === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT',
            'outcomeType' => $c['outcome_type'] ?? null,
            'chiefComplaint' => $c['chief_complaint'] ?? '',
            'historyOfPresentIllness' => $c['history_of_present_illness'] ?? '',
            'clinicalExamination' => $c['clinical_examination'] ?? '',
            'diagnoses' => $diagnoses,
            'doctorNotes' => $c['doctor_notes'] ?? '',
            'treatmentPlan' => $c['treatment_plan'] ?? '',
            'generalAdvice' => json_decode($c['general_advice'] ?? '[]', true) ?: [],
            'prescriptions' => $prescriptions,
            'labOrders' => $labOrders,
            'followUp' => $followUp,
            'referral' => $referral,
            'discharge' => $discharge,
            'pharmacyNote' => !empty($c['pharmacy_note_json']) ? (json_decode($c['pharmacy_note_json'], true) ?: null) : null,
            'pharmacyLocked' => false,
            'stockDeducted' => $allRxDispensed,
            'consultedAt' => $c['consulted_at'],
            'consultedBy' => $c['doctor_name']
        ];
    }

    // 2b. Pharmacy Order (decoupled from visit_status)
    $pharmacyOrder = null;
    try {
        if (tableExists($pdo, 'pharmacy_orders')) {
            $visitUid = $consultation['consultationId'] ?? ($p['active_visit_id'] ?? null);
            if ($visitUid) {
                $stmtPo = $pdo->prepare('SELECT * FROM pharmacy_orders WHERE patient_id = :pid AND visit_id = :vid LIMIT 1');
                $stmtPo->execute([':pid' => $patientId, ':vid' => $visitUid]);
                $poRow = $stmtPo->fetch();
            } else {
                $poRow = false;
            }
            if (!$poRow) {
                $stmtPoLatest = $pdo->prepare('SELECT * FROM pharmacy_orders WHERE patient_id = :pid ORDER BY sent_at DESC LIMIT 1');
                $stmtPoLatest->execute([':pid' => $patientId]);
                $poRow = $stmtPoLatest->fetch();
            }
            if ($poRow) {
                $poItems = json_decode($poRow['items_json'] ?? '[]', true) ?: [];
                $pharmacyOrder = [
                    'id' => $poRow['id'],
                    'visitId' => $poRow['visit_id'],
                    'status' => $poRow['pharmacy_status'],
                    'locked' => !empty($poRow['is_locked']),
                    'sentAt' => $poRow['sent_at'],
                    'dispensedAt' => $poRow['dispensed_at'] ?? null,
                    'dispensedBy' => $poRow['dispensed_by'] ?? null,
                    'items' => $poItems,
                ];
                if ($consultation !== null) {
                    $consultation['pharmacyLocked'] = !empty($poRow['is_locked']);
                    $consultation['pharmacySentAt'] = $poRow['sent_at'];
                    if (empty($consultation['prescriptions']) && !empty($poItems)) {
                        $consultation['prescriptions'] = $poItems;
                    }
                    if (empty($consultation['pharmacyNote']) && !empty($poRow['pharmacy_note_json'])) {
                        $consultation['pharmacyNote'] = json_decode($poRow['pharmacy_note_json'], true) ?: null;
                    }
                    if (($poRow['pharmacy_status'] ?? '') === 'DISPENSED') {
                        $consultation['stockDeducted'] = true;
                        $consultation['dispensedAt'] = $poRow['dispensed_at'] ?? null;
                        $consultation['dispensedBy'] = $poRow['dispensed_by'] ?? null;
                    }
                }
            }
        }
    } catch (Throwable $e) {
    }

    $resolvedVisitStatus = !empty($p['visit_status']) ? $p['visit_status'] : $p['status'];
    $resolvedPharmStatus = !empty($p['pharmacy_status']) && $p['pharmacy_status'] !== 'NONE'
        ? $p['pharmacy_status']
        : ($pharmacyOrder ? $pharmacyOrder['status']
            : ($p['status'] === 'PHARMACY_PENDING' ? 'PHARMACY_PENDING'
                : ($p['status'] === 'PHARMACY_READY' ? 'PHARMACY_READY' : 'NONE')));

    // 3. Timeline
    $stmtT = $pdo->prepare('SELECT * FROM timeline_events WHERE patient_id = :id ORDER BY created_at ASC');
    $stmtT->execute([':id' => $patientId]);
    $timeline = array_map(function ($t) {
        return [
            'id' => $t['id'],
            'time' => $t['time'],
            'title' => $t['title'],
            'description' => $t['description'],
            'actor' => $t['actor'],
            'role' => $t['role'],
            'stage' => $t['stage']
        ];
    }, $stmtT->fetchAll());

    return [
        'id' => $p['id'],
        'patientNumber' => $p['patient_number'] ?? $p['id'],
        'hospitalId' => $p['hospital_id'] ?? null,
        'token' => $p['token'],
        'name' => $p['name'],
        'phone' => $p['phone'],
        'age' => (int) $p['age'],
        'gender' => $p['gender'],
        'dob' => $p['dob'] ?? '',
        'bloodGroup' => $p['blood_group'] ?? '',
        'address' => $p['address'] ?? '',
        'emergencyContact' => $p['emergency_contact'] ?? '',
        'registeredAt' => $p['registered_at'],
        'registeredBy' => $p['registered_by'],
        'checkedOutAt' => $p['checked_out_at'] ?? null,
        'billing' => !empty($p['billing_json']) ? (json_decode($p['billing_json'], true) ?: null) : null,
        'status' => $p['status'],
        'visitStatus' => $resolvedVisitStatus,
        'pharmacyStatus' => $resolvedPharmStatus,
        'activeVisitId' => $p['active_visit_id'] ?? ($consultation['consultationId'] ?? null),
        'assignedDoctorId' => $p['assigned_doctor_id'] ?? null,
        'pharmacyOrder' => $pharmacyOrder,
        'priority' => $p['priority'],
        'appointmentType' => $p['appointment_type'],
        'appointmentId' => $p['appointment_id'] ?? null,
        'appointmentDate' => $p['appointment_date'] ?? null,
        'appointmentTime' => $p['appointment_time'] ?? null,
        'appointmentStatus' => $p['appointment_status'] ?? null,
        'appointmentTimezone' => $p['appointment_timezone'] ?? null,
        'symptoms' => json_decode($p['symptoms'] ?? '[]', true) ?: [],
        'department' => $p['department'],
        'doctor' => $p['doctor'],
        'vitals' => $vitals,
        'consultation' => $consultation,
        'timeline' => $timeline
    ];
}

if ($method === 'GET') {
    $patientId = $_GET['id'] ?? null;
    if ($patientId) {
        $patient = getFormattedPatient($pdo, $patientId);
        if (!$patient) {
            jsonResponse(['success' => false, 'error' => 'Patient not found'], 404);
        }
        jsonResponse(['success' => true, 'patient' => $patient]);
    }

    // List all patients
    $stmt = $pdo->query('SELECT id FROM patients ORDER BY created_at DESC');
    $ids = $stmt->fetchAll(PDO::FETCH_COLUMN);
    $patients = [];
    foreach ($ids as $id) {
        $p = getFormattedPatient($pdo, $id);
        if ($p)
            $patients[] = $p;
    }
    jsonResponse(['success' => true, 'patients' => $patients]);
}

if ($method === 'POST') {
    $input = getJsonInput();

    // Generate Patient ID & Token if not provided
    $patientId = $input['id'] ?? ('PT-' . date('Y') . '-' . str_pad(rand(1, 9999), 4, '0', STR_PAD_LEFT));
    $token = $input['token'] ?? ('A-' . str_pad(rand(1, 999), 3, '0', STR_PAD_LEFT));

    $patientCols = getTableColumns($pdo, 'patients');
    $appointmentTypeVal = $input['appointmentType'] ?? 'Walk-in';
    $appointmentDateVal = ($appointmentTypeVal === 'Appointment' && !empty($input['appointmentDate']))
        ? trim((string) $input['appointmentDate'])
        : null;
    $appointmentTimeVal = ($appointmentTypeVal === 'Appointment' && !empty($input['appointmentTime']))
        ? trim((string) $input['appointmentTime'])
        : null;

    $fieldMap = [
        'id' => $patientId,
        'patient_number' => trim((string) ($input['patientNumber'] ?? $patientId)),
        'hospital_id' => !empty($input['hospitalId']) ? trim((string) $input['hospitalId']) : null,
        'token' => $token,
        'name' => trim((string) ($input['name'] ?? 'Anonymous')),
        'phone' => trim((string) ($input['phone'] ?? '')),
        'age' => (int) ($input['age'] ?? 30),
        'gender' => $input['gender'] ?? 'Other',
        'dob' => !empty($input['dob']) ? $input['dob'] : null,
        'blood_group' => trim((string) ($input['bloodGroup'] ?? '')),
        'address' => trim((string) ($input['address'] ?? '')),
        'emergency_contact' => trim((string) ($input['emergencyContact'] ?? '')),
        'status' => !empty($input['status']) ? trim((string) $input['status']) : 'WAITING_FOR_NURSE',
        'priority' => $input['priority'] ?? 'Normal',
        'appointment_type' => $appointmentTypeVal,
        'appointment_id' => !empty($input['appointmentId']) ? trim((string) $input['appointmentId']) : null,
        'appointment_date' => $appointmentDateVal,
        'appointment_time' => $appointmentTimeVal,
        'appointment_status' => !empty($input['appointmentStatus']) ? trim((string) $input['appointmentStatus']) : null,
        'appointment_timezone' => !empty($input['appointmentTimezone']) ? trim((string) $input['appointmentTimezone']) : null,
        'symptoms' => json_encode($input['symptoms'] ?? []),
        'department' => $input['department'] ?? 'General Medicine',
        'doctor' => $input['doctor'] ?? '',
        'registered_by' => $input['registeredBy'] ?? 'Front Desk Staff',
    ];

    $stmtCheck = $pdo->prepare('SELECT id FROM patients WHERE id = :id LIMIT 1');
    $stmtCheck->execute([':id' => $patientId]);
    $alreadyExists = (bool) $stmtCheck->fetchColumn();

    if ($alreadyExists) {
        // Re-visit check-in: update existing patient record without overwriting registered_at/registered_by
        $updateAssignments = [];
        $updateParams = [':id' => $patientId];
        $skipOnRevisit = ['id', 'registered_by'];
        foreach ($fieldMap as $col => $val) {
            if (in_array($col, $skipOnRevisit, true))
                continue;
            if (empty($patientCols) || in_array($col, $patientCols, true)) {
                $updateAssignments[] = "`{$col}` = :{$col}";
                $updateParams[":{$col}"] = $val;
            }
        }
        if (!empty($updateAssignments)) {
            $stmtUpd = $pdo->prepare('UPDATE patients SET ' . implode(', ', $updateAssignments) . ' WHERE id = :id');
            $stmtUpd->execute($updateParams);
        }
    } else {
        $insertCols = [];
        $insertPlaceholders = [];
        $insertParams = [];
        foreach ($fieldMap as $col => $val) {
            if (empty($patientCols) || in_array($col, $patientCols, true)) {
                $insertCols[] = "`{$col}`";
                $insertPlaceholders[] = ":{$col}";
                $insertParams[":{$col}"] = $val;
            }
        }
        if (empty($patientCols) || in_array('registered_at', $patientCols, true)) {
            $insertCols[] = '`registered_at`';
            $insertPlaceholders[] = 'NOW()';
        }

        $stmt = $pdo->prepare(
            'INSERT INTO patients (' . implode(', ', $insertCols) . ') VALUES (' . implode(', ', $insertPlaceholders) . ')'
        );
        $stmt->execute($insertParams);
    }

    // Initial Timeline Event
    $tlId = 'TL-' . time() . '-' . rand(100, 999);
    $apptNote = ($appointmentDateVal && $appointmentTimeVal)
        ? " Scheduled for {$appointmentDateVal} at {$appointmentTimeVal}."
        : '';
    try {
        $stmtT = $pdo->prepare('INSERT INTO timeline_events (id, patient_id, time, title, description, actor, role, stage) VALUES (:id, :pid, :time, :title, :desc, :act, :role, :stage)');
        $stmtT->execute([
            ':id' => $tlId,
            ':pid' => $patientId,
            ':time' => date('h:i A'),
            ':title' => 'Patient Registered at Front Desk',
            ':desc' => 'Token ' . $token . ' issued. Symptoms: ' . implode(', ', $input['symptoms'] ?? ['General assessment']) . '.' . $apptNote . ' Routed to Nurse Triage.',
            ':act' => $input['registeredBy'] ?? 'Front Desk Staff',
            ':role' => 'Front Desk',
            ':stage' => 'Registration'
        ]);
    } catch (Throwable $e) {
        // Non-fatal
    }

    // Add Audit Log (schema-aware across legacy/modern audit_logs)
    try {
        $auditCols = getTableColumns($pdo, 'audit_logs');
        $regBy = $input['registeredBy'] ?? 'Front Desk';
        $details = 'Registered patient ' . $patientId . ' with token ' . $token . $apptNote;
        if (in_array('actor_name', $auditCols, true)) {
            $stmtA = $pdo->prepare('INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details) VALUES (:u, :r, :act, :etype, :eid, :det)');
            $stmtA->execute([
                ':u' => $regBy,
                ':r' => 'Front Desk',
                ':act' => 'Patient Registration',
                ':etype' => 'Patient',
                ':eid' => $patientId,
                ':det' => $details,
            ]);
        } elseif (in_array('user_name', $auditCols, true)) {
            $stmtA = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, patient_name, details) VALUES (:u, :r, :act, :pid, :pname, :det)');
            $stmtA->execute([
                ':u' => $regBy,
                ':r' => 'Front Desk',
                ':act' => 'Patient Registration',
                ':pid' => $patientId,
                ':pname' => $input['name'] ?? '',
                ':det' => $details,
            ]);
        }
    } catch (Throwable $e) {
        // Non-fatal
    }

    $newPatient = getFormattedPatient($pdo, $patientId);
    jsonResponse(['success' => true, 'message' => 'Patient registered successfully', 'patient' => $newPatient], 201);
}

if ($method === 'PUT') {
    $input = getJsonInput();
    $patientId = $_GET['id'] ?? $input['id'] ?? null;
    if (!$patientId) {
        jsonResponse(['success' => false, 'error' => 'Patient ID is required'], 400);
    }

    $patientCols = getTableColumns($pdo, 'patients');

    $updatableColumns = [
        'patientNumber' => 'patient_number',
        'hospitalId' => 'hospital_id',
        'token' => 'token',
        'name' => 'name',
        'phone' => 'phone',
        'age' => 'age',
        'gender' => 'gender',
        'dob' => 'dob',
        'bloodGroup' => 'blood_group',
        'address' => 'address',
        'emergencyContact' => 'emergency_contact',
        'status' => 'status',
        'visitStatus' => 'visit_status',
        'checkedOutAt' => 'checked_out_at',
        'billing' => 'billing_json',
        'pharmacyStatus' => 'pharmacy_status',
        'activeVisitId' => 'active_visit_id',
        'assignedDoctorId' => 'assigned_doctor_id',
        'priority' => 'priority',
        'appointmentType' => 'appointment_type',
        'appointmentId' => 'appointment_id',
        'appointmentDate' => 'appointment_date',
        'appointmentTime' => 'appointment_time',
        'appointmentStatus' => 'appointment_status',
        'appointmentTimezone' => 'appointment_timezone',
        'symptoms' => 'symptoms',
        'department' => 'department',
        'doctor' => 'doctor',
    ];

    $setClauses = [];
    $params = [':id' => $patientId];

    foreach ($updatableColumns as $jsonKey => $dbCol) {
        if (!array_key_exists($jsonKey, $input))
            continue;
        if (!empty($patientCols) && !in_array($dbCol, $patientCols, true))
            continue;

        $val = $input[$jsonKey];
        if ($dbCol === 'age') {
            $val = (int) $val;
        } elseif ($dbCol === 'dob' || $dbCol === 'appointment_date' || $dbCol === 'appointment_time') {
            $val = ($val !== null && trim((string) $val) !== '') ? trim((string) $val) : null;
        } elseif ($dbCol === 'symptoms' || $dbCol === 'billing_json') {
            $val = is_array($val) || is_object($val) ? json_encode($val) : ($val === null ? null : (string) $val);
        } elseif (is_string($val)) {
            $val = trim($val);
        }

        $setClauses[] = "`{$dbCol}` = :{$dbCol}";
        $params[":{$dbCol}"] = $val;
    }

    // Keep status and visit_status aligned when only one is sent
    if (array_key_exists('status', $input) && !array_key_exists('visitStatus', $input) && (empty($patientCols) || in_array('visit_status', $patientCols, true))) {
        $setClauses[] = "`visit_status` = :_sync_vs";
        $params[':_sync_vs'] = $params[':status'];
    } elseif (array_key_exists('visitStatus', $input) && !array_key_exists('status', $input)) {
        $setClauses[] = "`status` = :_sync_st";
        $params[':_sync_st'] = $params[':visit_status'];
    }

    if (!empty($setClauses)) {
        $sql = 'UPDATE patients SET ' . implode(', ', $setClauses) . ' WHERE id = :id';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
    }

    $updated = getFormattedPatient($pdo, $patientId);
    if (!$updated) {
        jsonResponse(['success' => false, 'error' => 'Patient not found'], 404);
    }
    jsonResponse(['success' => true, 'patient' => $updated]);
}
