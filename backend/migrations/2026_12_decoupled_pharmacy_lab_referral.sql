-- =========================================================================
-- NexeraWe EMR — Decoupled Pharmacy Status, Lab Loop & Specialist Referral
-- Idempotent migration for MySQL 8+ / MariaDB 10.4+.
-- =========================================================================

-- 1. Decoupled visit_status, pharmacy_status, active_visit_id, assigned_doctor_id on `patients`
SET @p_vs := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'visit_status');
SET @sql_p_vs := IF(@p_vs = 0, 'ALTER TABLE `patients` ADD COLUMN `visit_status` VARCHAR(50) NULL AFTER `status`', 'SELECT 1');
PREPARE s_d1 FROM @sql_p_vs; EXECUTE s_d1; DEALLOCATE PREPARE s_d1;

SET @p_ps := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'pharmacy_status');
SET @sql_p_ps := IF(@p_ps = 0, 'ALTER TABLE `patients` ADD COLUMN `pharmacy_status` VARCHAR(40) NOT NULL DEFAULT ''NONE'' AFTER `visit_status`', 'SELECT 1');
PREPARE s_d2 FROM @sql_p_ps; EXECUTE s_d2; DEALLOCATE PREPARE s_d2;

SET @p_vid := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'active_visit_id');
SET @sql_p_vid := IF(@p_vid = 0, 'ALTER TABLE `patients` ADD COLUMN `active_visit_id` VARCHAR(64) NULL AFTER `pharmacy_status`', 'SELECT 1');
PREPARE s_d3 FROM @sql_p_vid; EXECUTE s_d3; DEALLOCATE PREPARE s_d3;

SET @p_adoc := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'assigned_doctor_id');
SET @sql_p_adoc := IF(@p_adoc = 0, 'ALTER TABLE `patients` ADD COLUMN `assigned_doctor_id` VARCHAR(64) NULL AFTER `active_visit_id`', 'SELECT 1');
PREPARE s_d4 FROM @sql_p_adoc; EXECUTE s_d4; DEALLOCATE PREPARE s_d4;

-- 2. Lock flag on `prescriptions`
SET @rx_lock := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'is_locked');
SET @sql_rx_lock := IF(@rx_lock = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `is_locked` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`', 'SELECT 1');
PREPARE s_d5 FROM @sql_rx_lock; EXECUTE s_d5; DEALLOCATE PREPARE s_d5;

-- 3. Persistent `pharmacy_orders` table decoupled from clinical visit_status
CREATE TABLE IF NOT EXISTS `pharmacy_orders` (
  `id` VARCHAR(64) PRIMARY KEY,
  `hospital_id` VARCHAR(50) NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `visit_id` VARCHAR(64) NOT NULL,
  `consultation_id` INT NULL,
  `doctor_id` VARCHAR(64) NULL,
  `doctor_name` VARCHAR(150) NOT NULL DEFAULT '',
  `items_json` JSON NOT NULL,
  `pharmacy_note_json` JSON NULL,
  `pharmacy_status` ENUM('PHARMACY_PENDING', 'PHARMACY_READY', 'DISPENSED') NOT NULL DEFAULT 'PHARMACY_PENDING',
  `is_locked` TINYINT(1) NOT NULL DEFAULT 1,
  `sent_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `dispensed_at` DATETIME NULL,
  `dispensed_by` VARCHAR(150) NULL,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_pharm_order_visit` (`patient_id`, `visit_id`),
  INDEX `idx_pharm_order_status` (`pharmacy_status`),
  INDEX `idx_pharm_order_patient` (`patient_id`),
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
