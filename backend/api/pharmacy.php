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

function ensurePharmacyDispenseSchema(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        $rxCols = getTableColumns($pdo, 'prescriptions', true);
        if (!empty($rxCols) && !in_array('stock_deducted', $rxCols, true)) {
            $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `stock_deducted` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`");
        }
        if (!empty($rxCols) && !in_array('is_locked', $rxCols, true)) {
            $pdo->exec("ALTER TABLE `prescriptions` ADD COLUMN `is_locked` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`");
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
        getTableColumns($pdo, 'patients', true);
    } catch (Throwable $e) {
        // Non-fatal if DB user lacks DDL privileges
    }
}
ensurePharmacyDispenseSchema($pdo);

function parseRxUnitCount(array $rx): float {
    if (isset($rx['prescribed_qty_num']) && $rx['prescribed_qty_num'] !== null && is_numeric($rx['prescribed_qty_num'])) {
        $n = (float)$rx['prescribed_qty_num'];
        if (is_finite($n) && $n >= 0) {
            return $n;
        }
    }

    $qtyRaw = trim((string)($rx['quantity'] ?? ''));
    if ($qtyRaw !== '' && preg_match('/^(\d+(?:\.\d+)?)/', $qtyRaw, $m)) {
        $n = (float)$m[1];
        if (is_finite($n) && $n >= 0) {
            return $n;
        }
    }

    $doseRaw = trim((string)($rx['dosage'] ?? ''));
    if ($doseRaw !== '') {
        $doseNorm = str_replace(['½', '¼'], ['0.5', '0.25'], $doseRaw);
        if (preg_match('/^(\d+(?:\.\d+)?)/', $doseNorm, $dm)) {
            $d = (float)$dm[1];
            if (is_finite($d) && $d > 0) {
                return $d;
            }
        }
    }

    return 1.0;
}

