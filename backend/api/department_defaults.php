<?php
/**
 * Shared Hospital Departments schema & default seeding helper.
 */

function getDefaultHospitalDepartmentTemplates(): array {
    return [
        [
            'code' => 'GEN-MED',
            'name' => 'General Medicine',
            'description' => 'Primary adult care for fevers, infections, cold and flu symptoms, cough, body pain, headaches, unexplained fatigue, weakness, dehydration, hypertension, diabetes, and general health checkups.',
        ],
        [
            'code' => 'ORTHO',
            'name' => 'Orthopaedics',
            'description' => 'Diagnosis and treatment of bone, joint, muscle, and spine conditions including leg pain, arm pain, knee pain, back and neck pain, shoulder pain, foot pain, fractures, sprains, arthritis, and trauma injuries.',
        ],
        [
            'code' => 'PED',
            'name' => 'Pediatrics',
            'description' => 'Medical care for infants, children, and adolescents covering pediatric fever, infant colic, childhood infections, growth and developmental checks, and routine childhood vaccinations.',
        ],
        [
            'code' => 'CARD',
            'name' => 'Cardiology',
            'description' => 'Heart and vascular care for chest pain, chest tightness, palpitations, shortness of breath, hypertension, angina, arrhythmia, and cardiovascular risk evaluation.',
        ],
        [
            'code' => 'DERM',
            'name' => 'Dermatology',
            'description' => 'Skin, hair, and nail care covering skin rashes, itching, fungal infections, skin allergies, acne, eczema, psoriasis, dermatitis, and minor skin burns.',
        ],
        [
            'code' => 'ENT',
            'name' => 'ENT',
            'description' => 'Ear, nose, and throat care for ear pain, sore throat, runny nose, nasal blockage, sinus problems, tonsillitis, hearing loss, tinnitus (ear ringing), and vertigo.',
        ],
        [
            'code' => 'GYN',
            'name' => 'Gynecology',
            'description' => "Women's reproductive health, menstrual pain, irregular periods, heavy menstrual bleeding, pelvic pain, PCOS, prenatal care, and pregnancy-related consultations.",
        ],
        [
            'code' => 'PULM',
            'name' => 'Pulmonology',
            'description' => 'Respiratory and lung care for persistent cough, dry or productive cough with phlegm, breathing difficulty, shortness of breath, chest congestion, wheezing, asthma, and bronchitis.',
        ],
        [
            'code' => 'OPHTH',
            'name' => 'Ophthalmology',
            'description' => 'Comprehensive eye and vision care for eye pain, red eye, blurred vision, eye irritation, watery eyes, conjunctivitis, and cataract screening.',
        ],
        [
            'code' => 'GASTRO',
            'name' => 'Gastroenterology',
            'description' => 'Digestive and gastrointestinal care for stomach pain, abdominal pain, acidity, heartburn, indigestion, gas and bloating, constipation, diarrhea, nausea, and liver disorders.',
        ],
        [
            'code' => 'NEURO',
            'name' => 'Neurology',
            'description' => 'Brain, nerve, and nervous system care for migraines, severe headaches, numbness, tingling sensations, tremors, seizures, nerve pain, and stroke follow-up.',
        ],
        [
            'code' => 'URO',
            'name' => 'Urology',
            'description' => 'Urinary tract and kidney care for frequent urination, burning urination, blood in urine, urinary pain, kidney stones, and bladder or prostate conditions.',
        ],
        [
            'code' => 'DENT',
            'name' => 'Dental',
            'description' => 'Oral and dental care for tooth pain, cavities, bleeding gums, jaw swelling, dental infections, root canal evaluation, and routine oral checkups.',
        ],
        [
            'code' => 'PLAST-SURG',
            'name' => 'Plastic Surgery',
            'description' => 'Reconstructive and cosmetic surgical care for burns, scars, keloids, skin grafts, lacerations, hand surgery, facial trauma, and congenital deformities.',
        ],
        [
            'code' => 'GEN-SURG',
            'name' => 'General Surgery',
            'description' => 'Surgical evaluation and procedures for acute wounds, abscesses, hernias, appendicitis, gallbladder disease, lumps, and minor surgical care.',
        ],
    ];
}

