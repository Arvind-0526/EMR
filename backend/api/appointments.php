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

const ALLOWED_APPOINTMENT_STATUSES = [
    'Scheduled',
    'Checked In',
    'In Consultation',
    'Completed',
    'Cancelled',
    'No Show',
];

function writeAppointmentAudit(PDO $pdo, string $actor, string $action, string $patientId, string $patientName, string $details): void {
    try {
        $auditCols = getTableColumns($pdo, 'audit_logs');
        if (in_array('actor_name', $auditCols, true)) {
            $stmt = $pdo->prepare('INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details) VALUES (:u, :r, :act, :etype, :eid, :det)');
            $stmt->execute([
                ':u' => $actor,
                ':r' => 'Front Desk',
                ':act' => $action,
                ':etype' => 'Appointment',
                ':eid' => $patientId,
                ':det' => $details,
            ]);
        } elseif (in_array('user_name', $auditCols, true)) {
            $stmt = $pdo->prepare('INSERT INTO audit_logs (user_name, role, action, patient_id, patient_name, details) VALUES (:u, :r, :act, :pid, :pname, :det)');
            $stmt->execute([
                ':u' => $actor,
                ':r' => 'Front Desk',
                ':act' => $action,
                ':pid' => $patientId,
                ':pname' => $patientName,
                ':det' => $details,
            ]);
        }
    } catch (Throwable $e) {
        // Non-fatal
    }
}

function syncLinkedPatientAppointment(PDO $pdo, array $appt): void {
    try {
        $patCols = getTableColumns($pdo, 'patients');
        if (empty($patCols)) return;

        $sets = [];
        $params = [':pid' => $appt['patient_id']];

        $map = [
            'appointment_type' => 'Appointment',
            'appointment_id' => $appt['id'],
            'appointment_date' => $appt['appointment_date'],
            'appointment_time' => $appt['appointment_time'],
            'appointment_status' => $appt['status'],
            'appointment_timezone' => $appt['timezone'],
            'department' => $appt['department'],
            'doctor' => $appt['doctor'],
            'priority' => $appt['priority'],
        ];

        // Map appointment status cleanly to clinical patient workflow status when appropriate
        if ($appt['status'] === 'Checked In') {
            $map['status'] = 'WAITING_FOR_NURSE';
        } elseif ($appt['status'] === 'In Consultation') {
            $map['status'] = 'IN_CONSULTATION';
        } elseif ($appt['status'] === 'Completed') {
            $map['status'] = 'COMPLETED';
        } elseif ($appt['status'] === 'Cancelled' || $appt['status'] === 'No Show') {
            $map['status'] = 'DISCHARGED';
        }

        foreach ($map as $col => $val) {
            if (in_array($col, $patCols, true)) {
                $sets[] = "`{$col}` = :{$col}";
                $params[":{$col}"] = $val;
            }
        }
        if (!empty($sets)) {
            $stmt = $pdo->prepare('UPDATE `patients` SET ' . implode(', ', $sets) . ' WHERE `id` = :pid');
            $stmt->execute($params);
        }
    } catch (Throwable $e) {
        // Non-fatal
    }
}

if ($method === 'GET') {
    $hospitalId = $_GET['hospitalId'] ?? null;
    $patientId = $_GET['patientId'] ?? null;
    $apptId = $_GET['id'] ?? null;

    if ($apptId) {
        $stmt = $pdo->prepare('SELECT * FROM `appointments` WHERE `id` = :id LIMIT 1');
        $stmt->execute([':id' => $apptId]);
        $row = $stmt->fetch();
        if (!$row) {
            jsonResponse(['success' => false, 'error' => 'Appointment not found'], 404);
        }
        jsonResponse(['success' => true, 'appointment' => formatAppointmentRow($row)]);
    }

    $where = [];
    $params = [];
    if ($hospitalId !== null && $hospitalId !== '') {
        $where[] = '(`hospital_id` = :hid OR `hospital_id` IS NULL)';
        $params[':hid'] = $hospitalId;
    }
    if ($patientId !== null && $patientId !== '') {
        $where[] = '`patient_id` = :pid';
        $params[':pid'] = $patientId;
    }

    $sql = 'SELECT * FROM `appointments`';
    if (!empty($where)) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY `appointment_date` ASC, `appointment_time` ASC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // Sync any newly due notifications at read time so clients stay up to date
    syncDueAppointmentNotifications($pdo, $hospitalId);

    jsonResponse([
        'success' => true,
        'appointments' => array_map('formatAppointmentRow', $rows),
    ]);
}

