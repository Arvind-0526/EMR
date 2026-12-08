<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}

try {
    $pdo = getDbConnection();
    // Test query
    $stmt = $pdo->query('SELECT COUNT(*) as patient_count FROM patients');
    $patientCount = $stmt->fetch()['patient_count'] ?? 0;

    $stmt2 = $pdo->query('SELECT COUNT(*) as user_count FROM users');
    $userCount = $stmt2->fetch()['user_count'] ?? 0;

    jsonResponse([
        'success' => true,
        'status' => 'online',
        'message' => 'PHP + MySQL backend is functioning normally on Hostinger',
        'database' => DB_NAME,
        'server_time' => date('Y-m-d H:i:s'),
        'php_version' => phpversion(),
        'stats' => [
            'patients' => (int)$patientCount,
            'users' => (int)$userCount
        ]
    ]);
} catch (Exception $e) {
    jsonResponse([
        'success' => false,
        'status' => 'database_error',
        'error' => $e->getMessage()
    ], 500);
}