function fetchHospitalInventory(PDO $pdo, string $hospitalId): array {
    if (!tableExists($pdo, 'pharmacy_inventory')) {
        return [];
    }
    $stmtInv = $pdo->prepare('
        SELECT * FROM pharmacy_inventory
        WHERE hospital_id = :hospId
        ORDER BY medicine_name ASC, expiry_date ASC
    ');
    $stmtInv->execute([':hospId' => $hospitalId]);
    return array_map(function ($row) {
        return [
            'id' => $row['id'],
            'hospitalId' => $row['hospital_id'],
            'medicineCode' => $row['medicine_code'],
            'medicineName' => $row['medicine_name'],
            'genericName' => $row['generic_name'] ?? '',
            'category' => $row['category'] ?? 'General',
            'unitType' => $row['unit_type'] ?? 'units',
            'batchNumber' => $row['batch_number'],
            'expiryDate' => $row['expiry_date'],
            'availableStock' => (int)$row['available_stock'],
            'buyingCost' => (float)$row['buying_cost'],
            'retailPrice' => (float)$row['retail_price'],
            'snapshotDate' => $row['snapshot_date'],
            'updatedAt' => $row['updated_at'],
        ];
    }, $stmtInv->fetchAll());
}

if ($method === 'GET') {
    $stmt = $pdo->query("
        SELECT rx.*, p.name as patient_name, p.token, p.age, p.gender, p.doctor as doctor_name, p.visit_status, p.pharmacy_status
        FROM prescriptions rx
        JOIN patients p ON rx.patient_id = p.id
        WHERE rx.status != 'Draft'
        ORDER BY rx.created_at DESC
    ");
    $prescriptions = $stmt->fetchAll();

    $pharmacyOrders = [];
    if (tableExists($pdo, 'pharmacy_orders')) {
        $stmtPo = $pdo->query("
            SELECT po.*, p.name as patient_name, p.token, p.age, p.gender, p.department, p.visit_status
            FROM pharmacy_orders po
            JOIN patients p ON po.patient_id = p.id
            ORDER BY po.sent_at DESC
        ");
        $pharmacyOrders = array_map(function ($row) {
            $row['items'] = json_decode($row['items_json'] ?? '[]', true) ?: [];
            $row['pharmacyNote'] = !empty($row['pharmacy_note_json']) ? (json_decode($row['pharmacy_note_json'], true) ?: null) : null;
            return $row;
        }, $stmtPo->fetchAll());
    }

    jsonResponse(['success' => true, 'prescriptions' => $prescriptions, 'pharmacyOrders' => $pharmacyOrders]);
}

if ($method === 'PUT') {
    $input = getJsonInput();
    $patientId = trim((string)($input['patientId'] ?? ''));
    $status = trim((string)($input['status'] ?? 'Dispensed'));
    $dispensedBy = trim((string)($input['dispensedBy'] ?? '')) ?: 'Rajesh Patel (PharmD)';
    $requestedHospitalId = trim((string)($input['hospitalId'] ?? ''));

    if ($patientId === '') {
        jsonResponse(['success' => false, 'error' => 'Patient ID is required'], 400);
    }
    if (!in_array($status, ['Preparing', 'Ready', 'Dispensed'], true)) {
        jsonResponse(['success' => false, 'error' => 'Invalid pharmacy status'], 400);
    }

    $rxCols = getTableColumns($pdo, 'prescriptions', true);
    $hasStockDeductedCol = in_array('stock_deducted', $rxCols, true);

    $pdo->beginTransaction();
    try {
        $patColsNow = getTableColumns($pdo, 'patients', true);
        $hasVisitStatusCol = in_array('visit_status', $patColsNow, true);
        $hasPharmStatusCol = in_array('pharmacy_status', $patColsNow, true);

        $stmtPat = $pdo->prepare('SELECT id, name, status, hospital_id' . ($hasVisitStatusCol ? ', visit_status' : '') . ($hasPharmStatusCol ? ', pharmacy_status' : '') . ' FROM patients WHERE id = :pid LIMIT 1 FOR UPDATE');
        $stmtPat->execute([':pid' => $patientId]);
        $patientRow = $stmtPat->fetch();
        if (!$patientRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Patient not found'], 404);
        }

        $hospitalId = $requestedHospitalId ?: (trim((string)($patientRow['hospital_id'] ?? '')) ?: 'HOSP-001');
        $currentVisitStatus = ($hasVisitStatusCol && !empty($patientRow['visit_status']))
            ? (string)$patientRow['visit_status']
            : (string)$patientRow['status'];

        $stmtConsult = $pdo->prepare('SELECT id, consultation_uid, hospital_id, status FROM consultations WHERE patient_id = :pid ORDER BY id DESC LIMIT 1 FOR UPDATE');
        $stmtConsult->execute([':pid' => $patientId]);
        $consultRow = $stmtConsult->fetch();
        if ($consultRow && !empty($consultRow['hospital_id'])) {
            $hospitalId = trim((string)$consultRow['hospital_id']);
        }
        $activeVisitUid = $consultRow['consultation_uid'] ?? null;

        $hasPoTable = tableExists($pdo, 'pharmacy_orders');
        $poRow = null;
        if ($hasPoTable) {
            if ($activeVisitUid) {
                $stmtPo = $pdo->prepare('SELECT * FROM pharmacy_orders WHERE patient_id = :pid AND visit_id = :vid LIMIT 1 FOR UPDATE');
                $stmtPo->execute([':pid' => $patientId, ':vid' => $activeVisitUid]);
                $poRow = $stmtPo->fetch();
            }
            if (!$poRow) {
                $stmtPoLatest = $pdo->prepare('SELECT * FROM pharmacy_orders WHERE patient_id = :pid ORDER BY sent_at DESC LIMIT 1 FOR UPDATE');
                $stmtPoLatest->execute([':pid' => $patientId]);
                $poRow = $stmtPoLatest->fetch();
            }
        }

        if ($consultRow) {
            $stmtRx = $pdo->prepare("SELECT * FROM prescriptions WHERE consultation_id = :cid AND status != 'Draft' ORDER BY sort_order ASC, created_at ASC FOR UPDATE");
            $stmtRx->execute([':cid' => (int)$consultRow['id']]);
        } else {
            $stmtRx = $pdo->prepare("SELECT * FROM prescriptions WHERE patient_id = :pid AND status != 'Draft' ORDER BY sort_order ASC, created_at ASC FOR UPDATE");
            $stmtRx->execute([':pid' => $patientId]);
        }
        $rxRows = $stmtRx->fetchAll();

        if ($status !== 'Dispensed') {
            $targetPharmStatus = $status === 'Ready' ? 'PHARMACY_READY' : 'PHARMACY_PENDING';
            foreach ($rxRows as $rx) {
                if (($rx['status'] ?? '') === 'Dispensed') {
                    continue;
                }
                $stmtUpdRx = $pdo->prepare('UPDATE prescriptions SET status = :s WHERE id = :id');
                $stmtUpdRx->execute([':s' => $status, ':id' => $rx['id']]);
            }

            if ($hasPoTable && $poRow && ($poRow['pharmacy_status'] ?? '') !== 'DISPENSED') {
                $stmtUpdPo = $pdo->prepare('UPDATE pharmacy_orders SET pharmacy_status = :ps WHERE id = :id');
                $stmtUpdPo->execute([':ps' => $targetPharmStatus, ':id' => $poRow['id']]);
            }

            // Update decoupled pharmacy_status WITHOUT overwriting visit_status (e.g. DISCHARGED)
            if ($hasPharmStatusCol) {
                $stmtP = $pdo->prepare('UPDATE patients SET pharmacy_status = :ps WHERE id = :pid');
                $stmtP->execute([':ps' => $targetPharmStatus, ':pid' => $patientId]);
            } elseif ($status === 'Ready' && !in_array((string)$patientRow['status'], ['COMPLETED', 'DISCHARGED', 'CLINICAL_COMPLETE', 'CHECKED_OUT', 'FOLLOW_UP_SCHEDULED'], true)) {
                $stmtP = $pdo->prepare('UPDATE patients SET status = "PHARMACY_READY" WHERE id = :pid');
                $stmtP->execute([':pid' => $patientId]);
            }

            $pdo->commit();
            jsonResponse([
                'success' => true,
                'message' => "Prescription status updated to {$status}",
                'pharmacyStatus' => $targetPharmStatus,
                'visitStatus' => $currentVisitStatus,
            ]);
        }

        if ($poRow && ($poRow['pharmacy_status'] ?? '') === 'DISPENSED') {
            $pdo->rollBack();
            jsonResponse([
                'success' => false,
                'code' => 'ALREADY_DISPENSED',
                'error' => 'This pharmacy order has already been dispensed. Duplicate stock deduction prevented.',
            ], 409);
        }

        $eligibleRxRows = array_values(array_filter($rxRows, function ($rx) use ($hasStockDeductedCol) {
            $alreadyStatusDispensed = (($rx['status'] ?? '') === 'Dispensed');
            $alreadyDeducted = $hasStockDeductedCol && !empty($rx['stock_deducted']);
            return !$alreadyStatusDispensed && !$alreadyDeducted;
        }));

        if (!empty($rxRows) && empty($eligibleRxRows)) {
            $pdo->rollBack();
            jsonResponse([
                'success' => false,
                'code' => 'ALREADY_DISPENSED',
                'error' => 'This prescription has already been dispensed. Duplicate stock deduction prevented.',
            ], 409);
        }

        // Fallback to pharmacy_orders items_json if prescriptions rows were missing
        $itemsForDeduction = $eligibleRxRows;
        if (empty($itemsForDeduction) && $poRow && !empty($poRow['items_json'])) {
            $decodedPoItems = json_decode($poRow['items_json'], true);
            if (is_array($decodedPoItems)) {
                $itemsForDeduction = array_map(function ($it) {
                    return [
                        'medicine' => $it['medicine'] ?? '',
                        'medicine_code' => $it['medicineCode'] ?? '',
                        'batch_number' => $it['batchNumber'] ?? '',
                        'prescribed_qty_num' => $it['prescribedQtyNum'] ?? null,
                        'quantity' => $it['quantity'] ?? '',
                        'dosage' => $it['dosage'] ?? '',
                    ];
                }, $decodedPoItems);
            }
        }

        $hasInventoryTable = tableExists($pdo, 'pharmacy_inventory');
        $deductionsByInvId = [];

        if ($hasInventoryTable && !empty($itemsForDeduction)) {
            $stmtFindExact = $pdo->prepare('
                SELECT * FROM pharmacy_inventory
                WHERE hospital_id = :hospId
                  AND UPPER(TRIM(medicine_code)) = UPPER(:medCode)
                  AND UPPER(TRIM(batch_number)) = UPPER(:batchNum)
                LIMIT 1
                FOR UPDATE
            ');
            $stmtExistsMed = $pdo->prepare('
                SELECT id FROM pharmacy_inventory
                WHERE hospital_id = :hospId
                  AND (
                    (:medCode != "" AND UPPER(TRIM(medicine_code)) = UPPER(:medCode2))
                    OR LOWER(TRIM(medicine_name)) = LOWER(:medName)
                  )
                LIMIT 1
            ');
            $stmtFindBest = $pdo->prepare('
                SELECT * FROM pharmacy_inventory
                WHERE hospital_id = :hospId
                  AND (
                    (:medCode != "" AND UPPER(TRIM(medicine_code)) = UPPER(:medCode2))
                    OR LOWER(TRIM(medicine_name)) = LOWER(:medName)
                  )
                ORDER BY
                  CASE
                    WHEN expiry_date >= CURDATE() AND available_stock > 0 THEN 0
                    WHEN expiry_date >= CURDATE() THEN 1
                    ELSE 2
                  END ASC,
                  expiry_date ASC
                LIMIT 1
                FOR UPDATE
            ');

            foreach ($itemsForDeduction as $rx) {
                $medCode = trim((string)($rx['medicine_code'] ?? ''));
                $medName = trim((string)($rx['medicine'] ?? ''));
                $batchNum = trim((string)($rx['batch_number'] ?? ''));

                $invRow = null;
                if ($medCode !== '' && $batchNum !== '') {
                    $stmtFindExact->execute([
                        ':hospId' => $hospitalId,
                        ':medCode' => $medCode,
                        ':batchNum' => $batchNum,
                    ]);
                    $invRow = $stmtFindExact->fetch();
                    if (!$invRow) {
                        $stmtExistsMed->execute([
                            ':hospId' => $hospitalId,
                            ':medCode' => $medCode,
                            ':medCode2' => $medCode,
                            ':medName' => $medName,
                        ]);
                        if ($stmtExistsMed->fetchColumn()) {
                            $pdo->rollBack();
                            jsonResponse([
                                'success' => false,
                                'code' => 'BATCH_NOT_FOUND',
                                'error' => "Batch {$batchNum} for \"{$medName}\" was not found in pharmacy inventory.",
                            ], 400);
                        }
                        continue;
                    }
                } else {
                    $stmtFindBest->execute([
                        ':hospId' => $hospitalId,
                        ':medCode' => $medCode,
                        ':medCode2' => $medCode,
                        ':medName' => $medName,
                    ]);
                    $invRow = $stmtFindBest->fetch();
                    if (!$invRow) {
                        continue;
                    }
                }

                $rawQty = parseRxUnitCount($rx);
                $deductQty = (int)ceil($rawQty);
                if ($deductQty <= 0) {
                    $pdo->rollBack();
                    jsonResponse([
                        'success' => false,
                        'code' => 'INVALID_QUANTITY',
                        'error' => "Invalid prescribed quantity for \"{$medName}\".",
                    ], 400);
                }

                $invId = (string)$invRow['id'];
                if (!isset($deductionsByInvId[$invId])) {
                    $deductionsByInvId[$invId] = [
                        'row' => $invRow,
                        'qty' => 0,
                    ];
                }
                $deductionsByInvId[$invId]['qty'] += $deductQty;
            }

            foreach ($deductionsByInvId as $invId => $entry) {
                $inv = $entry['row'];
                $reqQty = (int)$entry['qty'];
                $avail = (int)$inv['available_stock'];
                if ($avail <= 0 || $reqQty > $avail) {
                    $pdo->rollBack();
                    $freshInv = fetchHospitalInventory($pdo, $hospitalId);
                    jsonResponse([
                        'success' => false,
                        'code' => 'INSUFFICIENT_STOCK',
                        'error' => $avail <= 0
                            ? "\"{$inv['medicine_name']}\" (Batch {$inv['batch_number']}) is out of stock (0 {$inv['unit_type']})."
                            : "Requested quantity ({$reqQty} {$inv['unit_type']}) for \"{$inv['medicine_name']}\" (Batch {$inv['batch_number']}) exceeds available stock ({$avail} {$inv['unit_type']}).",
                        'inventory' => $freshInv,
                    ], 400);
                }
            }

            $stmtDeduct = $pdo->prepare('
                UPDATE pharmacy_inventory
                SET available_stock = available_stock - :qty,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = :id
                  AND hospital_id = :hospId
                  AND available_stock >= :checkQty
            ');

            foreach ($deductionsByInvId as $invId => $entry) {
                $reqQty = (int)$entry['qty'];
                $stmtDeduct->execute([
                    ':qty' => $reqQty,
                    ':id' => $invId,
                    ':hospId' => $hospitalId,
                    ':checkQty' => $reqQty,
                ]);
                if ($stmtDeduct->rowCount() !== 1) {
                    $pdo->rollBack();
                    $freshInv = fetchHospitalInventory($pdo, $hospitalId);
                    $inv = $entry['row'];
                    jsonResponse([
                        'success' => false,
                        'code' => 'INSUFFICIENT_STOCK',
                        'error' => "Insufficient stock for \"{$inv['medicine_name']}\" (Batch {$inv['batch_number']}). Stock was updated concurrently.",
                        'inventory' => $freshInv,
                    ], 400);
                }
            }
        }

        foreach ($eligibleRxRows as $rx) {
            if ($hasStockDeductedCol) {
                $stmtUpdRx = $pdo->prepare("UPDATE prescriptions SET status = 'Dispensed', stock_deducted = 1 WHERE id = :id");
            } else {
                $stmtUpdRx = $pdo->prepare("UPDATE prescriptions SET status = 'Dispensed' WHERE id = :id");
            }
            $stmtUpdRx->execute([':id' => $rx['id']]);
        }

        if ($hasPoTable && $poRow) {
            $stmtUpdPo = $pdo->prepare('UPDATE pharmacy_orders SET pharmacy_status = "DISPENSED", dispensed_at = NOW(), dispensed_by = :by WHERE id = :id');
            $stmtUpdPo->execute([':by' => $dispensedBy, ':id' => $poRow['id']]);
        }

        // Route back to Front Desk Exit Queue (READY_FOR_CHECKOUT), or keep IN_LAB if diagnostic labs remain pending
        $stmtPendingLabs = $pdo->prepare('SELECT COUNT(*) FROM lab_orders WHERE patient_id = :pid AND status != "Completed"');
        $stmtPendingLabs->execute([':pid' => $patientId]);
        $hasPendingLabs = ((int)$stmtPendingLabs->fetchColumn()) > 0;
        $preservedVisitStatus = $hasPendingLabs ? 'IN_LAB' : 'READY_FOR_CHECKOUT';

        if ($hasPharmStatusCol && $hasVisitStatusCol) {
            $stmtP = $pdo->prepare('UPDATE patients SET pharmacy_status = "DISPENSED", visit_status = :vs, status = :s WHERE id = :pid');
            $stmtP->execute([':vs' => $preservedVisitStatus, ':s' => $preservedVisitStatus, ':pid' => $patientId]);
        } elseif ($hasPharmStatusCol) {
            $stmtP = $pdo->prepare('UPDATE patients SET pharmacy_status = "DISPENSED", status = :s WHERE id = :pid');
            $stmtP->execute([':s' => $preservedVisitStatus, ':pid' => $patientId]);
        } else {
            $stmtP = $pdo->prepare('UPDATE patients SET status = :s WHERE id = :pid');
            $stmtP->execute([':s' => $preservedVisitStatus, ':pid' => $patientId]);
        }

        $tlId = 'TL-' . time() . '-' . rand(100, 999);
        $stmtT = $pdo->prepare('INSERT INTO timeline_events (id, patient_id, time, title, description, actor, role, stage) VALUES (:id, :pid, :time, :title, :desc, :act, :role, :stage)');
        $stmtT->execute([
            ':id' => $tlId,
            ':pid' => $patientId,
            ':time' => date('h:i A'),
            ':title' => 'Medications Dispensed by Pharmacy',
            ':desc' => 'Prescription fulfilled, stock deducted, and counseling instructions provided to patient.',
            ':act' => $dispensedBy,
            ':role' => 'Pharmacy',
            ':stage' => 'Pharmacy',
        ]);

        try {
            $auditCols = getTableColumns($pdo, 'audit_logs', true);
            $deductedCount = count($deductionsByInvId);
            $details = $deductedCount > 0
                ? "Prescription fulfilled and stock deducted for {$deductedCount} inventory batch(es)"
                : 'Prescription fulfilled';
            if (in_array('actor_name', $auditCols, true)) {
                $audit = $pdo->prepare('INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details) VALUES (:u, "Pharmacy", "Dispensed Medications", "Patient", :pid, :det)');
            } else {
                $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, details) VALUES (:u, "Pharmacy", "Dispensed Medications", :pid, :det)');
            }
            $audit->execute([':u' => $dispensedBy, ':pid' => $patientId, ':det' => $details]);
        } catch (Throwable $auditErr) {
            // Non-fatal
        }

        $pdo->commit();

        $updatedInventory = $hasInventoryTable ? fetchHospitalInventory($pdo, $hospitalId) : [];
        jsonResponse([
            'success' => true,
            'message' => 'Prescription dispensed and inventory stock updated.',
            'pharmacyStatus' => 'DISPENSED',
            'visitStatus' => $preservedVisitStatus,
            'inventory' => $updatedInventory,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['success' => false, 'error' => 'Failed to fulfill pharmacy order: ' . $e->getMessage()], 500);
    }
}

jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
