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
    $stmt = $pdo->query('SELECT * FROM doctors ORDER BY id ASC');
    $doctors = array_map(function($d) {
        return [
            'id' => (string)$d['id'],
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

    if (!$name) {
        jsonResponse(['success' => false, 'error' => 'Doctor name is required'], 400);
    }

    $doctorCode = 'DOC-' . str_pad(rand(1, 999), 3, '0', STR_PAD_LEFT);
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

    $newId = $pdo->lastInsertId();

    // Audit log
    $audit = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, details) VALUES ("Admin", "Admin", "Add Doctor", :d)');
    $audit->execute([':d' => "Added {$name} to {$department}"]);

    jsonResponse([
        'success' => true,
        'message' => 'Doctor added successfully',
        'doctor' => [
            'id' => (string)$newId,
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
