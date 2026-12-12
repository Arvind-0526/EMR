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

function ensurePharmacyInventorySchema(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `pharmacy_inventory` (
                `id` VARCHAR(64) PRIMARY KEY,
                `hospital_id` VARCHAR(50) NOT NULL DEFAULT 'HOSP-001',
                `medicine_code` VARCHAR(64) NOT NULL,
                `medicine_name` VARCHAR(200) NOT NULL,
                `generic_name` VARCHAR(200) NOT NULL DEFAULT '',
                `category` VARCHAR(100) NOT NULL DEFAULT 'General',
                `unit_type` VARCHAR(50) NOT NULL DEFAULT 'tablets',
                `batch_number` VARCHAR(80) NOT NULL,
                `expiry_date` DATE NOT NULL,
                `available_stock` INT NOT NULL DEFAULT 0,
                `buying_cost` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
                `retail_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
                `snapshot_date` DATE NOT NULL,
                `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY `uniq_hosp_med_batch` (`hospital_id`, `medicine_code`, `batch_number`),
                INDEX `idx_pharm_inv_hosp_name` (`hospital_id`, `medicine_name`),
                INDEX `idx_pharm_inv_expiry` (`expiry_date`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `inventory_import_logs` (
                `id` VARCHAR(64) PRIMARY KEY,
                `hospital_id` VARCHAR(50) NOT NULL DEFAULT 'HOSP-001',
                `uploaded_by` VARCHAR(150) NOT NULL,
                `imported_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                `filename` VARCHAR(255) NOT NULL,
                `snapshot_date` DATE NOT NULL,
                `total_records` INT NOT NULL DEFAULT 0,
                `valid_records` INT NOT NULL DEFAULT 0,
                `warning_records` INT NOT NULL DEFAULT 0,
                INDEX `idx_inv_logs_hosp_time` (`hospital_id`, `imported_at`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
    } catch (Throwable $e) {
        // Non-fatal if DB user lacks DDL privileges
    }
}
ensurePharmacyInventorySchema($pdo);

function fetchInventoryAndLogs(PDO $pdo, string $hospitalId): array {
    $stmtInv = $pdo->prepare('
        SELECT * FROM pharmacy_inventory
        WHERE hospital_id = :hospId
        ORDER BY medicine_name ASC, expiry_date ASC
    ');
    $stmtInv->execute([':hospId' => $hospitalId]);
    $inventory = array_map(function ($row) {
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

    $stmtLogs = $pdo->prepare('
        SELECT * FROM inventory_import_logs
        WHERE hospital_id = :hospId
        ORDER BY imported_at DESC
        LIMIT 50
    ');
    $stmtLogs->execute([':hospId' => $hospitalId]);
    $logs = array_map(function ($row) {
        return [
            'id' => $row['id'],
            'hospitalId' => $row['hospital_id'],
            'uploadedBy' => $row['uploaded_by'],
            'uploadedAt' => $row['imported_at'],
            'filename' => $row['filename'],
            'snapshotDate' => $row['snapshot_date'],
            'totalRecords' => (int)$row['total_records'],
            'validRecords' => (int)$row['valid_records'],
            'warningRecords' => (int)$row['warning_records'],
        ];
    }, $stmtLogs->fetchAll());

    return ['inventory' => $inventory, 'logs' => $logs];
}

if ($method === 'GET') {
    $hospitalId = trim($_GET['hospitalId'] ?? '') ?: 'HOSP-001';
    $payload = fetchInventoryAndLogs($pdo, $hospitalId);
    jsonResponse([
        'success' => true,
        'inventory' => $payload['inventory'],
        'logs' => $payload['logs'],
    ]);
}

if ($method === 'POST') {
    $input = getJsonInput();
    $hospitalId = trim($input['hospitalId'] ?? '') ?: 'HOSP-001';
    $uploadedBy = trim($input['uploadedBy'] ?? '') ?: 'Business Admin';
    $filename = trim($input['filename'] ?? '') ?: 'pharmacy_stock.csv';
    $snapshotDate = trim($input['snapshotDate'] ?? '') ?: date('Y-m-d');
    $rawSyncMode = trim((string)($input['syncMode'] ?? 'snapshot'));
    $syncMode = in_array($rawSyncMode, ['snapshot', 'merge', 'add'], true) ? $rawSyncMode : 'snapshot';
    $rows = $input['rows'] ?? [];
    $totalRecords = (int)($input['totalRecords'] ?? count($rows));
    $validRecords = (int)($input['validRecords'] ?? count($rows));
    $warningRecords = (int)($input['warningRecords'] ?? 0);

    if (!is_array($rows) || empty($rows)) {
        jsonResponse(['success' => false, 'error' => 'No valid inventory rows provided to sync.'], 400);
    }

    $pdo->beginTransaction();
    try {
        // In full daily snapshot mode, replace the hospital's existing stock snapshot atomically
        // so stale/depleted batches from earlier days are not added onto the new CSV stock totals.
        if ($syncMode === 'snapshot') {
            $stmtClear = $pdo->prepare('DELETE FROM pharmacy_inventory WHERE hospital_id = :hospId');
            $stmtClear->execute([':hospId' => $hospitalId]);
        }

        $stockUpdateExpr = $syncMode === 'add'
            ? 'available_stock = available_stock + VALUES(available_stock)'
            : 'available_stock = VALUES(available_stock)';

        $stmtUpsert = $pdo->prepare("
            INSERT INTO pharmacy_inventory (
                id, hospital_id, medicine_code, medicine_name, generic_name,
                category, unit_type, batch_number, expiry_date,
                available_stock, buying_cost, retail_price, snapshot_date
            ) VALUES (
                :id, :hospId, :medCode, :medName, :genericName,
                :category, :unitType, :batchNum, :expiryDate,
                :stock, :buyingCost, :retailPrice, :snapshotDate
            )
            ON DUPLICATE KEY UPDATE
                medicine_name = VALUES(medicine_name),
                generic_name = VALUES(generic_name),
                category = VALUES(category),
                unit_type = VALUES(unit_type),
                expiry_date = VALUES(expiry_date),
                {$stockUpdateExpr},
                buying_cost = VALUES(buying_cost),
                retail_price = VALUES(retail_price),
                snapshot_date = VALUES(snapshot_date),
                updated_at = CURRENT_TIMESTAMP
        ");

        foreach ($rows as $row) {
            $medCode = trim($row['medicineCode'] ?? '');
            $medName = trim($row['medicineName'] ?? '');
            $batchNum = trim($row['batchNumber'] ?? '');
            $expiryDate = trim($row['expiryDate'] ?? '');
            $stock = (int)($row['availableStock'] ?? 0);
            $buyingCost = (float)($row['buyingCost'] ?? 0);
            $retailPrice = (float)($row['retailPrice'] ?? 0);
            $rowSnapDate = trim($row['snapshotDate'] ?? '') ?: $snapshotDate;

            if ($medCode === '' || $medName === '' || $batchNum === '' || $expiryDate === '' || $stock < 0 || $buyingCost < 0 || $retailPrice < 0) {
                throw new InvalidArgumentException("Invalid inventory row payload for {$medCode} / {$batchNum}");
            }

            $idKey = 'INV-' . substr(md5($hospitalId . '|' . strtoupper($medCode) . '|' . strtoupper($batchNum)), 0, 16);

            $stmtUpsert->execute([
                ':id' => $idKey,
                ':hospId' => $hospitalId,
                ':medCode' => $medCode,
                ':medName' => $medName,
                ':genericName' => trim($row['genericName'] ?? ''),
                ':category' => trim($row['category'] ?? '') ?: 'General',
                ':unitType' => trim($row['unitType'] ?? '') ?: 'units',
                ':batchNum' => $batchNum,
                ':expiryDate' => $expiryDate,
                ':stock' => $stock,
                ':buyingCost' => round($buyingCost, 2),
                ':retailPrice' => round($retailPrice, 2),
                ':snapshotDate' => $rowSnapDate,
            ]);
        }

        $logId = 'INVLOG-' . time() . '-' . rand(100, 999);
        $stmtLog = $pdo->prepare('
            INSERT INTO inventory_import_logs (
                id, hospital_id, uploaded_by, imported_at, filename, snapshot_date,
                total_records, valid_records, warning_records
            ) VALUES (
                :id, :hospId, :uploadedBy, NOW(), :filename, :snapDate,
                :totalRecs, :validRecs, :warnRecs
            )
        ');
        $stmtLog->execute([
            ':id' => $logId,
            ':hospId' => $hospitalId,
            ':uploadedBy' => $uploadedBy,
            ':filename' => $filename,
            ':snapDate' => $snapshotDate,
            ':totalRecs' => $totalRecords,
            ':validRecs' => $validRecords,
            ':warnRecs' => $warningRecords,
        ]);

        // Audit Log (schema-adaptive)
        try {
            $auditCols = getTableColumns($pdo, 'audit_logs', true);
            if (in_array('actor_name', $auditCols, true)) {
                $audit = $pdo->prepare('INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details) VALUES (:u, "Admin", "Pharmacy Stock Import", "PharmacyInventory", :lid, :det)');
            } else {
                $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, details) VALUES (:u, "Admin", "Pharmacy Stock Import", :lid, :det)');
            }
            $audit->execute([
                ':u' => $uploadedBy,
                ':lid' => $logId,
                ':det' => "Synced {$validRecords} stock rows from {$filename} (snapshot {$snapshotDate}).",
            ]);
        } catch (Throwable $auditErr) {
            // Non-fatal
        }

        $pdo->commit();
        $result = fetchInventoryAndLogs($pdo, $hospitalId);
        jsonResponse([
            'success' => true,
            'message' => "Synced {$validRecords} inventory row(s) successfully.",
            'logId' => $logId,
            'inventory' => $result['inventory'],
            'logs' => $result['logs'],
        ]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        jsonResponse(['success' => false, 'error' => 'Atomic inventory sync failed: ' . $e->getMessage()], 400);
    }
}

jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
