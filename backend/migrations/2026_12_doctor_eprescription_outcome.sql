-- =========================================================================
-- NexeraWe EMR — Doctor e-Prescription, Favorites & Outcome/Closure Migration
-- Idempotent migration for MySQL 8+ / MariaDB 10.4+.
-- Safely adds missing columns & tables without modifying existing records.
-- =========================================================================

CREATE TABLE IF NOT EXISTS `diagnoses` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `consultation_id` INT NOT NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `code` VARCHAR(30) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `type` VARCHAR(40) NOT NULL DEFAULT 'Primary',
  `notes` TEXT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_diag_consult` (`consultation_id`),
  INDEX `idx_diag_patient` (`patient_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `timeline_events` (
  `id` VARCHAR(64) PRIMARY KEY,
  `patient_id` VARCHAR(50) NOT NULL,
  `time` VARCHAR(30) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `actor` VARCHAR(150) NOT NULL,
  `role` VARCHAR(50) NOT NULL,
  `stage` VARCHAR(50) NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_timeline_patient` (`patient_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @c_uid_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'consultations' AND COLUMN_NAME = 'consultation_uid'
);
SET @sql_c_uid := IF(@c_uid_col = 0, 'ALTER TABLE `consultations` ADD COLUMN `consultation_uid` VARCHAR(64) NULL AFTER `id`', 'SELECT 1');
PREPARE s1 FROM @sql_c_uid; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @c_doc_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'consultations' AND COLUMN_NAME = 'doctor_id'
);
SET @sql_c_doc := IF(@c_doc_col = 0, 'ALTER TABLE `consultations` ADD COLUMN `doctor_id` VARCHAR(64) NULL AFTER `patient_id`', 'SELECT 1');
PREPARE s2 FROM @sql_c_doc; EXECUTE s2; DEALLOCATE PREPARE s2;

SET @c_hosp_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'consultations' AND COLUMN_NAME = 'hospital_id'
);
SET @sql_c_hosp := IF(@c_hosp_col = 0, 'ALTER TABLE `consultations` ADD COLUMN `hospital_id` VARCHAR(50) NULL AFTER `doctor_id`', 'SELECT 1');
PREPARE s3 FROM @sql_c_hosp; EXECUTE s3; DEALLOCATE PREPARE s3;

SET @c_status_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'consultations' AND COLUMN_NAME = 'status'
);
SET @sql_c_status := IF(@c_status_col = 0, 'ALTER TABLE `consultations` ADD COLUMN `status` VARCHAR(20) NOT NULL DEFAULT ''DRAFT'' AFTER `next_route`', 'SELECT 1');
PREPARE s4 FROM @sql_c_status; EXECUTE s4; DEALLOCATE PREPARE s4;

SET @c_out_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'consultations' AND COLUMN_NAME = 'outcome_type'
);
SET @sql_c_out := IF(@c_out_col = 0, 'ALTER TABLE `consultations` ADD COLUMN `outcome_type` VARCHAR(30) NULL AFTER `status`', 'SELECT 1');
PREPARE s5 FROM @sql_c_out; EXECUTE s5; DEALLOCATE PREPARE s5;

SET @c_upd_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'consultations' AND COLUMN_NAME = 'updated_at'
);
SET @sql_c_upd := IF(@c_upd_col = 0, 'ALTER TABLE `consultations` ADD COLUMN `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER `outcome_type`', 'SELECT 1');
PREPARE s6 FROM @sql_c_upd; EXECUTE s6; DEALLOCATE PREPARE s6;

