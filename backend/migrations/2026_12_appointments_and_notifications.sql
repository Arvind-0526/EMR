-- =========================================================================
-- NexeraWe EMR — Appointments & Synchronized Front Desk Notifications Migration
-- Idempotent migration for MySQL 8+ / MariaDB 10.4+.
-- Safely creates `appointments` table and adds missing columns to `patients`
-- and `notifications` without modifying or removing existing records.
-- =========================================================================

-- 1. Create `appointments` table for permanent appointment scheduling & audit history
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Extend `patients` with linked appointment metadata columns safely
SET @pat_appt_id_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'appointment_id'
);
SET @sql_add_pat_appt_id := IF(
  @pat_appt_id_col = 0,
  'ALTER TABLE `patients` ADD COLUMN `appointment_id` VARCHAR(64) NULL AFTER `appointment_type`',
  'SELECT 1'
);
PREPARE stmt_pat_appt_id FROM @sql_add_pat_appt_id;
EXECUTE stmt_pat_appt_id;
DEALLOCATE PREPARE stmt_pat_appt_id;

SET @pat_appt_status_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'appointment_status'
);
SET @sql_add_pat_appt_status := IF(
  @pat_appt_status_col = 0,
  'ALTER TABLE `patients` ADD COLUMN `appointment_status` VARCHAR(30) NULL AFTER `appointment_time`',
  'SELECT 1'
);
PREPARE stmt_pat_appt_status FROM @sql_add_pat_appt_status;
EXECUTE stmt_pat_appt_status;
DEALLOCATE PREPARE stmt_pat_appt_status;

SET @pat_appt_tz_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'appointment_timezone'
);
SET @sql_add_pat_appt_tz := IF(
  @pat_appt_tz_col = 0,
  'ALTER TABLE `patients` ADD COLUMN `appointment_timezone` VARCHAR(100) NULL AFTER `appointment_status`',
  'SELECT 1'
);
PREPARE stmt_pat_appt_tz FROM @sql_add_pat_appt_tz;
EXECUTE stmt_pat_appt_tz;
DEALLOCATE PREPARE stmt_pat_appt_tz;

-- 3. Extend `notifications` for multi-user synchronized Front Desk alerts & strict deduplication
SET @notif_hosp_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'hospital_id'
);
SET @sql_add_notif_hosp := IF(
  @notif_hosp_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `hospital_id` VARCHAR(50) NULL AFTER `id`, ADD INDEX `idx_notif_hospital` (`hospital_id`)',
  'SELECT 1'
);
PREPARE stmt_notif_hosp FROM @sql_add_notif_hosp;
EXECUTE stmt_notif_hosp;
DEALLOCATE PREPARE stmt_notif_hosp;

SET @notif_appt_id_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'appointment_id'
);
SET @sql_add_notif_appt_id := IF(
  @notif_appt_id_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `appointment_id` VARCHAR(64) NULL AFTER `link_patient_id`',
  'SELECT 1'
);
PREPARE stmt_notif_appt_id FROM @sql_add_notif_appt_id;
EXECUTE stmt_notif_appt_id;
DEALLOCATE PREPARE stmt_notif_appt_id;

SET @notif_pat_num_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'patient_number'
);
SET @sql_add_notif_pat_num := IF(
  @notif_pat_num_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `patient_number` VARCHAR(50) NULL AFTER `appointment_id`',
  'SELECT 1'
);
PREPARE stmt_notif_pat_num FROM @sql_add_notif_pat_num;
EXECUTE stmt_notif_pat_num;
DEALLOCATE PREPARE stmt_notif_pat_num;

SET @notif_appt_date_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'appointment_date'
);
SET @sql_add_notif_appt_date := IF(
  @notif_appt_date_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `appointment_date` DATE NULL AFTER `patient_number`',
  'SELECT 1'
);
PREPARE stmt_notif_appt_date FROM @sql_add_notif_appt_date;
EXECUTE stmt_notif_appt_date;
DEALLOCATE PREPARE stmt_notif_appt_date;

SET @notif_appt_time_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'appointment_time'
);
SET @sql_add_notif_appt_time := IF(
  @notif_appt_time_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `appointment_time` VARCHAR(20) NULL AFTER `appointment_date`',
  'SELECT 1'
);
PREPARE stmt_notif_appt_time FROM @sql_add_notif_appt_time;
EXECUTE stmt_notif_appt_time;
DEALLOCATE PREPARE stmt_notif_appt_time;

SET @notif_details_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'appointment_details'
);
SET @sql_add_notif_details := IF(
  @notif_details_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `appointment_details` TEXT NULL AFTER `appointment_time`',
  'SELECT 1'
);
PREPARE stmt_notif_details FROM @sql_add_notif_details;
EXECUTE stmt_notif_details;
DEALLOCATE PREPARE stmt_notif_details;

SET @notif_role_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'target_role'
);
SET @sql_add_notif_role := IF(
  @notif_role_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `target_role` VARCHAR(50) NULL AFTER `appointment_details`',
  'SELECT 1'
);
PREPARE stmt_notif_role FROM @sql_add_notif_role;
EXECUTE stmt_notif_role;
DEALLOCATE PREPARE stmt_notif_role;

SET @notif_dedupe_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'dedupe_key'
);
SET @sql_add_notif_dedupe := IF(
  @notif_dedupe_col = 0,
  'ALTER TABLE `notifications` ADD COLUMN `dedupe_key` VARCHAR(160) NULL AFTER `target_role`, ADD UNIQUE INDEX `idx_notifications_dedupe` (`dedupe_key`)',
  'SELECT 1'
);
PREPARE stmt_notif_dedupe FROM @sql_add_notif_dedupe;
EXECUTE stmt_notif_dedupe;
DEALLOCATE PREPARE stmt_notif_dedupe;
