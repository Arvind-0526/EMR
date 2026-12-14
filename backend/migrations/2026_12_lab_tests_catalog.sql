-- Dedicated Lab & Diagnostics Test Catalogue (separated from general services)
CREATE TABLE IF NOT EXISTS `lab_test_catalog` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `hospital_id` VARCHAR(50) NOT NULL DEFAULT 'HOSP-001',
  `test_code` VARCHAR(50) NOT NULL,
  `name` VARCHAR(180) NOT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'Blood',
  `sample_type` VARCHAR(120) NOT NULL DEFAULT 'Blood',
  `price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `currency_code` CHAR(3) NOT NULL DEFAULT 'INR',
  `turnaround_time` VARCHAR(60) NULL,
  `description` TEXT NULL,
  `default_parameters_json` MEDIUMTEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_hosp_lab_code` (`hospital_id`, `test_code`),
  INDEX `idx_lab_cat_hosp` (`hospital_id`, `is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