function normalizeDepartmentCanonicalKey(string $name): string {
    $cleaned = strtolower(trim(preg_replace('/\s+/', ' ', $name)));
    $map = [
        'orthopaedics' => 'orthopedics',
        'orthopedics' => 'orthopedics',
        'ortho' => 'orthopedics',
        'paediatrics' => 'pediatrics',
        'pediatrics' => 'pediatrics',
        'gynaecology' => 'gynecology',
        'gynecology' => 'gynecology',
        'general medicine' => 'general medicine',
        'general' => 'general medicine',
        'plastic surgery' => 'plastic surgery',
        'general surgery' => 'general surgery',
    ];
    return $map[$cleaned] ?? $cleaned;
}

function ensureDepartmentsSchema(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        if (!tableHasColumn($pdo, 'departments', 'hospital_id', true)) {
            $pdo->exec("ALTER TABLE `departments` ADD COLUMN `hospital_id` VARCHAR(50) NOT NULL DEFAULT 'HOSP-001' AFTER `id`");
            getTableColumns($pdo, 'departments', true);
        }
        // Replace global UNIQUE(code) with composite UNIQUE(hospital_id, code) so each business can use standard codes
        $idxStmt = $pdo->query("SHOW INDEX FROM `departments` WHERE Key_name = 'code'");
        if ($idxStmt && $idxStmt->fetch()) {
            $pdo->exec("ALTER TABLE `departments` DROP INDEX `code`, ADD UNIQUE KEY `uniq_hosp_dept_code` (`hospital_id`, `code`)");
        }
    } catch (Throwable $e) {
        // Non-fatal if DB user lacks DDL privileges
    }
}

function seedDefaultDepartmentsForHospital(PDO $pdo, string $hospitalId): int {
    if ($hospitalId === '') $hospitalId = 'HOSP-001';
    $hasHosp = tableHasColumn($pdo, 'departments', 'hospital_id');

    if ($hasHosp) {
        $stmtExisting = $pdo->prepare('SELECT code, name FROM departments WHERE hospital_id = :hid');
        $stmtExisting->execute([':hid' => $hospitalId]);
    } else {
        $stmtExisting = $pdo->query('SELECT code, name FROM departments');
    }
    $existingRows = $stmtExisting->fetchAll();

    $usedCodes = [];
    $existingCanonNames = [];
    foreach ($existingRows as $r) {
        $usedCodes[strtoupper(trim((string)$r['code']))] = true;
        $existingCanonNames[normalizeDepartmentCanonicalKey((string)$r['name'])] = true;
    }

    $inserted = 0;
    foreach (getDefaultHospitalDepartmentTemplates() as $tpl) {
        $canon = normalizeDepartmentCanonicalKey($tpl['name']);
        if (isset($existingCanonNames[$canon])) {
            continue;
        }

        $code = $tpl['code'];
        if (!$hasHosp) {
            // If DB lacks hospital_id column, ensure code uniqueness across tenants
            $base = $hospitalId === 'HOSP-001' ? $code : ($hospitalId . '-' . $code);
            $code = $base;
        }
        if (isset($usedCodes[strtoupper($code)])) {
            $suffix = 2;
            while (isset($usedCodes[strtoupper($code . '-' . $suffix)])) {
                $suffix++;
            }
            $code = $code . '-' . $suffix;
        }

        try {
            if ($hasHosp) {
                $ins = $pdo->prepare(
                    'INSERT IGNORE INTO departments (hospital_id, code, name, description, head_doctor_name, is_active)
                     VALUES (:hid, :code, :name, :desc, NULL, 1)'
                );
                $ins->execute([
                    ':hid' => $hospitalId,
                    ':code' => $code,
                    ':name' => $tpl['name'],
                    ':desc' => $tpl['description'],
                ]);
            } else {
                $ins = $pdo->prepare(
                    'INSERT IGNORE INTO departments (code, name, description, head_doctor_name, is_active)
                     VALUES (:code, :name, :desc, NULL, 1)'
                );
                $ins->execute([
                    ':code' => $code,
                    ':name' => $tpl['name'],
                    ':desc' => $tpl['description'],
                ]);
            }
            if ($ins->rowCount() > 0) {
                $inserted++;
            }
            $usedCodes[strtoupper($code)] = true;
            $existingCanonNames[$canon] = true;
        } catch (Throwable $e) {
            // Non-fatal per-row fallback
        }
    }

    return $inserted;
}