SET @rx_qty_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'quantity'
);
SET @sql_rx_qty := IF(@rx_qty_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `quantity` VARCHAR(60) NULL AFTER `duration`', 'SELECT 1');
PREPARE s7 FROM @sql_rx_qty; EXECUTE s7; DEALLOCATE PREPARE s7;

SET @rx_qman_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'quantity_manual_override'
);
SET @sql_rx_qman := IF(@rx_qman_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `quantity_manual_override` TINYINT(1) NOT NULL DEFAULT 0 AFTER `quantity`', 'SELECT 1');
PREPARE s8 FROM @sql_rx_qman; EXECUTE s8; DEALLOCATE PREPARE s8;

SET @rx_doc_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'doctor_id'
);
SET @sql_rx_doc := IF(@rx_doc_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `doctor_id` VARCHAR(64) NULL AFTER `patient_id`', 'SELECT 1');
PREPARE s9 FROM @sql_rx_doc; EXECUTE s9; DEALLOCATE PREPARE s9;

SET @rx_sort_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'sort_order'
);
SET @sql_rx_sort := IF(@rx_sort_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `sort_order` INT NOT NULL DEFAULT 0 AFTER `instructions`', 'SELECT 1');
PREPARE s10 FROM @sql_rx_sort; EXECUTE s10; DEALLOCATE PREPARE s10;

ALTER TABLE `prescriptions`
  MODIFY COLUMN `status` ENUM('Draft', 'Pending', 'Preparing', 'Ready', 'Dispensed') DEFAULT 'Pending';

CREATE TABLE IF NOT EXISTS `follow_ups` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `consultation_id` INT NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `doctor_id` VARCHAR(64) NULL,
  `scheduled_date` DATE NOT NULL,
  `scheduled_time` VARCHAR(30) DEFAULT '10:30 AM',
  `doctor` VARCHAR(150) NOT NULL,
  `reason` TEXT NULL,
  `instructions` TEXT NULL,
  `bring_check_note` TEXT NULL,
  `interval_label` VARCHAR(40) NULL,
  `timezone` VARCHAR(100) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_fu_patient` (`patient_id`),
  INDEX `idx_fu_consult` (`consultation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @fu_cid_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follow_ups' AND COLUMN_NAME = 'consultation_id');
SET @sql_fu_cid := IF(@fu_cid_col = 0, 'ALTER TABLE `follow_ups` ADD COLUMN `consultation_id` INT NULL AFTER `id`', 'SELECT 1');
PREPARE s11 FROM @sql_fu_cid; EXECUTE s11; DEALLOCATE PREPARE s11;

SET @fu_docid_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follow_ups' AND COLUMN_NAME = 'doctor_id');
SET @sql_fu_docid := IF(@fu_docid_col = 0, 'ALTER TABLE `follow_ups` ADD COLUMN `doctor_id` VARCHAR(64) NULL AFTER `patient_id`', 'SELECT 1');
PREPARE s12 FROM @sql_fu_docid; EXECUTE s12; DEALLOCATE PREPARE s12;

SET @fu_bring_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follow_ups' AND COLUMN_NAME = 'bring_check_note');
SET @sql_fu_bring := IF(@fu_bring_col = 0, 'ALTER TABLE `follow_ups` ADD COLUMN `bring_check_note` TEXT NULL AFTER `instructions`', 'SELECT 1');
PREPARE s13 FROM @sql_fu_bring; EXECUTE s13; DEALLOCATE PREPARE s13;

SET @fu_int_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follow_ups' AND COLUMN_NAME = 'interval_label');
SET @sql_fu_int := IF(@fu_int_col = 0, 'ALTER TABLE `follow_ups` ADD COLUMN `interval_label` VARCHAR(40) NULL AFTER `bring_check_note`', 'SELECT 1');
PREPARE s14 FROM @sql_fu_int; EXECUTE s14; DEALLOCATE PREPARE s14;

SET @fu_tz_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follow_ups' AND COLUMN_NAME = 'timezone');
SET @sql_fu_tz := IF(@fu_tz_col = 0, 'ALTER TABLE `follow_ups` ADD COLUMN `timezone` VARCHAR(100) NULL AFTER `interval_label`', 'SELECT 1');
PREPARE s15 FROM @sql_fu_tz; EXECUTE s15; DEALLOCATE PREPARE s15;

CREATE TABLE IF NOT EXISTS `discharges` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `consultation_id` INT NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `doctor_id` VARCHAR(64) NULL,
  `discharged_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `discharged_by` VARCHAR(150) NOT NULL,
  `discharge_condition` VARCHAR(60) NOT NULL,
  `outcome_status` VARCHAR(60) NULL,
  `discharge_advice` JSON NULL,
  `additional_instructions` TEXT NULL,
  `diet_advice` TEXT NULL,
  `emergency_instructions` TEXT NULL,
  INDEX `idx_dc_patient` (`patient_id`),
  INDEX `idx_dc_consult` (`consultation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @dc_cid_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'discharges' AND COLUMN_NAME = 'consultation_id');
SET @sql_dc_cid := IF(@dc_cid_col = 0, 'ALTER TABLE `discharges` ADD COLUMN `consultation_id` INT NULL AFTER `id`', 'SELECT 1');
PREPARE s16 FROM @sql_dc_cid; EXECUTE s16; DEALLOCATE PREPARE s16;

SET @dc_docid_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'discharges' AND COLUMN_NAME = 'doctor_id');
SET @sql_dc_docid := IF(@dc_docid_col = 0, 'ALTER TABLE `discharges` ADD COLUMN `doctor_id` VARCHAR(64) NULL AFTER `patient_id`', 'SELECT 1');
PREPARE s17 FROM @sql_dc_docid; EXECUTE s17; DEALLOCATE PREPARE s17;

SET @dc_out_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'discharges' AND COLUMN_NAME = 'outcome_status');
SET @sql_dc_out := IF(@dc_out_col = 0, 'ALTER TABLE `discharges` ADD COLUMN `outcome_status` VARCHAR(60) NULL AFTER `discharge_condition`', 'SELECT 1');
PREPARE s18 FROM @sql_dc_out; EXECUTE s18; DEALLOCATE PREPARE s18;

SET @dc_add_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'discharges' AND COLUMN_NAME = 'additional_instructions');
SET @sql_dc_add := IF(@dc_add_col = 0, 'ALTER TABLE `discharges` ADD COLUMN `additional_instructions` TEXT NULL AFTER `discharge_advice`', 'SELECT 1');
PREPARE s19 FROM @sql_dc_add; EXECUTE s19; DEALLOCATE PREPARE s19;

CREATE TABLE IF NOT EXISTS `referrals` (
  `id` VARCHAR(64) PRIMARY KEY,
  `hospital_id` VARCHAR(50) NULL,
  `consultation_id` INT NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `referring_doctor_id` VARCHAR(64) NULL,
  `referring_doctor` VARCHAR(150) NOT NULL,
  `department` VARCHAR(120) NOT NULL,
  `specialist_id` VARCHAR(64) NULL,
  `specialist_name` VARCHAR(150) NOT NULL DEFAULT '',
  `reasons_json` JSON NULL,
  `notes` TEXT NULL,
  `status` ENUM('Pending', 'Sent', 'Accepted', 'Completed') NOT NULL DEFAULT 'Sent',
  `referred_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_ref_patient` (`patient_id`),
  INDEX `idx_ref_consult` (`consultation_id`),
  INDEX `idx_ref_hospital` (`hospital_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `doctor_prescription_favorites` (
  `id` VARCHAR(64) PRIMARY KEY,
  `hospital_id` VARCHAR(50) NULL,
  `doctor_id` VARCHAR(64) NOT NULL,
  `doctor_name` VARCHAR(150) DEFAULT '',
  `name` VARCHAR(150) NOT NULL,
  `items_json` JSON NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_rx_fav_doctor` (`doctor_id`, `hospital_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
