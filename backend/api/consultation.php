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
$action = $_GET['action'] ?? '';

function ensureConsultationSchema(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `doctor_prescription_favorites` (
                `id` VARCHAR(64) PRIMARY KEY,
                `hospital_id` VARCHAR(50) NULL,
                `doctor_id` VARCHAR(64) NOT NULL,
                `doctor_name` VARCHAR(150) DEFAULT '',
                `name` VARCHAR(150) NOT NULL,
                `items_json` JSON NOT NULL,
                `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX `idx_rx_fav_doctor` (`doctor_id`, `hospital_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `referrals` (
                `id` VARCHAR(64) PRIMARY KEY,
                `hospital_id` VARCHAR(50) NULL,
                `consultation_id` INT NULL,
                `patient_id` VARCHAR(50) NOT NULL,
                `referring_doctor_id` VARCHAR(64) NULL,
                `referring_doctor` VARCHAR(150) NOT NULL,
                `department` VARCHAR(120) NOT NULL,
                `specialist_id` VARCHAR(64) NULL,
                `specialist_name` VARCHAR(150) NOT NULL DEFAULT '',
                `reasons_json` JSON NULL,
                `notes` TEXT NULL,
                `status` ENUM('Pending', 'Sent', 'Accepted', 'Completed') NOT NULL DEFAULT 'Sent',
                `referred_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_ref_patient` (`patient_id`),
                INDEX `idx_ref_consult` (`consultation_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `follow_ups` (
                `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
                `consultation_id` INT NULL,
                `patient_id` VARCHAR(50) NOT NULL,
                `doctor_id` VARCHAR(64) NULL,
                `scheduled_date` DATE NOT NULL,
                `scheduled_time` VARCHAR(30) DEFAULT '10:30 AM',
                `doctor` VARCHAR(150) NOT NULL,
                `reason` TEXT NULL,
                `instructions` TEXT NULL,
                `bring_check_note` TEXT NULL,
                `interval_label` VARCHAR(40) NULL,
                `timezone` VARCHAR(100) NULL,
                `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `discharges` (
                `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
                `consultation_id` INT NULL,
                `patient_id` VARCHAR(50) NOT NULL,
                `doctor_id` VARCHAR(64) NULL,
                `discharged_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                `discharged_by` VARCHAR(150) NOT NULL,
                `discharge_condition` VARCHAR(60) NOT NULL,
                `outcome_status` VARCHAR(60) NULL,
                `discharge_advice` JSON NULL,
                `additional_instructions` TEXT NULL,
                `diet_advice` TEXT NULL,
                `emergency_instructions` TEXT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $consultCols = getTableColumns($pdo, 'consultations', true);
        if (!empty($consultCols)) {
            if (!in_array('consultation_uid', $consultCols, true)) {
                $pdo->exec("ALTER TABLE `consultations` ADD COLUMN `consultation_uid` VARCHAR(64) NULL AFTER `id`");
            }
            if (!in_array('doctor_id', $consultCols, true)) {
                $pdo->exec("ALTER TABLE `consultations` ADD COLUMN `doctor_id` VARCHAR(64) NULL AFTER `patient_id`");
            }
            if (!in_array('hospital_id', $consultCols, true)) {
                $pdo->exec("ALTER TABLE `consultations` ADD COLUMN `hospital_id` VARCHAR(50) NULL AFTER `doctor_id`");
            }
            if (!in_array('status', $consultCols, true)) {
                $pdo->exec("ALTER TABLE `consultations` ADD COLUMN `status` VARCHAR(20) NOT NULL DEFAULT 'DRAFT' AFTER `next_route`");
            }
            if (!in_array('outcome_type', $consultCols, true)) {
                $pdo->exec("ALTER TABLE `consultations` ADD COLUMN `outcome_type` VARCHAR(30) NULL AFTER `status`");
            }
            if (!in_array('pharmacy_note_json', $consultCols, true)) {
                $pdo->exec("ALTER TABLE `consultations` ADD COLUMN `pharmacy_note_json` JSON NULL AFTER `outcome_type`");
            }
        }

        $rxCols = getTableColumns($pdo, 'prescriptions', true);
        if (!empty($rxCols)) {
            if (!in_array('quantity', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `quantity` VARCHAR(60) NULL AFTER `duration`");
            }
            if (!in_array('quantity_manual_override', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `quantity_manual_override` TINYINT(1) NOT NULL DEFAULT 0 AFTER `quantity`");
            }
            if (!in_array('doctor_id', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `doctor_id` VARCHAR(64) NULL AFTER `patient_id`");
            }
            if (!in_array('sort_order', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `sort_order` INT NOT NULL DEFAULT 0 AFTER `instructions`");
            }
            if (!in_array('medicine_code', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `medicine_code` VARCHAR(64) NULL AFTER `medicine`");
            }
            if (!in_array('generic_name', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `generic_name` VARCHAR(200) NULL AFTER `medicine_code`");
            }
            if (!in_array('batch_number', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `batch_number` VARCHAR(80) NULL AFTER `generic_name`");
            }
            if (!in_array('expiry_date', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `expiry_date` VARCHAR(20) NULL AFTER `batch_number`");
            }
            if (!in_array('unit_type', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `unit_type` VARCHAR(50) NULL AFTER `expiry_date`");
            }
            if (!in_array('prescribed_qty_num', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `prescribed_qty_num` DECIMAL(10,2) NULL AFTER `quantity`");
            }
            if (!in_array('buying_cost', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `buying_cost` DECIMAL(10,2) NULL AFTER `prescribed_qty_num`");
            }
            if (!in_array('retail_unit_price', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `retail_unit_price` DECIMAL(10,2) NULL AFTER `buying_cost`");
            }
            if (!in_array('is_locked', $rxCols, true)) {
                $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `is_locked` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`");
            }
        }
        $patCols = getTableColumns($pdo, 'patients', true);
        if (!empty($patCols)) {
            if (!in_array('visit_status', $patCols, true)) {
                $pdo->exec("ALTER TABLE `patients` ADD COLUMN `visit_status` VARCHAR(50) NULL AFTER `status`");
            }
            if (!in_array('pharmacy_status', $patCols, true)) {
                $pdo->exec("ALTER TABLE `patients` ADD COLUMN `pharmacy_status` VARCHAR(40) NOT NULL DEFAULT 'NONE' AFTER `visit_status`");
            }
            if (!in_array('active_visit_id', $patCols, true)) {
                $pdo->exec("ALTER TABLE `patients` ADD COLUMN `active_visit_id` VARCHAR(64) NULL AFTER `pharmacy_status`");
            }
            if (!in_array('assigned_doctor_id', $patCols, true)) {
                $pdo->exec("ALTER TABLE `patients` ADD COLUMN `assigned_doctor_id` VARCHAR(64) NULL AFTER `active_visit_id`");
            }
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
        getTableColumns($pdo, 'prescriptions', true);
    } catch (Throwable $e) {
        // Non-fatal fallback if database user lacks DDL permissions
    }
}
ensureConsultationSchema($pdo);

// Doctor Prescription Favorites Endpoints
if ($action === 'favorites' && $method === 'GET') {
    $doctorId = trim($_GET['doctorId'] ?? '');
    $hospitalId = trim($_GET['hospitalId'] ?? '');
    if ($doctorId === '') {
        jsonResponse(['success' => true, 'favorites' => []]);
    }
    $sql = 'SELECT * FROM doctor_prescription_favorites WHERE doctor_id = :docId';
    $params = [':docId' => $doctorId];
    if ($hospitalId !== '') {
        $sql .= ' AND (hospital_id = :hospId OR hospital_id IS NULL OR hospital_id = "")';
        $params[':hospId'] = $hospitalId;
    }
    $sql .= ' ORDER BY updated_at DESC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = array_map(function ($row) {
        return [
            'id' => $row['id'],
            'doctorId' => $row['doctor_id'],
            'doctorName' => $row['doctor_name'] ?? '',
            'hospitalId' => $row['hospital_id'] ?? null,
            'name' => $row['name'],
            'items' => json_decode($row['items_json'] ?? '[]', true) ?: [],
            'createdAt' => $row['created_at'],
            'updatedAt' => $row['updated_at'],
        ];
    }, $stmt->fetchAll());
    jsonResponse(['success' => true, 'favorites' => $rows]);
}

