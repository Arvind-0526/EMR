<?php
/**
 * NexeraWe EMR — Shared Appointment & Notification Backend Helpers
 * Ensures schema safety, hospital-timezone UTC conversion, and atomic notification sync.
 */

function resolvePhpTimezoneName(?string $rawTimezone): string {
    $raw = trim((string)($rawTimezone ?: 'Asia/Kolkata (IST, UTC+05:30)'));
    if ($raw === '') return 'Asia/Kolkata';

    try {
        new DateTimeZone($raw);
        return $raw;
    } catch (Throwable $e) {
        // Extract leading token before space or parenthesis
    }

    $parts = preg_split('/[\s(]+/', $raw);
    $leading = trim((string)($parts[0] ?? ''));
    if ($leading !== '') {
        try {
            new DateTimeZone($leading);
            return $leading;
        } catch (Throwable $e) {
            // Fall through to alias map
        }
    }

    $aliases = [
        'ist' => 'Asia/Kolkata',
        'utc' => 'UTC',
        'gmt' => 'UTC',
        'est' => 'America/New_York',
        'edt' => 'America/New_York',
        'pst' => 'America/Los_Angeles',
        'pdt' => 'America/Los_Angeles',
        'cst' => 'America/Chicago',
        'cdt' => 'America/Chicago',
        'gst' => 'Asia/Dubai',
        'sgt' => 'Asia/Singapore',
        'jst' => 'Asia/Tokyo',
        'aest' => 'Australia/Sydney',
        'aedt' => 'Australia/Sydney',
    ];
    $lower = strtolower($raw);
    foreach ($aliases as $key => $iana) {
        if (strpos($lower, $key) !== false) {
            return $iana;
        }
    }
    return 'Asia/Kolkata';
}

function computeUtcDatetimeString(string $dateStr, string $timeStr, ?string $rawTimezone): string {
    $iana = resolvePhpTimezoneName($rawTimezone);
    $cleanTime = substr(trim($timeStr), 0, 5);
    if (!preg_match('/^\d{2}:\d{2}$/', $cleanTime)) {
        $cleanTime = '09:00';
    }
    try {
        $dt = new DateTimeImmutable(trim($dateStr) . ' ' . $cleanTime . ':00', new DateTimeZone($iana));
        return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    } catch (Throwable $e) {
        return gmdate('Y-m-d H:i:s');
    }
}

function formatTime12hPhp(?string $timeStr): string {
    $t = trim((string)$timeStr);
    if (!preg_match('/^(\d{1,2}):(\d{2})/', $t, $m)) return $t;
    $h = (int)$m[1];
    $min = $m[2];
    $suffix = $h >= 12 ? 'PM' : 'AM';
    $h12 = $h % 12;
    if ($h12 === 0) $h12 = 12;
    return "{$h12}:{$min} {$suffix}";
}

