<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}

require_once __DIR__ . '/session_helper.php';
require_once __DIR__ . '/appointment_helper.php';

$pdo = getDbConnection();
ensureAppointmentsAndNotificationsSchema($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $hospitalId = $_GET['hospitalId'] ?? null;
    $role = $_GET['role'] ?? '';

    // Server-side deterministic check for any appointments whose scheduled time arrived
    syncDueAppointmentNotifications($pdo, $hospitalId);

    $where = [];
    $params = [];
    if ($hospitalId !== null && $hospitalId !== '') {
        $where[] = '(`hospital_id` = :hid OR `hospital_id` IS NULL)';
        $params[':hid'] = $hospitalId;
    }

    // Front Desk & Admin roles can view Front Desk appointment arrival alerts
    $canViewFrontDeskAlerts = in_array($role, ['Front Desk', 'Admin', 'Business Manager', 'Hospital Admin', ''], true);
    if (!$canViewFrontDeskAlerts) {
        $where[] = "(`target_role` IS NULL OR `target_role` = '' OR `target_role` = 'All')";
    }

    $sql = 'SELECT * FROM `notifications`';
    if (!empty($where)) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY `id` DESC LIMIT 100';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // Also fetch currently due Scheduled appointments for immediate Front Desk alert dock
    $dueAppointments = [];
    if ($canViewFrontDeskAlerts) {
        $dueSql = "SELECT * FROM `appointments` WHERE `status` = 'Scheduled' AND `scheduled_at_utc` <= UTC_TIMESTAMP()";
        $dueParams = [];
        if ($hospitalId !== null && $hospitalId !== '') {
            $dueSql .= ' AND (`hospital_id` = :hid OR `hospital_id` IS NULL)';
            $dueParams[':hid'] = $hospitalId;
        }
        $dueSql .= ' ORDER BY `scheduled_at_utc` ASC';
        $dueStmt = $pdo->prepare($dueSql);
        $dueStmt->execute($dueParams);
        $dueAppointments = array_map('formatAppointmentRow', $dueStmt->fetchAll());
    }

    jsonResponse([
        'success' => true,
        'notifications' => array_map('formatNotificationRow', $rows),
        'dueAppointments' => $dueAppointments,
    ]);
}

if ($method === 'POST') {
    $action = $_GET['action'] ?? '';
    $input = getJsonInput();

    if ($action === 'mark_read') {
        $id = $input['id'] ?? null;
        if (!$id) {
            jsonResponse(['success' => false, 'error' => 'Notification ID is required'], 400);
        }
        $stmt = $pdo->prepare('UPDATE `notifications` SET `is_read` = 1 WHERE `id` = :id');
        $stmt->execute([':id' => $id]);
        jsonResponse(['success' => true]);
    }

    if ($action === 'mark_all_read') {
        $hospitalId = $input['hospitalId'] ?? null;
        if ($hospitalId) {
            $stmt = $pdo->prepare('UPDATE `notifications` SET `is_read` = 1 WHERE `hospital_id` = :hid OR `hospital_id` IS NULL');
            $stmt->execute([':hid' => $hospitalId]);
        } else {
            $pdo->exec('UPDATE `notifications` SET `is_read` = 1');
        }
        jsonResponse(['success' => true]);
    }

    // Create notification (supports dedupeKey to prevent duplicates across concurrent clients)
    $dedupeKey = !empty($input['dedupeKey']) ? trim((string)$input['dedupeKey']) : null;
    $sql = "
        INSERT IGNORE INTO `notifications`
        (`hospital_id`, `title`, `message`, `type`, `is_read`, `link_patient_id`, `appointment_id`, `patient_number`, `appointment_date`, `appointment_time`, `appointment_details`, `target_role`, `dedupe_key`, `created_at`)
        VALUES
        (:hid, :title, :msg, :type, 0, :pid, :aid, :pnum, :adate, :atime, :adetails, :trole, :dkey, UTC_TIMESTAMP())
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([
        ':hid' => !empty($input['hospitalId']) ? trim((string)$input['hospitalId']) : null,
        ':title' => trim((string)($input['title'] ?? 'Notification')),
        ':msg' => trim((string)($input['message'] ?? '')),
        ':type' => $input['type'] ?? 'info',
        ':pid' => $input['linkPatientId'] ?? null,
        ':aid' => $input['appointmentId'] ?? null,
        ':pnum' => $input['patientNumber'] ?? null,
        ':adate' => !empty($input['appointmentDate']) ? $input['appointmentDate'] : null,
        ':atime' => !empty($input['appointmentTime']) ? $input['appointmentTime'] : null,
        ':adetails' => $input['appointmentDetails'] ?? null,
        ':trole' => $input['targetRole'] ?? 'All',
        ':dkey' => $dedupeKey,
    ]);

    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId() ?: null], 201);
}
