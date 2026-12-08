-- =========================================================================
-- NexeraWe EMR — Business Registration & Multi-Tenant Persistence Migration
-- Idempotent migration for existing Hostinger MySQL 8+ / MariaDB 10.4+ DBs
-- =========================================================================

-- 1. Ensure hospital_instances exists with admin_phone column
CREATE TABLE IF NOT EXISTS `hospital_instances` (
  `id` VARCHAR(50) PRIMARY KEY,
  `hospital_code` VARCHAR(50) NOT NULL UNIQUE,
  `hospital_name` VARCHAR(255) NOT NULL,
  `hospital_tagline` VARCHAR(255) DEFAULT '',
  `registration_number` VARCHAR(100) NOT NULL,
  `tax_number` VARCHAR(100) NOT NULL,
  `accreditations` TEXT,
  `address` VARCHAR(255) NOT NULL,
  `city` VARCHAR(100) NOT NULL,
  `state` VARCHAR(100) DEFAULT '',
  `postal_code` VARCHAR(30) DEFAULT '',
  `country` VARCHAR(100) NOT NULL DEFAULT 'India',
  `contact_phone` VARCHAR(50) NOT NULL,
  `emergency_phone` VARCHAR(50) DEFAULT '',
  `official_email` VARCHAR(254) NOT NULL DEFAULT '',
  `admin_name` VARCHAR(150) NOT NULL,
  `admin_username` VARCHAR(50) NOT NULL UNIQUE,
  `admin_email` VARCHAR(254) NOT NULL UNIQUE,
  `admin_phone` VARCHAR(50) DEFAULT '',
  `currency_code` VARCHAR(10) NOT NULL DEFAULT 'INR',
  `currency_symbol` VARCHAR(10) NOT NULL DEFAULT '₹',
  `timezone` VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata (IST, UTC+05:30)',
  `invoice_prefix` VARCHAR(30) NOT NULL DEFAULT 'INV-2026-',
  `consultation_grace_period_days` INT NOT NULL DEFAULT 7,
  `status` ENUM('ACTIVE', 'SUSPENDED', 'DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_hospitals_code` (`hospital_code`),
  INDEX `idx_hospitals_status` (`status`),
  INDEX `idx_hospitals_admin_email` (`admin_email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add admin_phone if table was created from an earlier schema version
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hospital_instances' AND COLUMN_NAME = 'admin_phone'
);
SET @sql_add_admin_phone := IF(
  @col_exists = 0,
  'ALTER TABLE `hospital_instances` ADD COLUMN `admin_phone` VARCHAR(50) DEFAULT '''' AFTER `admin_email`',
  'SELECT 1'
);
PREPARE stmt1 FROM @sql_add_admin_phone;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

-- 2. Ensure users.hospital_id column and index exist for strict tenant mapping
SET @user_hosp_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'hospital_id'
);
SET @sql_add_user_hosp := IF(
  @user_hosp_col = 0,
  'ALTER TABLE `users` ADD COLUMN `hospital_id` VARCHAR(50) NULL AFTER `id`, ADD INDEX `idx_users_hospital` (`hospital_id`)',
  'SELECT 1'
);
PREPARE stmt2 FROM @sql_add_user_hosp;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

-- 3. Persistent Super Admin Audit Logs table (cross-browser/device governance trail)
CREATE TABLE IF NOT EXISTS `super_admin_audit_logs` (
  `id` VARCHAR(64) PRIMARY KEY,
  `occurred_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `actor` VARCHAR(150) NOT NULL DEFAULT 'Global Super Admin',
  `action` VARCHAR(64) NOT NULL,
  `hospital_id` VARCHAR(50) NOT NULL,
  `hospital_name` VARCHAR(255) NOT NULL,
  `details` TEXT NOT NULL,
  `status` ENUM('SUCCESS', 'FAILED') NOT NULL DEFAULT 'SUCCESS',
  INDEX `idx_sa_audit_time` (`occurred_at`),
  INDEX `idx_sa_audit_hospital` (`hospital_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Ensure Admin & Business Manager roles exist in roles table
INSERT INTO `roles` (`name`, `display_name`, `description`, `is_system_role`, `is_active`) VALUES
('Admin', 'Business Admin', 'Primary hospital administrator provisioned by Super Admin', 1, 1),
('Business Manager', 'Business Manager', 'Delegated hospital operations manager with administrative privileges', 1, 1)
ON DUPLICATE KEY UPDATE `display_name` = VALUES(`display_name`);