if ($method === 'POST') {
    $input = getJsonInput();
    $patientId = trim((string)($input['patientId'] ?? ''));
    $appointmentDate = trim((string)($input['appointmentDate'] ?? ''));
    $appointmentTime = substr(trim((string)($input['appointmentTime'] ?? '')), 0, 5);

    if ($patientId === '' || $appointmentDate === '' || $appointmentTime === '') {
        jsonResponse(['success' => false, 'error' => 'patientId, appointmentDate, and appointmentTime are required'], 400);
    }

    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $appointmentDate) || !preg_match('/^\d{2}:\d{2}$/', $appointmentTime)) {
        jsonResponse(['success' => false, 'error' => 'Invalid appointmentDate (YYYY-MM-DD) or appointmentTime (HH:mm)'], 400);
    }

    $status = (string)($input['status'] ?? 'Scheduled');
    if (!in_array($status, ALLOWED_APPOINTMENT_STATUSES, true)) {
        $status = 'Scheduled';
    }

    $timezone = trim((string)($input['timezone'] ?? 'Asia/Kolkata (IST, UTC+05:30)'));
    $scheduledAtUtc = computeUtcDatetimeString($appointmentDate, $appointmentTime, $timezone);
    $apptId = trim((string)($input['id'] ?? ('APT-' . time() . '-' . rand(100, 999))));
    $actor = trim((string)($input['createdBy'] ?? $input['updatedBy'] ?? 'Front Desk Staff'));

    $stmt = $pdo->prepare("
        INSERT INTO `appointments`
        (`id`, `hospital_id`, `patient_id`, `patient_number`, `patient_name`, `phone`, `department`, `doctor`,
         `appointment_date`, `appointment_time`, `timezone`, `scheduled_at_utc`, `status`, `priority`,
         `symptoms`, `notes`, `previous_schedule_json`, `reschedule_count`, `created_by`, `updated_by`)
        VALUES
        (:id, :hid, :pid, :pnum, :pname, :phone, :dept, :doc,
         :adate, :atime, :tz, :sutc, :status, :prio,
         :symp, :notes, :prev, 0, :cby, :uby)
        ON DUPLICATE KEY UPDATE
          `department` = VALUES(`department`),
          `doctor` = VALUES(`doctor`),
          `appointment_date` = VALUES(`appointment_date`),
          `appointment_time` = VALUES(`appointment_time`),
          `timezone` = VALUES(`timezone`),
          `scheduled_at_utc` = VALUES(`scheduled_at_utc`),
          `status` = VALUES(`status`),
          `priority` = VALUES(`priority`),
          `symptoms` = VALUES(`symptoms`),
          `notes` = VALUES(`notes`),
          `updated_by` = VALUES(`updated_by`)
    ");

    $stmt->execute([
        ':id' => $apptId,
        ':hid' => !empty($input['hospitalId']) ? trim((string)$input['hospitalId']) : null,
        ':pid' => $patientId,
        ':pnum' => trim((string)($input['patientNumber'] ?? $patientId)),
        ':pname' => trim((string)($input['patientName'] ?? 'Patient')),
        ':phone' => trim((string)($input['phone'] ?? '')),
        ':dept' => trim((string)($input['department'] ?? 'General Medicine')),
        ':doc' => trim((string)($input['doctor'] ?? '')),
        ':adate' => $appointmentDate,
        ':atime' => $appointmentTime,
        ':tz' => $timezone,
        ':sutc' => $scheduledAtUtc,
        ':status' => $status,
        ':prio' => $input['priority'] ?? 'Normal',
        ':symp' => json_encode($input['symptoms'] ?? []),
        ':notes' => trim((string)($input['notes'] ?? '')),
        ':prev' => json_encode($input['previousScheduleHistory'] ?? []),
        ':cby' => $actor,
        ':uby' => $actor,
    ]);

    $stmtFetch = $pdo->prepare('SELECT * FROM `appointments` WHERE `id` = :id LIMIT 1');
    $stmtFetch->execute([':id' => $apptId]);
    $saved = $stmtFetch->fetch();

    if ($saved) {
        syncLinkedPatientAppointment($pdo, $saved);
        writeAppointmentAudit(
            $pdo,
            $actor,
            'Scheduled Appointment',
            $patientId,
            $saved['patient_name'],
            "Booked appointment {$apptId} for {$appointmentDate} at {$appointmentTime} ({$timezone}) with {$saved['doctor']}."
        );
        syncDueAppointmentNotifications($pdo, $saved['hospital_id'] ?? null);
    }

    jsonResponse([
        'success' => true,
        'appointment' => $saved ? formatAppointmentRow($saved) : null,
    ], 201);
}

