<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}

$pdo = getDbConnection();

function ensureLabTestCatalogSchema(PDO $pdo): void {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `lab_test_catalog` (
            `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
            `hospital_id` VARCHAR(50) NOT NULL DEFAULT 'HOSP-001',
            `test_code` VARCHAR(50) NOT NULL,
            `name` VARCHAR(180) NOT NULL,
            `category` VARCHAR(80) NOT NULL DEFAULT 'Blood',
            `sample_type` VARCHAR(120) NOT NULL DEFAULT 'Blood',
            `price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
            `currency_code` CHAR(3) NOT NULL DEFAULT 'INR',
            `turnaround_time` VARCHAR(60) NULL,
            `description` TEXT NULL,
            `default_parameters_json` MEDIUMTEXT NULL,
            `is_active` TINYINT(1) NOT NULL DEFAULT 1,
            `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
            `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY `uq_hosp_lab_code` (`hospital_id`, `test_code`),
            INDEX `idx_lab_cat_hosp` (`hospital_id`, `is_active`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
}

function getDefaultLabTestTemplates(): array {
    return [
        ['test_code' => 'LAB-CBC', 'name' => 'Complete Blood Count (CBC)', 'category' => 'Blood', 'sample_type' => 'Blood (Whole Blood - EDTA)', 'price' => 350.00, 'tat' => '2 hours', 'desc' => 'Measures RBC, WBC, Hemoglobin, Hematocrit, and Platelets'],
        ['test_code' => 'LAB-FBS', 'name' => 'Fasting Blood Sugar (FBS)', 'category' => 'Blood', 'sample_type' => 'Blood (Fluoride Plasma)', 'price' => 150.00, 'tat' => '1 hour', 'desc' => 'Evaluates glucose level after 8-10 hours overnight fasting'],
        ['test_code' => 'LAB-PPBS', 'name' => 'Post Prandial Blood Sugar (PPBS)', 'category' => 'Blood', 'sample_type' => 'Blood (Fluoride Plasma)', 'price' => 150.00, 'tat' => '1 hour', 'desc' => 'Evaluates glucose level 2 hours after a meal'],
        ['test_code' => 'LAB-HBA1C', 'name' => 'Glycated Hemoglobin (HbA1c)', 'category' => 'Blood', 'sample_type' => 'Blood (Whole Blood - EDTA)', 'price' => 550.00, 'tat' => '2 hours', 'desc' => '3-month average blood glucose control'],
        ['test_code' => 'LAB-CRP', 'name' => 'C-Reactive Protein (CRP) Quantitative', 'category' => 'Blood', 'sample_type' => 'Blood (Serum)', 'price' => 450.00, 'tat' => '2 hours', 'desc' => 'High sensitivity marker of acute inflammation or infection'],
        ['test_code' => 'LAB-ESR', 'name' => 'Erythrocyte Sedimentation Rate (ESR)', 'category' => 'Blood', 'sample_type' => 'Blood (Sodium Citrate)', 'price' => 180.00, 'tat' => '1 hour', 'desc' => 'Non-specific marker for systemic inflammation'],
        ['test_code' => 'LAB-KFT', 'name' => 'Kidney Function Test (KFT / RFT)', 'category' => 'Blood', 'sample_type' => 'Blood (Serum)', 'price' => 650.00, 'tat' => '2 hours', 'desc' => 'Evaluates renal health including Urea and Creatinine'],
        ['test_code' => 'LAB-LFT', 'name' => 'Liver Function Test (LFT)', 'category' => 'Blood', 'sample_type' => 'Blood (Serum)', 'price' => 700.00, 'tat' => '3 hours', 'desc' => 'Evaluates liver enzymes, Bilirubin, and Albumin'],
        ['test_code' => 'LAB-LIPID', 'name' => 'Lipid Profile (Complete)', 'category' => 'Blood', 'sample_type' => 'Blood (Fasting Serum)', 'price' => 650.00, 'tat' => '3 hours', 'desc' => 'Total Cholesterol, HDL, LDL, Triglycerides'],
        ['test_code' => 'LAB-THYROID', 'name' => 'Thyroid Profile (T3, T4, TSH)', 'category' => 'Hormonal', 'sample_type' => 'Blood (Serum)', 'price' => 600.00, 'tat' => '3 hours', 'desc' => 'Comprehensive thyroid panel measuring Total T3, T4, and TSH'],
        ['test_code' => 'LAB-TSH', 'name' => 'Thyroid Stimulating Hormone (TSH)', 'category' => 'Hormonal', 'sample_type' => 'Blood (Serum)', 'price' => 350.00, 'tat' => '3 hours', 'desc' => 'Primary screening test for thyroid dysfunction'],
        ['test_code' => 'LAB-URINE', 'name' => 'Urine Routine & Microscopic Examination', 'category' => 'Urine', 'sample_type' => 'Urine', 'price' => 200.00, 'tat' => '1 hour', 'desc' => 'Physical, chemical, and microscopic analysis of urine'],
        ['test_code' => 'LAB-DENGUE', 'name' => 'Dengue NS1 Antigen & IgM/IgG Duo', 'category' => 'Blood', 'sample_type' => 'Blood (Serum)', 'price' => 900.00, 'tat' => '1 hour', 'desc' => 'Early detection of acute dengue viral infection'],
        ['test_code' => 'LAB-WIDAL', 'name' => 'Widal Slide Agglutination Test (Typhoid)', 'category' => 'Blood', 'sample_type' => 'Blood (Serum)', 'price' => 300.00, 'tat' => '2 hours', 'desc' => 'Detects antibodies against Salmonella enterica serotypes'],
        ['test_code' => 'LAB-SWAB-CS', 'name' => 'Throat / Nasal Swab Culture & Sensitivity', 'category' => 'Microbiology', 'sample_type' => 'Swab', 'price' => 550.00, 'tat' => '24 hours', 'desc' => 'Microbial culture and antibiotic sensitivity testing'],
        ['test_code' => 'LAB-XRAY-CHEST', 'name' => 'Chest X-Ray (PA View)', 'category' => 'Imaging / Scan', 'sample_type' => 'N/A', 'price' => 500.00, 'tat' => '1 hour', 'desc' => 'Radiographic examination of the chest, lungs, and heart'],
        ['test_code' => 'LAB-USG-ABDOMEN', 'name' => 'Ultrasound Abdomen & Pelvis (USG)', 'category' => 'Imaging / Scan', 'sample_type' => 'N/A', 'price' => 1200.00, 'tat' => '2 hours', 'desc' => 'High frequency sound waves imaging of abdominal organs'],
        ['test_code' => 'LAB-ECG', 'name' => '12-Lead Electrocardiogram (ECG)', 'category' => 'Cardiac', 'sample_type' => 'N/A', 'price' => 350.00, 'tat' => '30 mins', 'desc' => 'Records electrical activity of the heart'],
        ['test_code' => 'LAB-CT-SCAN', 'name' => 'CT Scan (Brain / Chest / Abdomen)', 'category' => 'Imaging / Scan', 'sample_type' => 'N/A', 'price' => 2800.00, 'tat' => '3 hours', 'desc' => 'Cross-sectional computed tomography diagnostic scan'],
        ['test_code' => 'LAB-SERUM-ELEC', 'name' => 'Serum Electrolytes (Na+, K+, Cl-)', 'category' => 'Blood', 'sample_type' => 'Blood (Serum)', 'price' => 450.00, 'tat' => '1 hour', 'desc' => 'Sodium, Potassium, Chloride evaluation'],
    ];
}

function seedDefaultLabTestsForHospital(PDO $pdo, string $hospitalId, string $currencyCode = 'INR'): int {
    $stmtCheck = $pdo->prepare('SELECT COUNT(*) FROM lab_test_catalog WHERE hospital_id = :hid');
    $stmtCheck->execute([':hid' => $hospitalId]);
    if ((int)$stmtCheck->fetchColumn() > 0) {
        return 0;
    }

    $stmtIns = $pdo->prepare("
        INSERT IGNORE INTO lab_test_catalog (
            hospital_id, test_code, name, category, sample_type, price, currency_code, turnaround_time, description, is_active
        ) VALUES (
            :hid, :code, :name, :cat, :sample, :price, :curr, :tat, :desc, 1
        )
    ");
    $added = 0;
    foreach (getDefaultLabTestTemplates() as $tpl) {
        $stmtIns->execute([
            ':hid' => $hospitalId,
            ':code' => $tpl['test_code'],
            ':name' => $tpl['name'],
            ':cat' => $tpl['category'],
            ':sample' => $tpl['sample_type'],
            ':price' => $tpl['price'],
            ':curr' => $currencyCode,
            ':tat' => $tpl['tat'],
            ':desc' => $tpl['desc'],
        ]);
        $added += $stmtIns->rowCount();
    }
    return $added;
}

ensureLabTestCatalogSchema($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    try {
        $hospitalId = trim($_GET['hospitalId'] ?? '') ?: 'HOSP-001';
        $activeOnly = !empty($_GET['activeOnly']);
        $currencyCode = trim($_GET['currencyCode'] ?? '') ?: 'INR';

        seedDefaultLabTestsForHospital($pdo, $hospitalId, $currencyCode);

        $sql = 'SELECT * FROM lab_test_catalog WHERE hospital_id = :hid';
        if ($activeOnly) {
            $sql .= ' AND is_active = 1';
        }
        $sql .= ' ORDER BY category ASC, name ASC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute([':hid' => $hospitalId]);
        $rows = $stmt->fetchAll();

        $formatted = array_map(function ($r) {
            return [
                'id' => (string)$r['id'],
                'hospitalId' => $r['hospital_id'],
                'testCode' => $r['test_code'],
                'name' => $r['name'],
                'category' => $r['category'],
                'sampleType' => $r['sample_type'],
                'price' => (float)$r['price'],
                'currencyCode' => $r['currency_code'],
                'turnaroundTime' => $r['turnaround_time'] ?? '',
                'description' => $r['description'] ?? '',
                'defaultParameters' => !empty($r['default_parameters_json'])
                    ? (json_decode($r['default_parameters_json'], true) ?: [])
                    : [],
                'isActive' => (bool)(int)$r['is_active'],
                'createdAt' => $r['created_at'],
                'updatedAt' => $r['updated_at'],
            ];
        }, $rows);

        jsonResponse(['success' => true, 'labTests' => $formatted]);
    } catch (Throwable $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
    }
}

if ($method === 'POST') {
    $input = getJsonInput();
    $action = $_GET['action'] ?? 'create';
    $hospitalId = trim($input['hospitalId'] ?? '') ?: 'HOSP-001';

    if ($action === 'seed_defaults') {
        $added = seedDefaultLabTestsForHospital($pdo, $hospitalId, trim($input['currencyCode'] ?? '') ?: 'INR');
        jsonResponse(['success' => true, 'added' => $added]);
    }

    if ($action === 'create') {
        $name = trim($input['name'] ?? '');
        $code = trim($input['testCode'] ?? '') ?: ('LAB-' . strtoupper(substr(preg_replace('/[^A-Za-z0-9]/', '', $name), 0, 6)) . '-' . rand(10, 99));
        $category = trim($input['category'] ?? 'Blood');
        $sampleType = trim($input['sampleType'] ?? 'Blood');
        $price = max(0, (float)($input['price'] ?? 0));
        $currency = trim($input['currencyCode'] ?? 'INR');
        $tat = trim($input['turnaroundTime'] ?? '2 hours');
        $desc = trim($input['description'] ?? '');
        $isActive = isset($input['isActive']) ? ((int)(bool)$input['isActive']) : 1;
        $paramsJson = !empty($input['defaultParameters']) ? json_encode($input['defaultParameters']) : null;

        if ($name === '') {
            jsonResponse(['success' => false, 'error' => 'Test name is required'], 400);
        }

        try {
            $stmt = $pdo->prepare("
                INSERT INTO lab_test_catalog (
                    hospital_id, test_code, name, category, sample_type, price, currency_code, turnaround_time, description, default_parameters_json, is_active
                ) VALUES (
                    :hid, :code, :name, :cat, :sample, :price, :curr, :tat, :desc, :params, :act
                )
            ");
            $stmt->execute([
                ':hid' => $hospitalId,
                ':code' => $code,
                ':name' => $name,
                ':cat' => $category,
                ':sample' => $sampleType,
                ':price' => $price,
                ':curr' => $currency,
                ':tat' => $tat,
                ':desc' => $desc,
                ':params' => $paramsJson,
                ':act' => $isActive,
            ]);
            $id = (string)$pdo->lastInsertId();
            jsonResponse(['success' => true, 'id' => $id, 'testCode' => $code, 'message' => 'Lab test added']);
        } catch (Throwable $e) {
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    if ($action === 'update') {
        $rawId = trim((string)($input['id'] ?? ''));
        $lookupCode = trim((string)($input['testCode'] ?? ''));
        $sets = [];
        $params = [];

        if (array_key_exists('name', $input) && trim((string)$input['name']) !== '') {
            $sets[] = 'name = :name';
            $params[':name'] = trim((string)$input['name']);
        }
        if (array_key_exists('category', $input)) {
            $sets[] = 'category = :cat';
            $params[':cat'] = trim((string)$input['category']);
        }
        if (array_key_exists('sampleType', $input)) {
            $sets[] = 'sample_type = :sample';
            $params[':sample'] = trim((string)$input['sampleType']);
        }
        if (array_key_exists('price', $input)) {
            $sets[] = 'price = :price';
            $params[':price'] = max(0, (float)$input['price']);
        }
        if (array_key_exists('turnaroundTime', $input)) {
            $sets[] = 'turnaround_time = :tat';
            $params[':tat'] = trim((string)$input['turnaroundTime']);
        }
        if (array_key_exists('description', $input)) {
            $sets[] = 'description = :desc';
            $params[':desc'] = trim((string)$input['description']);
        }
        if (array_key_exists('isActive', $input)) {
            $sets[] = 'is_active = :act';
            $params[':act'] = $input['isActive'] ? 1 : 0;
        }
        if (array_key_exists('defaultParameters', $input)) {
            $sets[] = 'default_parameters_json = :params';
            $params[':params'] = json_encode($input['defaultParameters']);
        }

        if (empty($sets)) {
            jsonResponse(['success' => false, 'error' => 'No update fields supplied'], 400);
        }

        if ($rawId !== '' && ctype_digit($rawId)) {
            $sql = 'UPDATE lab_test_catalog SET ' . implode(', ', $sets) . ' WHERE id = :id AND hospital_id = :hid';
            $params[':id'] = (int)$rawId;
            $params[':hid'] = $hospitalId;
        } elseif ($lookupCode !== '') {
            $sql = 'UPDATE lab_test_catalog SET ' . implode(', ', $sets) . ' WHERE test_code = :code AND hospital_id = :hid';
            $params[':code'] = $lookupCode;
            $params[':hid'] = $hospitalId;
        } else {
            jsonResponse(['success' => false, 'error' => 'Lab test ID or code is required'], 400);
        }

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse(['success' => true, 'message' => 'Lab test updated']);
    }

    if ($action === 'delete') {
        $rawId = trim((string)($input['id'] ?? ''));
        $lookupCode = trim((string)($input['testCode'] ?? ''));
        if ($rawId !== '' && ctype_digit($rawId)) {
            $stmt = $pdo->prepare('DELETE FROM lab_test_catalog WHERE id = :id AND hospital_id = :hid');
            $stmt->execute([':id' => (int)$rawId, ':hid' => $hospitalId]);
        } elseif ($lookupCode !== '') {
            $stmt = $pdo->prepare('DELETE FROM lab_test_catalog WHERE test_code = :code AND hospital_id = :hid');
            $stmt->execute([':code' => $lookupCode, ':hid' => $hospitalId]);
        } else {
            jsonResponse(['success' => false, 'error' => 'Lab test ID or code required'], 400);
        }
        jsonResponse(['success' => true, 'message' => 'Lab test deleted']);
    }
}
