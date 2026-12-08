-- =========================================================================
-- NexeraWe EMR — Patient Address & Emergency Contact Persistence Migration
-- Idempotent migration for existing MySQL 8+ / MariaDB 10.4+ databases.
-- Safely adds missing columns on `patients` without affecting existing rows.
-- =========================================================================

-- 1. Ensure `address` column exists on `patients`
SET @pat_addr_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'address'
);
SET @sql_add_pat_addr := IF(
  @pat_addr_col = 0,
  'ALTER TABLE `patients` ADD COLUMN `address` TEXT NULL AFTER `blood_group`',
  'SELECT 1'
);
PREPARE stmt_pat_addr FROM @sql_add_pat_addr;
EXECUTE stmt_pat_addr;
DEALLOCATE PREPARE stmt_pat_addr;

-- 2. Ensure `emergency_contact` column exists on `patients`
SET @pat_ec_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'emergency_contact'
);
SET @sql_add_pat_ec := IF(
  @pat_ec_col = 0,
  'ALTER TABLE `patients` ADD COLUMN `emergency_contact` VARCHAR(100) NULL AFTER `address`',
  'SELECT 1'
);
PREPARE stmt_pat_ec FROM @sql_add_pat_ec;
EXECUTE stmt_pat_ec;
DEALLOCATE PREPARE stmt_pat_ec;

-- 3. Ensure `patient_number` column exists on `patients`
SET @pat_num_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'patient_number'
);
SET @sql_add_pat_num := IF(
  @pat_num_col = 0,
  'ALTER TABLE `patients` ADD COLUMN `patient_number` VARCHAR(50) NULL AFTER `id`',
  'SELECT 1'
);
PREPARE stmt_pat_num FROM @sql_add_pat_num;
EXECUTE stmt_pat_num;
DEALLOCATE PREPARE stmt_pat_num;

-- 4. Ensure `hospital_id` column exists on `patients`
SET @pat_hosp_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'hospital_id'
);
SET @sql_add_pat_hosp := IF(
  @pat_hosp_col = 0,
  'ALTER TABLE `patients` ADD COLUMN `hospital_id` VARCHAR(50) NULL AFTER `registered_by`, ADD INDEX `idx_patients_hospital` (`hospital_id`)',
  'SELECT 1'
);
PREPARE stmt_pat_hosp FROM @sql_add_pat_hosp;
EXECUTE stmt_pat_hosp;
DEALLOCATE PREPARE stmt_pat_hosp;
