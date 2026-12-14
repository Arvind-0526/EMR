-- Idempotent migration for Front Desk Consolidated Billing & Exit Check-Out tracking
-- Universal Loop Closure: FD -> Clinical Departments -> READY_FOR_CHECKOUT -> FD Check-Out (DISCHARGED)

SET @p_coa := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'checked_out_at'
);
SET @sql_p_coa := IF(@p_coa = 0, 'ALTER TABLE `patients` ADD COLUMN `checked_out_at` VARCHAR(40) NULL AFTER `registered_by`', 'SELECT 1');
PREPARE stmt_p_coa FROM @sql_p_coa;
EXECUTE stmt_p_coa;
DEALLOCATE PREPARE stmt_p_coa;

SET @p_bill := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'billing_json'
);
SET @sql_p_bill := IF(@p_bill = 0, 'ALTER TABLE `patients` ADD COLUMN `billing_json` MEDIUMTEXT NULL', 'SELECT 1');
PREPARE stmt_p_bill FROM @sql_p_bill;
EXECUTE stmt_p_bill;
DEALLOCATE PREPARE stmt_p_bill;
