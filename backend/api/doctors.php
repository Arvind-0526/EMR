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

function doctorsHasHospitalColumn(PDO $pdo): bool {
    static $hasCol = null;
    if ($hasCol !== null) return $hasCol;
    try {
        $hasCol = tableHasColumn($pdo, 'doctors', 'hospital_id', true);
    } catch (Throwable $e) {
        $hasCol = false;
    }
    return $hasCol;
}

if ($method === 'GET') {
    $hasHosp = doctorsHasHospitalColumn($pdo);
    $hospitalId = trim($_GET['hospitalId'] ?? '');
    if ($hasHosp && $hospitalId !== '') {
        $stmt = $pdo->prepare('SELECT * FROM doctors WHERE hospital_id = :hospId ORDER BY id ASC');
        $stmt->execute([':hospId' => $hospitalId]);
    } else {
        $stmt = $pdo->query('SELECT * FROM doctors ORDER BY id ASC');
    }
    $doctors = array_map(function($d) {
        return [
            'id' => (string)$d['id'],
            'doctorCode' => $d['doctor_code'] ?? ('DOC-' . $d['id']),
            'hospitalId' => $d['hospital_id'] ?? null,
            'name' => $d['name'],
            'department' => $d['department'],
            'specialization' => $d['specialization'],
            'room' => $d['room'],
            'phone' => $d['phone'] ?? '',
            'status' => $d['status'],
            'queueCount' => (int)$d['queue_count']
        ];
    }, $stmt->fetchAll());
    jsonResponse(['success' => true, 'doctors' => $doctors]);
}

if ($method === 'POST') {
    $input = getJsonInput();
    $name = trim($input['name'] ?? '');
    $department = trim($input['department'] ?? 'General Medicine');
    $specialization = trim($input['specialization'] ?? 'Specialist');
    $room = trim($input['room'] ?? 'Room 101');
    $phone = trim($input['phone'] ?? '');
    $hospitalId = trim($input['hospitalId'] ?? '') ?: 'HOSP-001';

    if (!$name) {
        jsonResponse(['success' => false, 'error' => 'Doctor name is required'], 400);
    }

    $doctorCode = trim($input['doctorCode'] ?? '') ?: ('DOC-' . str_pad(rand(1, 999), 3, '0', STR_PAD_LEFT));
    if (doctorsHasHospitalColumn($pdo)) {
        $stmt = $pdo->prepare('
            INSERT INTO doctors (hospital_id, doctor_code, name, department, specialization, room, phone, status)
            VALUES (:hospId, :code, :name, :dept, :spec, :room, :phone, "Available")
        ');
        $stmt->execute([
            ':hospId' => $hospitalId,
            ':code' => $doctorCode,
            ':name' => $name,
            ':dept' => $department,
            ':spec' => $specialization,
            ':room' => $room,
            ':phone' => $phone
        ]);
    } else {
        $stmt = $pdo->prepare('
            INSERT INTO doctors (doctor_code, name, department, specialization, room, phone, status)
            VALUES (:code, :name, :dept, :spec, :room, :phone, "Available")
        ');
        $stmt->execute([
            ':code' => $doctorCode,
            ':name' => $name,
            ':dept' => $department,
            ':spec' => $specialization,
            ':room' => $room,
            ':phone' => $phone
        ]);
    }

    $newId = $pdo->lastInsertId();

    // Audit log
    try {
        $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, details) VALUES ("Admin", "Admin", "Add Doctor", :d)');
        $audit->execute([':d' => "Added {$name} to {$department}"]);
    } catch (Throwable $e) {}

    jsonResponse([
        'success' => true,
        'message' => 'Doctor added successfully',
        'doctor' => [
            'id' => (string)$newId,
            'doctorCode' => $doctorCode,
            'hospitalId' => $hospitalId,
            'name' => $name,
            'department' => $department,
            'specialization' => $specialization,
            'room' => $room,
            'phone' => $phone,
            'status' => 'Available',
            'queueCount' => 0
        ]
    ], 201);
}

if ($method === 'PUT') {
    $input = getJsonInput();
    $id = trim($input['id'] ?? '');
    $oldName = trim($input['oldName'] ?? '');
    $name = trim($input['name'] ?? '');
    $department = trim($input['department'] ?? '');
    $specialization = trim($input['specialization'] ?? '');
    $room = trim($input['room'] ?? '');
    $phone = trim($input['phone'] ?? '');
    $status = trim($input['status'] ?? '');

    if ($name === '' && $department === '' && $specialization === '' && $room === '') {
        jsonResponse(['success' => false, 'error' => 'No doctor update fields provided'], 400);
    }

    $sets = [];
    $params = [];
    if ($name !== '') { $sets[] = 'name = :name'; $params[':name'] = $name; }
    if ($department !== '') { $sets[] = 'department = :dept'; $params[':dept'] = $department; }
    if ($specialization !== '') { $sets[] = 'specialization = :spec'; $params[':spec'] = $specialization; }
    if ($room !== '') { $sets[] = 'room = :room'; $params[':room'] = $room; }
    if ($phone !== '') { $sets[] = 'phone = :phone'; $params[':phone'] = $phone; }
    if ($status !== '') { $sets[] = 'status = :status'; $params[':status'] = $status; }

    $sql = 'UPDATE doctors SET ' . implode(', ', $sets);
    if ($id !== '' && ctype_digit($id)) {
        $sql .= ' WHERE id = :id';
        $params[':id'] = (int)$id;
    } elseif ($id !== '') {
        $sql .= ' WHERE doctor_code = :code OR name = :lookupName';
        $params[':code'] = $id;
        $params[':lookupName'] = $oldName ?: $name;
    } elseif ($oldName !== '') {
        $sql .= ' WHERE name = :oldName';
        $params[':oldName'] = $oldName;
    } else {
        jsonResponse(['success' => false, 'error' => 'Doctor identifier is required'], 400);
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    jsonResponse(['success' => true, 'message' => 'Doctor updated successfully']);
}