if ($action === 'save_favorite' && $method === 'POST') {
    $input = getJsonInput();
    $favId = trim($input['id'] ?? '') ?: ('FAV-' . time() . '-' . rand(100, 999));
    $doctorId = trim($input['doctorId'] ?? '');
    $doctorName = trim($input['doctorName'] ?? '');
    $hospitalId = trim($input['hospitalId'] ?? '');
    $name = trim($input['name'] ?? '');
    $items = $input['items'] ?? [];

    if ($doctorId === '' || $name === '' || !is_array($items) || empty($items)) {
        jsonResponse(['success' => false, 'error' => 'Doctor ID, favorite name, and at least one medicine item are required'], 400);
    }

    $stmt = $pdo->prepare('
        INSERT INTO doctor_prescription_favorites (id, hospital_id, doctor_id, doctor_name, name, items_json)
        VALUES (:id, :hosp, :docId, :docName, :name, :items)
        ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            doctor_name = VALUES(doctor_name),
            items_json = VALUES(items_json),
            updated_at = CURRENT_TIMESTAMP
    ');
    $stmt->execute([
        ':id' => $favId,
        ':hosp' => $hospitalId ?: null,
        ':docId' => $doctorId,
        ':docName' => $doctorName,
        ':name' => $name,
        ':items' => json_encode($items),
    ]);

    jsonResponse(['success' => true, 'id' => $favId]);
}

if ($action === 'delete_favorite' && ($method === 'DELETE' || $method === 'POST')) {
    $input = $method === 'POST' ? getJsonInput() : [];
    $favId = trim($_GET['id'] ?? $input['id'] ?? '');
    $doctorId = trim($_GET['doctorId'] ?? $input['doctorId'] ?? '');
    if ($favId === '') {
        jsonResponse(['success' => false, 'error' => 'Favorite ID is required'], 400);
    }
    if ($doctorId !== '') {
        $stmt = $pdo->prepare('DELETE FROM doctor_prescription_favorites WHERE id = :id AND doctor_id = :docId');
        $stmt->execute([':id' => $favId, ':docId' => $doctorId]);
    } else {
        $stmt = $pdo->prepare('DELETE FROM doctor_prescription_favorites WHERE id = :id');
        $stmt->execute([':id' => $favId]);
    }
    jsonResponse(['success' => true]);
}

if ($method !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

$input = getJsonInput();
$patientId = $input['patientId'] ?? '';
$data = $input['data'] ?? [];
$nextRoute = $input['nextRoute'] ?? 'NONE';

if (!$patientId) {
    jsonResponse(['success' => false, 'error' => 'Patient ID is required'], 400);
}

$consultationUid = trim($data['consultationId'] ?? '') ?: ('CONS-' . $patientId . '-' . time());
$doctorId = trim($data['doctorId'] ?? '') ?: null;
$doctorName = trim($data['doctor'] ?? $data['consultedBy'] ?? 'Attending Doctor');
$hospitalId = trim($data['hospitalId'] ?? '') ?: null;
$draftStatus = $nextRoute === 'NONE' ? 'DRAFT' : 'SUBMITTED';
$outcomeType = $data['outcomeType'] ?? null;
$pharmacyNoteJson = !empty($data['pharmacyNote']) ? json_encode($data['pharmacyNote']) : null;

$pdo->beginTransaction();
try {
    // 1. Upsert active consultation matching consultation_uid if it exists, else insert
    $stmtExisting = $pdo->prepare('SELECT id FROM consultations WHERE consultation_uid = :uid AND patient_id = :pid LIMIT 1');
    $stmtExisting->execute([':uid' => $consultationUid, ':pid' => $patientId]);
    $existingRow = $stmtExisting->fetch();

    if ($existingRow) {
        $consultationId = (int)$existingRow['id'];
        $stmtUpd = $pdo->prepare('
            UPDATE consultations
            SET doctor_id = :docId,
                hospital_id = :hospId,
                doctor_name = :doc,
                chief_complaint = :cc,
                history_of_present_illness = :hpi,
                clinical_examination = :exam,
                doctor_notes = :notes,
                treatment_plan = :plan,
                general_advice = :adv,
                next_route = :route,
                status = :status,
                outcome_type = :outType,
                pharmacy_note_json = :pnote
            WHERE id = :cid
        ');
        $stmtUpd->execute([
            ':docId' => $doctorId,
            ':hospId' => $hospitalId,
            ':doc' => $doctorName,
            ':cc' => $data['chiefComplaint'] ?? '',
            ':hpi' => $data['historyOfPresentIllness'] ?? '',
            ':exam' => $data['clinicalExamination'] ?? '',
            ':notes' => $data['doctorNotes'] ?? '',
            ':plan' => $data['treatmentPlan'] ?? '',
            ':adv' => json_encode($data['generalAdvice'] ?? []),
            ':route' => $nextRoute,
            ':status' => $draftStatus,
            ':outType' => $outcomeType,
            ':pnote' => $pharmacyNoteJson,
            ':cid' => $consultationId,
        ]);
    } else {
        $stmt = $pdo->prepare('
            INSERT INTO consultations (
                consultation_uid, patient_id, doctor_id, hospital_id, doctor_name, chief_complaint,
                history_of_present_illness, clinical_examination, doctor_notes, treatment_plan,
                general_advice, consulted_at, next_route, status, outcome_type, pharmacy_note_json
            ) VALUES (
                :uid, :pid, :docId, :hospId, :doc, :cc, :hpi, :exam, :notes, :plan, :adv, NOW(), :route, :status, :outType, :pnote
            )
        ');
        $stmt->execute([
            ':uid' => $consultationUid,
            ':pid' => $patientId,
            ':docId' => $doctorId,
            ':hospId' => $hospitalId,
            ':doc' => $doctorName,
            ':cc' => $data['chiefComplaint'] ?? '',
            ':hpi' => $data['historyOfPresentIllness'] ?? '',
            ':exam' => $data['clinicalExamination'] ?? '',
            ':notes' => $data['doctorNotes'] ?? '',
            ':plan' => $data['treatmentPlan'] ?? '',
            ':adv' => json_encode($data['generalAdvice'] ?? []),
            ':route' => $nextRoute,
            ':status' => $draftStatus,
            ':outType' => $outcomeType,
            ':pnote' => $pharmacyNoteJson,
        ]);
        $consultationId = (int)$pdo->lastInsertId();
    }

    // 2. Replace Diagnoses (ICD-10) for this consultation
    $pdo->prepare('DELETE FROM diagnoses WHERE consultation_id = :cid')->execute([':cid' => $consultationId]);
    if (!empty($data['diagnoses']) && is_array($data['diagnoses'])) {
        $stmtD = $pdo->prepare('
            INSERT INTO diagnoses (consultation_id, patient_id, code, name, type, notes)
            VALUES (:cid, :pid, :code, :name, :type, :notes)
        ');
        foreach ($data['diagnoses'] as $diag) {
            $stmtD->execute([
                ':cid' => $consultationId,
                ':pid' => $patientId,
                ':code' => $diag['code'] ?? 'R69',
                ':name' => $diag['name'] ?? 'Illness',
                ':type' => $diag['type'] ?? 'Primary',
                ':notes' => $diag['notes'] ?? '',
            ]);
        }
    }

    // Lock patient row so visit_status & pharmacy_status remain decoupled and race-safe
    $stmtPatLock = $pdo->prepare('SELECT status, visit_status, pharmacy_status, department, doctor, assigned_doctor_id FROM patients WHERE id = :pid LIMIT 1 FOR UPDATE');
    $stmtPatLock->execute([':pid' => $patientId]);
    $patientLockRow = $stmtPatLock->fetch() ?: [];

    // 3. Prescriptions & Locked Pharmacy Orders Guard
    $rxColsNow = getTableColumns($pdo, 'prescriptions', true);
    $hasRxLockCol = in_array('is_locked', $rxColsNow, true);

    $isAlreadyPharmacyLocked = false;
    if (tableExists($pdo, 'pharmacy_orders')) {
        $stmtPoCheck = $pdo->prepare('SELECT id, is_locked, pharmacy_status FROM pharmacy_orders WHERE patient_id = :pid AND visit_id = :vid LIMIT 1 FOR UPDATE');
        $stmtPoCheck->execute([':pid' => $patientId, ':vid' => $consultationUid]);
        $existingPo = $stmtPoCheck->fetch();
        if ($existingPo && !empty($existingPo['is_locked'])) {
            $isAlreadyPharmacyLocked = true;
        }
    }
    if (!$isAlreadyPharmacyLocked && $hasRxLockCol) {
        $stmtRxLockCheck = $pdo->prepare('SELECT COUNT(*) FROM prescriptions WHERE consultation_id = :cid AND (is_locked = 1 OR status IN ("Ready", "Dispensed"))');
        $stmtRxLockCheck->execute([':cid' => $consultationId]);
        if ((int)$stmtRxLockCheck->fetchColumn() > 0) {
            $isAlreadyPharmacyLocked = true;
        }
    }

    $isExternalReferral = ($nextRoute === 'REFERRAL') && (($data['referral']['referralMode'] ?? 'INTERNAL') === 'EXTERNAL');
    $shouldSendToPharmacy = !empty($data['prescriptions']) && is_array($data['prescriptions']) && (
        $nextRoute === 'PHARMACY' ||
        (($nextRoute === 'DISCHARGE' || $nextRoute === 'FOLLOW_UP' || $isExternalReferral) && !$isAlreadyPharmacyLocked)
    );

    if (!$isAlreadyPharmacyLocked) {
        $pdo->prepare('DELETE FROM prescriptions WHERE consultation_id = :cid')->execute([':cid' => $consultationId]);
        if (!empty($data['prescriptions']) && is_array($data['prescriptions'])) {
            $rxRowStatus = $nextRoute === 'NONE' ? 'Draft' : 'Pending';
            $rxLockFlag = $shouldSendToPharmacy ? 1 : 0;
            $stmtRx = $pdo->prepare('
                INSERT INTO prescriptions (
                    id, consultation_id, patient_id, doctor_id, medicine, medicine_code, generic_name,
                    batch_number, expiry_date, unit_type, strength, form,
                    dosage, frequency, duration, quantity, prescribed_qty_num, buying_cost, retail_unit_price,
                    quantity_manual_override, timing, route, instructions, sort_order, status' . ($hasRxLockCol ? ', is_locked' : '') . '
                ) VALUES (
                    :id, :cid, :pid, :docId, :med, :medCode, :genName,
                    :batchNum, :expDate, :unitType, :str, :form,
                    :dos, :freq, :dur, :qty, :qtyNum, :buyCost, :retPrice,
                    :qtyMan, :time, :route, :ins, :sortOrder, :status' . ($hasRxLockCol ? ', :isLocked' : '') . '
                )
                ON DUPLICATE KEY UPDATE
                    consultation_id = VALUES(consultation_id),
                    doctor_id = VALUES(doctor_id),
                    medicine = VALUES(medicine),
                    medicine_code = VALUES(medicine_code),
                    generic_name = VALUES(generic_name),
                    batch_number = VALUES(batch_number),
                    expiry_date = VALUES(expiry_date),
                    unit_type = VALUES(unit_type),
                    strength = VALUES(strength),
                    form = VALUES(form),
                    dosage = VALUES(dosage),
                    frequency = VALUES(frequency),
                    duration = VALUES(duration),
                    quantity = VALUES(quantity),
                    prescribed_qty_num = VALUES(prescribed_qty_num),
                    buying_cost = VALUES(buying_cost),
                    retail_unit_price = VALUES(retail_unit_price),
                    quantity_manual_override = VALUES(quantity_manual_override),
                    timing = VALUES(timing),
                    route = VALUES(route),
                    instructions = VALUES(instructions),
                    sort_order = VALUES(sort_order),
                    status = VALUES(status)' . ($hasRxLockCol ? ', is_locked = VALUES(is_locked)' : '') . '
            ');
            foreach ($data['prescriptions'] as $idx => $rx) {
                $rxId = $rx['id'] ?? ('RX-' . time() . '-' . $idx . '-' . rand(100, 999));
                $rxParams = [
                    ':id' => $rxId,
                    ':cid' => $consultationId,
                    ':pid' => $patientId,
                    ':docId' => $rx['doctorId'] ?? $doctorId,
                    ':med' => $rx['medicine'] ?? 'Medicine',
                    ':medCode' => $rx['medicineCode'] ?? null,
                    ':genName' => $rx['genericName'] ?? null,
                    ':batchNum' => $rx['batchNumber'] ?? null,
                    ':expDate' => $rx['expiryDate'] ?? null,
                    ':unitType' => $rx['unitType'] ?? null,
                    ':str' => $rx['strength'] ?? '',
                    ':form' => $rx['form'] ?? 'Tablet',
                    ':dos' => $rx['dosage'] ?? '',
                    ':freq' => $rx['frequency'] ?? '',
                    ':dur' => $rx['duration'] ?? '',
                    ':qty' => $rx['quantity'] ?? '',
                    ':qtyNum' => isset($rx['prescribedQtyNum']) ? (float)$rx['prescribedQtyNum'] : null,
                    ':buyCost' => isset($rx['buyingCost']) ? (float)$rx['buyingCost'] : null,
                    ':retPrice' => isset($rx['retailUnitPrice']) ? (float)$rx['retailUnitPrice'] : null,
                    ':qtyMan' => !empty($rx['quantityManualOverride']) ? 1 : 0,
                    ':time' => $rx['timing'] ?? '',
                    ':route' => $rx['route'] ?? 'Oral',
                    ':ins' => $rx['instructions'] ?? '',
                    ':sortOrder' => (int)$idx,
                    ':status' => $rxRowStatus,
                ];
                if ($hasRxLockCol) {
                    $rxParams[':isLocked'] = $rxLockFlag;
                }
                $stmtRx->execute($rxParams);
            }
        }

        if ($shouldSendToPharmacy && tableExists($pdo, 'pharmacy_orders')) {
            $poId = 'PO-' . $patientId . '-' . preg_replace('/[^A-Za-z0-9_-]/', '', $consultationUid);
            $stmtPo = $pdo->prepare('
                INSERT INTO pharmacy_orders (
                    id, hospital_id, patient_id, visit_id, consultation_id, doctor_id, doctor_name,
                    items_json, pharmacy_note_json, pharmacy_status, is_locked, sent_at
                ) VALUES (
                    :id, :hospId, :pid, :vid, :cid, :docId, :docName,
                    :items, :pnote, "PHARMACY_PENDING", 1, NOW()
                )
                ON DUPLICATE KEY UPDATE
                    items_json = IF(is_locked = 1, items_json, VALUES(items_json)),
                    pharmacy_note_json = IF(is_locked = 1, pharmacy_note_json, VALUES(pharmacy_note_json)),
                    is_locked = 1
            ');
            $stmtPo->execute([
                ':id' => substr($poId, 0, 64),
                ':hospId' => $hospitalId,
                ':pid' => $patientId,
                ':vid' => $consultationUid,
                ':cid' => $consultationId,
                ':docId' => $doctorId,
                ':docName' => $doctorName,
                ':items' => json_encode($data['prescriptions']),
                ':pnote' => $pharmacyNoteJson,
            ]);
        }
    }

    // 4. Lab Orders
    if (!empty($data['labOrders']) && is_array($data['labOrders'])) {
        $stmtL = $pdo->prepare('
            INSERT INTO lab_orders (id, consultation_id, patient_id, test_name, category, urgency, ordered_by, ordered_at, status, results_json)
            VALUES (:id, :cid, :pid, :name, :cat, :urg, :by, NOW(), "Ordered", :res)
            ON DUPLICATE KEY UPDATE
                consultation_id = VALUES(consultation_id),
                urgency = VALUES(urgency)
        ');
        foreach ($data['labOrders'] as $lo) {
            $loId = $lo['id'] ?? ('LAB-ORD-' . rand(1000, 9999));
            $stmtL->execute([
                ':id' => $loId,
                ':cid' => $consultationId,
                ':pid' => $patientId,
                ':name' => $lo['testName'] ?? 'Lab Test',
                ':cat' => $lo['category'] ?? 'General',
                ':urg' => $lo['urgency'] ?? 'Routine',
                ':by' => $doctorName,
                ':res' => json_encode($lo['results'] ?? []),
            ]);
        }
    }

    // 5. Follow Up
    if (!empty($data['followUp']) && !empty($data['followUp']['date'])) {
        $fu = $data['followUp'];
        $pdo->prepare('DELETE FROM follow_ups WHERE consultation_id = :cid')->execute([':cid' => $consultationId]);
        $stmtFU = $pdo->prepare('
            INSERT INTO follow_ups (
                consultation_id, patient_id, doctor_id, scheduled_date, scheduled_time,
                doctor, reason, instructions, bring_check_note, interval_label, timezone
            ) VALUES (
                :cid, :pid, :docId, :date, :time, :doc, :reason, :inst, :bring, :intervalLabel, :tz
            )
        ');
        $stmtFU->execute([
            ':cid' => $consultationId,
            ':pid' => $patientId,
            ':docId' => $fu['doctorId'] ?? $doctorId,
            ':date' => $fu['date'],
            ':time' => $fu['time'] ?? '10:30 AM',
            ':doc' => $fu['doctor'] ?? $doctorName,
            ':reason' => $fu['reason'] ?? '',
            ':inst' => $fu['instructions'] ?? '',
            ':bring' => $fu['bringCheckNote'] ?? '',
            ':intervalLabel' => $fu['intervalLabel'] ?? '',
            ':tz' => $fu['timezone'] ?? '',
        ]);
    }

    // 6. Specialist Referral
    if (!empty($data['referral']) && !empty($data['referral']['department'])) {
        $ref = $data['referral'];
        $refId = $ref['id'] ?? ('REF-' . $patientId . '-' . $consultationId);
        $stmtRef = $pdo->prepare('
            INSERT INTO referrals (
                id, hospital_id, consultation_id, patient_id, referring_doctor_id, referring_doctor,
                department, specialist_id, specialist_name, reasons_json, notes, status
            ) VALUES (
                :id, :hosp, :cid, :pid, :refDocId, :refDoc, :dept, :specId, :specName, :reasons, :notes, :status
            )
            ON DUPLICATE KEY UPDATE
                department = VALUES(department),
                specialist_id = VALUES(specialist_id),
                specialist_name = VALUES(specialist_name),
                reasons_json = VALUES(reasons_json),
                notes = VALUES(notes),
                status = VALUES(status)
        ');
        $stmtRef->execute([
            ':id' => $refId,
            ':hosp' => $ref['hospitalId'] ?? $hospitalId,
            ':cid' => $consultationId,
            ':pid' => $patientId,
            ':refDocId' => $ref['referringDoctorId'] ?? $doctorId,
            ':refDoc' => $ref['referringDoctor'] ?? $doctorName,
            ':dept' => $ref['department'],
            ':specId' => $ref['specialistId'] ?? null,
            ':specName' => $ref['specialistName'] ?? '',
            ':reasons' => json_encode($ref['reasons'] ?? []),
            ':notes' => $ref['notes'] ?? '',
            ':status' => $nextRoute === 'NONE' ? 'Pending' : 'Sent',
        ]);
    }

    // 7. Discharge / Closure
    if (!empty($data['discharge'])) {
        $dc = $data['discharge'];
        $pdo->prepare('DELETE FROM discharges WHERE consultation_id = :cid')->execute([':cid' => $consultationId]);
        $stmtDC = $pdo->prepare('
            INSERT INTO discharges (
                consultation_id, patient_id, doctor_id, discharged_at, discharged_by,
                discharge_condition, outcome_status, discharge_advice, additional_instructions,
                diet_advice, emergency_instructions
            ) VALUES (
                :cid, :pid, :docId, NOW(), :by, :cond, :outStatus, :adv, :addInst, :diet, :emg
            )
        ');
        $stmtDC->execute([
            ':cid' => $consultationId,
            ':pid' => $patientId,
            ':docId' => $dc['doctorId'] ?? $doctorId,
            ':by' => $dc['dischargedBy'] ?? $doctorName,
            ':cond' => $dc['dischargeCondition'] ?? ($dc['outcomeStatus'] ?? 'Discharged'),
            ':outStatus' => $dc['outcomeStatus'] ?? ($dc['dischargeCondition'] ?? 'Discharged'),
            ':adv' => json_encode($dc['dischargeAdvice'] ?? []),
            ':addInst' => $dc['additionalInstructions'] ?? '',
            ':diet' => $dc['dietAdvice'] ?? '',
            ':emg' => $dc['emergencyInstructions'] ?? '',
        ]);
    }

    // 8. Update Decoupled Visit Status, Pharmacy Status & Referral Routing (Universal Loop Closure -> READY_FOR_CHECKOUT)
    $currentVisitStatus = !empty($patientLockRow['visit_status'])
        ? (string)$patientLockRow['visit_status']
        : (string)($patientLockRow['status'] ?? 'IN_CONSULTATION');
    $currentPharmStatus = !empty($patientLockRow['pharmacy_status'])
        ? (string)$patientLockRow['pharmacy_status']
        : 'NONE';

    $resolvedPharmStatus = $currentPharmStatus;
    if ($shouldSendToPharmacy && ($resolvedPharmStatus === 'NONE' || $resolvedPharmStatus === '')) {
        $resolvedPharmStatus = 'PHARMACY_PENDING';
    }

    $stmtLabPending = $pdo->prepare('SELECT COUNT(*) FROM lab_orders WHERE patient_id = :pid AND status != "Completed"');
    $stmtLabPending->execute([':pid' => $patientId]);
    $hasPendingLabs = ((int)$stmtLabPending->fetchColumn()) > 0;
    $hasOpenPharm = in_array($resolvedPharmStatus, ['PHARMACY_PENDING', 'PHARMACY_READY'], true);

    $newVisitStatus = $currentVisitStatus ?: 'IN_CONSULTATION';
    if ($nextRoute === 'LAB') {
        $newVisitStatus = 'IN_LAB';
    } elseif ($nextRoute === 'PHARMACY') {
        $newVisitStatus = $hasPendingLabs ? 'IN_LAB' : 'PHARMACY_PENDING';
    } elseif ($nextRoute === 'REFERRAL') {
        if ($isExternalReferral) {
            $newVisitStatus = $hasOpenPharm ? 'PHARMACY_PENDING' : 'READY_FOR_CHECKOUT';
        } else {
            $newVisitStatus = 'WAITING_FOR_DOCTOR';
        }
    } elseif ($nextRoute === 'DISCHARGE' || $nextRoute === 'FOLLOW_UP') {
        if ($hasPendingLabs) {
            $newVisitStatus = 'IN_LAB';
        } elseif ($hasOpenPharm) {
            $newVisitStatus = 'PHARMACY_PENDING';
        } else {
            $newVisitStatus = 'READY_FOR_CHECKOUT';
        }
    } elseif ($nextRoute === 'NONE') {
        if (in_array($currentVisitStatus, ['WAITING_FOR_DOCTOR', ''], true)) {
            $newVisitStatus = 'IN_CONSULTATION';
        }
    }

    $patColsNow = getTableColumns($pdo, 'patients', true);
    $patUpdates = ['status = :s'];
    $patParams = [':s' => $newVisitStatus, ':id' => $patientId];

    if (in_array('visit_status', $patColsNow, true)) {
        $patUpdates[] = 'visit_status = :vs';
        $patParams[':vs'] = $newVisitStatus;
    }
    if (in_array('pharmacy_status', $patColsNow, true)) {
        $patUpdates[] = 'pharmacy_status = :ps';
        $patParams[':ps'] = $resolvedPharmStatus;
    }
    if (in_array('active_visit_id', $patColsNow, true)) {
        $patUpdates[] = 'active_visit_id = :vid';
        $patParams[':vid'] = $consultationUid;
    }
    if ($nextRoute === 'REFERRAL' && !$isExternalReferral && !empty($data['referral']) && !empty($data['referral']['department'])) {
        $ref = $data['referral'];
        $patUpdates[] = 'department = :refDept';
        $patParams[':refDept'] = trim((string)$ref['department']);
        if (!empty($ref['specialistName'])) {
            $patUpdates[] = 'doctor = :refDoc';
            $patParams[':refDoc'] = trim((string)$ref['specialistName']);
        }
        if (in_array('assigned_doctor_id', $patColsNow, true) && !empty($ref['specialistId'])) {
            $patUpdates[] = 'assigned_doctor_id = :refDocId';
            $patParams[':refDocId'] = trim((string)$ref['specialistId']);
        }
    }

    $stmtU = $pdo->prepare('UPDATE patients SET ' . implode(', ', $patUpdates) . ' WHERE id = :id');
    $stmtU->execute($patParams);
    $newStatus = $newVisitStatus;

    // 9. Timeline Event on submitted transitions
    if ($nextRoute !== 'NONE') {
        $tlId = 'TL-' . time() . '-' . rand(100, 999);
        $stmtT = $pdo->prepare('
            INSERT INTO timeline_events (id, patient_id, time, title, description, actor, role, stage)
            VALUES (:id, :pid, :time, :title, :desc, :act, :role, :stage)
        ');

        $routeDesc = "Consultation recorded. Route: {$nextRoute}.";
        if ($nextRoute === 'PHARMACY') $routeDesc = "Consultation completed. Prescription routed to hospital pharmacy.";
        elseif ($nextRoute === 'LAB') $routeDesc = "Consultation completed. Diagnostic requisitions routed to laboratory.";
        elseif ($nextRoute === 'FOLLOW_UP') $routeDesc = "Consultation completed. Follow-up visit scheduled.";
        elseif ($nextRoute === 'REFERRAL') $routeDesc = "Consultation completed. Specialist referral issued.";
        elseif ($nextRoute === 'DISCHARGE') $routeDesc = "Consultation completed. Discharge summary finalized.";

        $stmtT->execute([
            ':id' => $tlId,
            ':pid' => $patientId,
            ':time' => date('h:i A'),
            ':title' => 'Doctor Consultation Completed',
            ':desc' => $routeDesc,
            ':act' => $doctorName,
            ':role' => 'Doctor',
            ':stage' => 'Consultation',
        ]);
    }

    // 10. Audit Log (supports both legacy `user_name` and Phase 1 `actor_name` schema safely)
    try {
        $auditCols = getTableColumns($pdo, 'audit_logs', true);
        if (in_array('actor_name', $auditCols, true)) {
            $audit = $pdo->prepare('INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details) VALUES (:u, "Doctor", :act, "Patient", :pid, :det)');
        } else {
            $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, details) VALUES (:u, "Doctor", :act, :pid, :det)');
        }
        $audit->execute([
            ':u' => $doctorName,
            ':act' => $nextRoute === 'NONE' ? 'Consultation Draft Saved' : 'Consultation Completed',
            ':pid' => $patientId,
            ':det' => "Consultation {$consultationUid} ({$draftStatus}), route: {$nextRoute}",
        ]);
    } catch (Throwable $auditErr) {
        // Non-fatal if audit schema differs
    }

    $pdo->commit();
    jsonResponse([
        'success' => true,
        'message' => $nextRoute === 'NONE' ? 'Consultation draft saved' : 'Consultation saved successfully',
        'consultationId' => $consultationUid,
        'visitId' => $consultationUid,
        'dbConsultationId' => $consultationId,
        'status' => $newStatus,
        'visitStatus' => $newStatus,
        'pharmacyStatus' => $resolvedPharmStatus,
        'pharmacyLocked' => ($isAlreadyPharmacyLocked || $shouldSendToPharmacy),
    ]);
} catch (Throwable $e) {
    $pdo->rollBack();
    jsonResponse(['success' => false, 'error' => 'Failed to save consultation: ' . $e->getMessage()], 500);
}