if ($method === 'PUT') {
    $input = getJsonInput();
    $apptId = trim((string)($_GET['id'] ?? $input['id'] ?? ''));
    if ($apptId === '') {
        jsonResponse(['success' => false, 'error' => 'Appointment ID is required'], 400);
    }

    $stmtExisting = $pdo->prepare('SELECT * FROM `appointments` WHERE `id` = :id LIMIT 1');
    $stmtExisting->execute([':id' => $apptId]);
    $existing = $stmtExisting->fetch();
    if (!$existing) {
        jsonResponse(['success' => false, 'error' => 'Appointment not found'], 404);
    }

    $newDate = array_key_exists('appointmentDate', $input) ? trim((string)$input['appointmentDate']) : $existing['appointment_date'];
    $newTime = array_key_exists('appointmentTime', $input) ? substr(trim((string)$input['appointmentTime']), 0, 5) : $existing['appointment_time'];
    $newTz = array_key_exists('timezone', $input) ? trim((string)$input['timezone']) : $existing['timezone'];
    $newDoctor = array_key_exists('doctor', $input) ? trim((string)$input['doctor']) : $existing['doctor'];
    $newDept = array_key_exists('department', $input) ? trim((string)$input['department']) : $existing['department'];
    $newStatus = array_key_exists('status', $input) ? trim((string)$input['status']) : $existing['status'];
    $newPriority = array_key_exists('priority', $input) ? trim((string)$input['priority']) : $existing['priority'];
    $newNotes = array_key_exists('notes', $input) ? trim((string)$input['notes']) : ($existing['notes'] ?? '');
    $newSymptoms = array_key_exists('symptoms', $input) ? json_encode($input['symptoms']) : $existing['symptoms'];
    $actor = trim((string)($input['updatedBy'] ?? 'Front Desk Staff'));

    if (!in_array($newStatus, ALLOWED_APPOINTMENT_STATUSES, true)) {
        $newStatus = $existing['status'];
    }

    $scheduleChanged =
        $newDate !== $existing['appointment_date'] ||
        $newTime !== $existing['appointment_time'] ||
        $newDoctor !== $existing['doctor'] ||
        $newDept !== $existing['department'] ||
        $newStatus !== $existing['status'];

    $history = json_decode($existing['previous_schedule_json'] ?? '[]', true);
    if (!is_array($history)) $history = [];

    $rescheduleCount = (int)($existing['reschedule_count'] ?? 0);
    $notifGeneratedAt = $existing['notification_generated_at'];

    if ($scheduleChanged) {
        $history[] = [
            'changedAt' => gmdate('Y-m-d\TH:i:s\Z'),
            'changedBy' => $actor,
            'previousDate' => $existing['appointment_date'],
            'previousTime' => $existing['appointment_time'],
            'previousDoctor' => $existing['doctor'],
            'previousDepartment' => $existing['department'],
            'previousStatus' => $existing['status'],
            'reason' => trim((string)($input['changeReason'] ?? 'Appointment updated')),
        ];
    }

    if ($newDate !== $existing['appointment_date'] || $newTime !== $existing['appointment_time']) {
        $rescheduleCount++;
        $notifGeneratedAt = null;
    }

    // When rescheduled or moved to Cancelled/No Show/Checked In/Completed, resolve previous due bell alerts cleanly
    if (
        $newDate !== $existing['appointment_date'] ||
        $newTime !== $existing['appointment_time'] ||
        in_array($newStatus, ['Checked In', 'In Consultation', 'Completed', 'Cancelled', 'No Show'], true)
    ) {
        try {
            $stmtReadOld = $pdo->prepare("UPDATE `notifications` SET `is_read` = 1 WHERE `appointment_id` = :aid AND `dedupe_key` LIKE 'APPT_DUE::%'");
            $stmtReadOld->execute([':aid' => $apptId]);
        } catch (Throwable $e) {
            // Non-fatal
        }
    }

    $scheduledAtUtc = computeUtcDatetimeString($newDate, $newTime, $newTz);

    $stmtUpd = $pdo->prepare("
        UPDATE `appointments`
        SET `department` = :dept,
            `doctor` = :doc,
            `appointment_date` = :adate,
            `appointment_time` = :atime,
            `timezone` = :tz,
            `scheduled_at_utc` = :sutc,
            `status` = :status,
            `priority` = :prio,
            `symptoms` = :symp,
            `notes` = :notes,
            `previous_schedule_json` = :prev,
            `reschedule_count` = :rcount,
            `notification_generated_at` = :ngen,
            `updated_by` = :uby
        WHERE `id` = :id
    ");

    $stmtUpd->execute([
        ':dept' => $newDept,
        ':doc' => $newDoctor,
        ':adate' => $newDate,
        ':atime' => $newTime,
        ':tz' => $newTz,
        ':sutc' => $scheduledAtUtc,
        ':status' => $newStatus,
        ':prio' => $newPriority,
        ':symp' => $newSymptoms,
        ':notes' => $newNotes,
        ':prev' => json_encode($history),
        ':rcount' => $rescheduleCount,
        ':ngen' => $notifGeneratedAt,
        ':uby' => $actor,
        ':id' => $apptId,
    ]);

    $stmtFetch = $pdo->prepare('SELECT * FROM `appointments` WHERE `id` = :id LIMIT 1');
    $stmtFetch->execute([':id' => $apptId]);
    $updated = $stmtFetch->fetch();

    if ($updated) {
        syncLinkedPatientAppointment($pdo, $updated);
        writeAppointmentAudit(
            $pdo,
            $actor,
            'Updated Appointment',
            $updated['patient_id'],
            $updated['patient_name'],
            "Updated appointment {$apptId}: {$existing['appointment_date']} {$existing['appointment_time']} ({$existing['status']}) -> {$newDate} {$newTime} ({$newStatus})."
        );
        syncDueAppointmentNotifications($pdo, $updated['hospital_id'] ?? null);
    }

    jsonResponse([
        'success' => true,
        'appointment' => $updated ? formatAppointmentRow($updated) : null,
    ]);
}