function ensureAppointmentsAndNotificationsSchema(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;

    try {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `appointments` (
              `id` VARCHAR(64) PRIMARY KEY,
              `hospital_id` VARCHAR(50) NULL,
              `patient_id` VARCHAR(50) NOT NULL,
              `patient_number` VARCHAR(50) NULL,
              `patient_name` VARCHAR(150) NOT NULL,
              `phone` VARCHAR(30) DEFAULT '',
              `department` VARCHAR(100) NOT NULL,
              `doctor` VARCHAR(100) NOT NULL,
              `appointment_date` DATE NOT NULL,
              `appointment_time` VARCHAR(20) NOT NULL,
              `timezone` VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata (IST, UTC+05:30)',
              `scheduled_at_utc` DATETIME NOT NULL,
              `status` ENUM('Scheduled', 'Checked In', 'In Consultation', 'Completed', 'Cancelled', 'No Show') NOT NULL DEFAULT 'Scheduled',
              `priority` ENUM('Normal', 'Priority', 'Urgent') NOT NULL DEFAULT 'Normal',
              `symptoms` TEXT NULL,
              `notes` TEXT NULL,
              `previous_schedule_json` JSON NULL,
              `reschedule_count` INT NOT NULL DEFAULT 0,
              `notification_generated_at` DATETIME NULL,
              `created_by` VARCHAR(150) DEFAULT 'Front Desk Staff',
              `updated_by` VARCHAR(150) DEFAULT 'Front Desk Staff',
              `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
              `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              INDEX `idx_appt_hospital_dt` (`hospital_id`, `appointment_date`, `appointment_time`),
              INDEX `idx_appt_patient` (`patient_id`),
              INDEX `idx_appt_due_lookup` (`status`, `scheduled_at_utc`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $patCols = getTableColumns($pdo, 'patients', true);
        if (!empty($patCols)) {
            if (!in_array('appointment_id', $patCols, true)) {
                $pdo->exec("ALTER TABLE `patients` ADD COLUMN `appointment_id` VARCHAR(64) NULL AFTER `appointment_type`");
            }
            if (!in_array('appointment_status', $patCols, true)) {
                $pdo->exec("ALTER TABLE `patients` ADD COLUMN `appointment_status` VARCHAR(30) NULL AFTER `appointment_time`");
            }
            if (!in_array('appointment_timezone', $patCols, true)) {
                $pdo->exec("ALTER TABLE `patients` ADD COLUMN `appointment_timezone` VARCHAR(100) NULL AFTER `appointment_status`");
            }
        }

        $notifCols = getTableColumns($pdo, 'notifications', true);
        if (!empty($notifCols)) {
            if (!in_array('hospital_id', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `hospital_id` VARCHAR(50) NULL AFTER `id`");
            }
            if (!in_array('appointment_id', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `appointment_id` VARCHAR(64) NULL AFTER `link_patient_id`");
            }
            if (!in_array('patient_number', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `patient_number` VARCHAR(50) NULL AFTER `appointment_id`");
            }
            if (!in_array('appointment_date', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `appointment_date` DATE NULL AFTER `patient_number`");
            }
            if (!in_array('appointment_time', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `appointment_time` VARCHAR(20) NULL AFTER `appointment_date`");
            }
            if (!in_array('appointment_details', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `appointment_details` TEXT NULL AFTER `appointment_time`");
            }
            if (!in_array('target_role', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `target_role` VARCHAR(50) NULL AFTER `appointment_details`");
            }
            if (!in_array('dedupe_key', $notifCols, true)) {
                $pdo->exec("ALTER TABLE `notifications` ADD COLUMN `dedupe_key` VARCHAR(160) NULL AFTER `target_role`, ADD UNIQUE INDEX `idx_notifications_dedupe` (`dedupe_key`)");
            }
        }
        getTableColumns($pdo, 'patients', true);
        getTableColumns($pdo, 'notifications', true);
    } catch (Throwable $e) {
        // Non-fatal if DB user lacks DDL privileges
    }
}

function formatAppointmentRow(array $row): array {
    $utcIso = '';
    if (!empty($row['scheduled_at_utc'])) {
        $utcIso = str_replace(' ', 'T', trim((string)$row['scheduled_at_utc'])) . 'Z';
    }
    return [
        'id' => (string)$row['id'],
        'hospitalId' => $row['hospital_id'] ?? null,
        'patientId' => (string)$row['patient_id'],
        'patientNumber' => (string)($row['patient_number'] ?? $row['patient_id']),
        'patientName' => (string)$row['patient_name'],
        'phone' => (string)($row['phone'] ?? ''),
        'department' => (string)$row['department'],
        'doctor' => (string)$row['doctor'],
        'appointmentDate' => (string)$row['appointment_date'],
        'appointmentTime' => (string)$row['appointment_time'],
        'timezone' => (string)($row['timezone'] ?? 'Asia/Kolkata (IST, UTC+05:30)'),
        'scheduledAtUtc' => $utcIso,
        'status' => (string)$row['status'],
        'priority' => (string)($row['priority'] ?? 'Normal'),
        'symptoms' => json_decode($row['symptoms'] ?? '[]', true) ?: [],
        'notes' => (string)($row['notes'] ?? ''),
        'previousScheduleHistory' => json_decode($row['previous_schedule_json'] ?? '[]', true) ?: [],
        'rescheduleCount' => (int)($row['reschedule_count'] ?? 0),
        'notificationGeneratedAt' => $row['notification_generated_at'] ?? null,
        'createdAt' => (string)($row['created_at'] ?? ''),
        'createdBy' => (string)($row['created_by'] ?? 'Front Desk Staff'),
        'updatedAt' => (string)($row['updated_at'] ?? ''),
        'updatedBy' => (string)($row['updated_by'] ?? ''),
    ];
}

function formatNotificationRow(array $row): array {
    $createdAt = (string)($row['created_at'] ?? '');
    $tsMs = $createdAt ? (strtotime($createdAt . ' UTC') ?: time()) * 1000 : time() * 1000;
    return [
        'id' => (string)$row['id'],
        'hospitalId' => $row['hospital_id'] ?? null,
        'time' => $createdAt ? date('h:i A', strtotime($createdAt)) : date('h:i A'),
        'title' => (string)$row['title'],
        'message' => (string)$row['message'],
        'type' => (string)($row['type'] ?? 'info'),
        'read' => (bool)((int)($row['is_read'] ?? 0)),
        'linkPatientId' => $row['link_patient_id'] ?? null,
        'appointmentId' => $row['appointment_id'] ?? null,
        'patientNumber' => $row['patient_number'] ?? null,
        'appointmentDate' => $row['appointment_date'] ?? null,
        'appointmentTime' => $row['appointment_time'] ?? null,
        'appointmentDetails' => $row['appointment_details'] ?? null,
        'targetRole' => $row['target_role'] ?? 'All',
        'dedupeKey' => $row['dedupe_key'] ?? null,
        'createdAtMs' => $tsMs,
    ];
}

/**
 * Generates notifications on the server for any Scheduled appointment whose scheduled UTC
 * timestamp has arrived, using UNIQUE dedupe_key so concurrent staff sessions never duplicate.
 */
function syncDueAppointmentNotifications(PDO $pdo, ?string $hospitalId = null): void {
    try {
        $sql = "SELECT * FROM `appointments` WHERE `status` = 'Scheduled' AND `scheduled_at_utc` <= UTC_TIMESTAMP()";
        $params = [];
        if ($hospitalId !== null && $hospitalId !== '') {
            $sql .= " AND (`hospital_id` = :hid OR `hospital_id` IS NULL)";
            $params[':hid'] = $hospitalId;
        }
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $dueRows = $stmt->fetchAll();

        if (empty($dueRows)) return;

        $insStmt = $pdo->prepare("
            INSERT IGNORE INTO `notifications`
            (`hospital_id`, `title`, `message`, `type`, `is_read`, `link_patient_id`, `appointment_id`, `patient_number`, `appointment_date`, `appointment_time`, `appointment_details`, `target_role`, `dedupe_key`, `created_at`)
            VALUES
            (:hid, :title, :msg, 'urgent', 0, :pid, :aid, :pnum, :adate, :atime, :adetails, 'Front Desk', :dkey, UTC_TIMESTAMP())
        ");
        $markStmt = $pdo->prepare("
            UPDATE `appointments`
            SET `notification_generated_at` = COALESCE(`notification_generated_at`, UTC_TIMESTAMP())
            WHERE `id` = :aid
        ");

        foreach ($dueRows as $appt) {
            $dedupeKey = 'APPT_DUE::' . $appt['id'] . '::' . $appt['appointment_date'] . '::' . $appt['appointment_time'];
            $pNum = $appt['patient_number'] ?: $appt['patient_id'];
            $time12h = formatTime12hPhp($appt['appointment_time']);
            $details = trim("{$appt['doctor']} ({$appt['department']}) · Priority: {$appt['priority']}");
            $message = "{$appt['patient_name']} (ID: {$pNum}) has a scheduled appointment at {$time12h} on {$appt['appointment_date']} — {$details}.";

            $insStmt->execute([
                ':hid' => $appt['hospital_id'] ?? null,
                ':title' => 'Appointment Time Arrived',
                ':msg' => $message,
                ':pid' => $appt['patient_id'],
                ':aid' => $appt['id'],
                ':pnum' => $pNum,
                ':adate' => $appt['appointment_date'],
                ':atime' => $appt['appointment_time'],
                ':adetails' => $details,
                ':dkey' => $dedupeKey,
            ]);
            $markStmt->execute([':aid' => $appt['id']]);
        }
    } catch (Throwable $e) {
        // Non-fatal fallback
    }
}
