-- =========================================================================
-- NexeraWe EMR — Pharmacy Stock Sync & Prescription Pricing Engine Migration
-- Idempotent migration for MySQL 8+ / MariaDB 10.4+.
-- Safely creates `pharmacy_inventory` and `inventory_import_logs`, and extends
-- `prescriptions` & `consultations` without modifying existing records.
-- =========================================================================

-- 1. Pharmacy Inventory (matched atomically by hospital_id + medicine_code + batch_number)
CREATE TABLE IF NOT EXISTS `pharmacy_inventory` (
  `id` VARCHAR(64) PRIMARY KEY,
  `hospital_id` VARCHAR(50) NOT NULL DEFAULT 'HOSP-001',
  `medicine_code` VARCHAR(64) NOT NULL,
  `medicine_name` VARCHAR(200) NOT NULL,
  `generic_name` VARCHAR(200) NOT NULL DEFAULT '',
  `category` VARCHAR(100) NOT NULL DEFAULT 'General',
  `unit_type` VARCHAR(50) NOT NULL DEFAULT 'tablets',
  `batch_number` VARCHAR(80) NOT NULL,
  `expiry_date` DATE NOT NULL,
  `available_stock` INT NOT NULL DEFAULT 0,
  `buying_cost` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `retail_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `snapshot_date` DATE NOT NULL,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_hosp_med_batch` (`hospital_id`, `medicine_code`, `batch_number`),
  INDEX `idx_pharm_inv_hosp_name` (`hospital_id`, `medicine_name`),
  INDEX `idx_pharm_inv_expiry` (`expiry_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Inventory Import Audit Logs
CREATE TABLE IF NOT EXISTS `inventory_import_logs` (
  `id` VARCHAR(64) PRIMARY KEY,
  `hospital_id` VARCHAR(50) NOT NULL DEFAULT 'HOSP-001',
  `uploaded_by` VARCHAR(150) NOT NULL,
  `imported_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `filename` VARCHAR(255) NOT NULL,
  `snapshot_date` DATE NOT NULL,
  `total_records` INT NOT NULL DEFAULT 0,
  `valid_records` INT NOT NULL DEFAULT 0,
  `warning_records` INT NOT NULL DEFAULT 0,
  INDEX `idx_inv_logs_hosp_time` (`hospital_id`, `imported_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Extend `consultations` with structured pharmacy_note_json
SET @c_pnote_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'consultations' AND COLUMN_NAME = 'pharmacy_note_json'
);
SET @sql_c_pnote := IF(@c_pnote_col = 0, 'ALTER TABLE `consultations` ADD COLUMN `pharmacy_note_json` JSON NULL AFTER `outcome_type`', 'SELECT 1');
PREPARE s_pn1 FROM @sql_c_pnote; EXECUTE s_pn1; DEALLOCATE PREPARE s_pn1;

-- 4. Extend `prescriptions` with inventory batch & pricing fields
SET @rx_mcode_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'medicine_code');
SET @sql_rx_mc := IF(@rx_mcode_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `medicine_code` VARCHAR(64) NULL AFTER `medicine`', 'SELECT 1');
PREPARE s_pn2 FROM @sql_rx_mc; EXECUTE s_pn2; DEALLOCATE PREPARE s_pn2;

SET @rx_gen_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'generic_name');
SET @sql_rx_gen := IF(@rx_gen_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `generic_name` VARCHAR(200) NULL AFTER `medicine_code`', 'SELECT 1');
PREPARE s_pn3 FROM @sql_rx_gen; EXECUTE s_pn3; DEALLOCATE PREPARE s_pn3;

SET @rx_batch_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'batch_number');
SET @sql_rx_batch := IF(@rx_batch_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `batch_number` VARCHAR(80) NULL AFTER `generic_name`', 'SELECT 1');
PREPARE s_pn4 FROM @sql_rx_batch; EXECUTE s_pn4; DEALLOCATE PREPARE s_pn4;

SET @rx_exp_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'expiry_date');
SET @sql_rx_exp := IF(@rx_exp_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `expiry_date` VARCHAR(20) NULL AFTER `batch_number`', 'SELECT 1');
PREPARE s_pn5 FROM @sql_rx_exp; EXECUTE s_pn5; DEALLOCATE PREPARE s_pn5;

SET @rx_unit_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'unit_type');
SET @sql_rx_unit := IF(@rx_unit_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `unit_type` VARCHAR(50) NULL AFTER `expiry_date`', 'SELECT 1');
PREPARE s_pn6 FROM @sql_rx_unit; EXECUTE s_pn6; DEALLOCATE PREPARE s_pn6;

SET @rx_qnum_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'prescribed_qty_num');
SET @sql_rx_qnum := IF(@rx_qnum_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `prescribed_qty_num` DECIMAL(10,2) NULL AFTER `quantity`', 'SELECT 1');
PREPARE s_pn7 FROM @sql_rx_qnum; EXECUTE s_pn7; DEALLOCATE PREPARE s_pn7;

SET @rx_buy_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'buying_cost');
SET @sql_rx_buy := IF(@rx_buy_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `buying_cost` DECIMAL(10,2) NULL AFTER `prescribed_qty_num`', 'SELECT 1');
PREPARE s_pn8 FROM @sql_rx_buy; EXECUTE s_pn8; DEALLOCATE PREPARE s_pn8;

SET @rx_ret_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'retail_unit_price');
SET @sql_rx_ret := IF(@rx_ret_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `retail_unit_price` DECIMAL(10,2) NULL AFTER `buying_cost`', 'SELECT 1');
PREPARE s_pn9 FROM @sql_rx_ret; EXECUTE s_pn9; DEALLOCATE PREPARE s_pn9;

SET @rx_sded_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prescriptions' AND COLUMN_NAME = 'stock_deducted');
SET @sql_rx_sded := IF(@rx_sded_col = 0, 'ALTER TABLE `prescriptions` ADD COLUMN `stock_deducted` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`', 'SELECT 1');
PREPARE s_pn10 FROM @sql_rx_sded; EXECUTE s_pn10; DEALLOCATE PREPARE s_pn10;
