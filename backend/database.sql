-- =========================================================================
-- NexeraWe EMR — Phase 1 Technical Specification Database Schema
-- Production Deployment · Single Clinic or Hospital
-- Database: MySQL 8+ / MariaDB 10.4+ (InnoDB, UTF-8 utf8mb4_unicode_ci)
-- =========================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------------------
-- 0. Super Admin Multi-Tenant Governance & Hospital Instances Registry
-- -------------------------------------------------------------------------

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
  `official_email` VARCHAR(254) NOT NULL,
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

-- -------------------------------------------------------------------------
-- 1. Identity, Roles & Permissions
-- -------------------------------------------------------------------------

-- 1.1 Users (Login identities)
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `hospital_id` VARCHAR(50) NULL,
  `employee_code` VARCHAR(50) NOT NULL UNIQUE,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `email` VARCHAR(254) NOT NULL UNIQUE,
  `phone` VARCHAR(30) DEFAULT '',
  `full_name` VARCHAR(150) NOT NULL,
  `role` VARCHAR(50) NOT NULL DEFAULT 'Admin',
  `department` VARCHAR(100) NOT NULL DEFAULT 'Executive Operations',
  `status` ENUM('active', 'invited', 'suspended', 'deactivated') NOT NULL DEFAULT 'active',
  `must_change_password` TINYINT(1) NOT NULL DEFAULT 0,
  `failed_login_count` INT NOT NULL DEFAULT 0,
  `locked_until` DATETIME NULL,
  `last_login_at` DATETIME NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  INDEX `idx_users_hospital` (`hospital_id`),
  INDEX `idx_users_username` (`username`),
  INDEX `idx_users_email` (`email`),
  INDEX `idx_users_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.2 Staff Profiles (Employment identity independent of login account)
CREATE TABLE IF NOT EXISTS `staff_profiles` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NOT NULL UNIQUE,
  `employee_code` VARCHAR(50) NOT NULL UNIQUE,
  `first_name` VARCHAR(80) NOT NULL,
  `last_name` VARCHAR(80) NOT NULL,
  `designation` VARCHAR(100) NOT NULL,
  `department_id` BIGINT NULL,
  `department_name` VARCHAR(100) NOT NULL,
  `role` VARCHAR(50) NOT NULL,
  `email` VARCHAR(254) NOT NULL,
  `phone` VARCHAR(30) DEFAULT '',
  `professional_registration_number` VARCHAR(100) NULL,
  `joining_date` DATE NOT NULL,
  `employment_status` ENUM('FULL_TIME', 'PART_TIME', 'VISITING', 'CONTRACT', 'INACTIVE') NOT NULL DEFAULT 'FULL_TIME',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.3 Roles
CREATE TABLE IF NOT EXISTS `roles` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(50) NOT NULL UNIQUE,
  `display_name` VARCHAR(100) NOT NULL,
  `description` TEXT NULL,
  `is_system_role` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.4 Permissions Catalogue
CREATE TABLE IF NOT EXISTS `permissions` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `permission_key` VARCHAR(80) NOT NULL UNIQUE,
  `module` VARCHAR(50) NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  INDEX `idx_perm_module` (`module`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.5 User Roles (Composite PK)
CREATE TABLE IF NOT EXISTS `user_roles` (
  `user_id` BIGINT NOT NULL,
  `role_id` BIGINT NOT NULL,
  `assigned_by` VARCHAR(100) DEFAULT 'System',
  `assigned_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `role_id`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.6 Role Permissions (Composite PK)
CREATE TABLE IF NOT EXISTS `role_permissions` (
  `role_id` BIGINT NOT NULL,
  `permission_id` BIGINT NOT NULL,
  PRIMARY KEY (`role_id`, `permission_id`),
  FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.7 Auth Sessions
CREATE TABLE IF NOT EXISTS `auth_sessions` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` BIGINT NOT NULL,
  `hospital_id` VARCHAR(50) NULL,
  `user_name` VARCHAR(150) NOT NULL DEFAULT '',
  `role` VARCHAR(50) NOT NULL DEFAULT 'Staff',
  `session_token_hash` VARCHAR(255) NOT NULL,
  `csrf_token_hash` CHAR(64) NOT NULL DEFAULT '',
  `ip_address` VARCHAR(45) NULL,
  `user_agent` TEXT NULL,
  `device_os` VARCHAR(80) NOT NULL DEFAULT 'Unknown OS',
  `browser` VARCHAR(80) NOT NULL DEFAULT 'Web Browser',
  `device_type` VARCHAR(40) NOT NULL DEFAULT 'PC / Desktop',
  `location_network` VARCHAR(100) NOT NULL DEFAULT 'Local Network',
  `status` ENUM('ACTIVE', 'LOGGED_OUT', 'REVOKED', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `last_activity_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `expires_at` DATETIME NOT NULL,
  `revoked_at` DATETIME NULL,
  `revoked_by` VARCHAR(150) NULL,
  INDEX `idx_session_user` (`user_id`),
  INDEX `idx_session_token_hash` (`session_token_hash`),
  INDEX `idx_session_status_activity` (`status`, `last_activity_at`),
  INDEX `idx_session_hospital_status` (`hospital_id`, `status`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 2. Master Operational Data & Services Catalogue
-- -------------------------------------------------------------------------

-- 2.1 Hospital Departments
CREATE TABLE IF NOT EXISTS `departments` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `code` VARCHAR(40) NOT NULL UNIQUE,
  `name` VARCHAR(100) NOT NULL,
  `description` TEXT NULL,
  `head_doctor_name` VARCHAR(120) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2.2 Service Categories
CREATE TABLE IF NOT EXISTS `service_categories` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `code` VARCHAR(50) NOT NULL UNIQUE,
  `name` VARCHAR(100) NOT NULL,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2.3 Services Master Catalogue
CREATE TABLE IF NOT EXISTS `services` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `service_code` VARCHAR(50) NOT NULL UNIQUE,
  `category_id` BIGINT NOT NULL,
  `category_code` VARCHAR(50) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `unit_label` VARCHAR(50) NOT NULL DEFAULT 'per service',
  `requires_order` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `current_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `currency_code` CHAR(3) NOT NULL DEFAULT 'INR',
  `created_by` VARCHAR(100) DEFAULT 'Admin',
  `updated_by` VARCHAR(100) DEFAULT 'Admin',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`category_id`) REFERENCES `service_categories`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2.3b Lab & Diagnostic Tests Master Catalogue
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

-- 2.4 Service Prices (Versioned Pricing Engine)
CREATE TABLE IF NOT EXISTS `service_prices` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `service_id` BIGINT NOT NULL,
  `service_code` VARCHAR(50) NOT NULL,
  `service_name` VARCHAR(150) NOT NULL,
  `price_amount` DECIMAL(12,2) NOT NULL,
  `currency_code` CHAR(3) NOT NULL DEFAULT 'INR',
  `effective_from` DATE NOT NULL,
  `effective_to` DATE NULL,
  `status` ENUM('Draft', 'Scheduled', 'Active', 'Superseded', 'Archived') NOT NULL DEFAULT 'Active',
  `created_by` VARCHAR(100) NOT NULL,
  `approved_by` VARCHAR(100) NULL,
  `change_reason` TEXT NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_prices_service` (`service_id`, `status`),
  FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2.5 Doctor Profiles
CREATE TABLE IF NOT EXISTS `doctor_profiles` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NOT NULL UNIQUE,
  `doctor_code` VARCHAR(50) NOT NULL UNIQUE,
  `name` VARCHAR(150) NOT NULL,
  `specialization` VARCHAR(150) NOT NULL,
  `department` VARCHAR(100) NOT NULL,
  `room` VARCHAR(50) NOT NULL,
  `phone` VARCHAR(30) DEFAULT '',
  `registration_number` VARCHAR(100) NOT NULL,
  `consultation_duration_minutes` INT NOT NULL DEFAULT 15,
  `is_accepting_patients` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('Available', 'In Consultation', 'Busy', 'Off Duty') NOT NULL DEFAULT 'Available',
  `consultation_service_id` BIGINT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2.6 Hospital Settings
CREATE TABLE IF NOT EXISTS `hospital_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `setting_key` VARCHAR(80) NOT NULL UNIQUE,
  `setting_value` JSON NOT NULL,
  `updated_by` VARCHAR(100) DEFAULT 'Admin',
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 3. Security, Login History & Audit Tables
-- -------------------------------------------------------------------------

-- 3.1 Login Events
CREATE TABLE IF NOT EXISTS `login_events` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `session_id` VARCHAR(64) NULL,
  `user_id` BIGINT NULL,
  `hospital_id` VARCHAR(50) NULL,
  `user_name` VARCHAR(100) NULL,
  `role` VARCHAR(50) NULL,
  `identifier_submitted` VARCHAR(150) NOT NULL,
  `event_type` ENUM('LOGIN_SUCCESS', 'LOGIN_FAILURE', 'LOGOUT', 'ACCOUNT_LOCKED', 'SESSION_REVOKED') NOT NULL,
  `occurred_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `ip_address` VARCHAR(45) NULL,
  `user_agent` TEXT NULL,
  `device_os` VARCHAR(80) NULL,
  `browser` VARCHAR(80) NULL,
  `device_type` VARCHAR(40) NULL,
  `location_network` VARCHAR(100) NULL,
  `failure_reason_code` VARCHAR(100) NULL,
  INDEX `idx_login_events_user` (`user_id`),
  INDEX `idx_login_events_session` (`session_id`),
  INDEX `idx_login_events_hospital` (`hospital_id`),
  INDEX `idx_login_events_time` (`occurred_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3.2 Audit Logs (Administrative & Medicolegal Action History)
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `actor_user_id` BIGINT NULL,
  `actor_name` VARCHAR(150) NOT NULL,
  `role` VARCHAR(50) NOT NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(50) NOT NULL DEFAULT 'System',
  `entity_id` VARCHAR(50) NULL,
  `details` TEXT NOT NULL,
  `before_data` JSON NULL,
  `after_data` JSON NULL,
  `reason` VARCHAR(255) NULL,
  `outcome` ENUM('SUCCESS', 'FAILURE', 'WARNING') NOT NULL DEFAULT 'SUCCESS',
  `occurred_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_audit_actor` (`actor_name`),
  INDEX `idx_audit_time` (`occurred_at`),
  INDEX `idx_audit_entity` (`entity_type`, `entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3.3 Password Reset Tokens
CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT NOT NULL,
  `token_hash` VARCHAR(255) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 4. Clinical & OPD Master Tables
-- -------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `patients` (
  `id` VARCHAR(50) PRIMARY KEY,
  `patient_number` VARCHAR(50) NULL,
  `hospital_id` VARCHAR(50) NULL,
  `token` VARCHAR(20) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(30) NOT NULL,
  `age` INT NOT NULL,
  `gender` ENUM('Male', 'Female', 'Other') NOT NULL,
  `dob` DATE NULL,
  `blood_group` VARCHAR(10) DEFAULT '',
  `address` TEXT NULL,
  `emergency_contact` VARCHAR(100) NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'REGISTERED',
  `visit_status` VARCHAR(50) NULL,
  `pharmacy_status` VARCHAR(40) NOT NULL DEFAULT 'NONE',
  `active_visit_id` VARCHAR(64) NULL,
  `assigned_doctor_id` VARCHAR(64) NULL,
  `priority` ENUM('Normal', 'Priority', 'Urgent') DEFAULT 'Normal',
  `appointment_type` ENUM('Walk-in', 'Appointment', 'Emergency') DEFAULT 'Walk-in',
  `appointment_id` VARCHAR(64) NULL,
  `appointment_date` DATE NULL,
  `appointment_time` VARCHAR(20) NULL,
  `appointment_status` VARCHAR(30) NULL,
  `appointment_timezone` VARCHAR(100) NULL,
  `symptoms` TEXT NULL,
  `department` VARCHAR(100) NOT NULL,
  `doctor` VARCHAR(100) NOT NULL,
  `registered_by` VARCHAR(100) DEFAULT 'Staff',
  `registered_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_patients_hospital` (`hospital_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS `vitals` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `patient_id` VARCHAR(50) NOT NULL,
  `height` DECIMAL(5,2) NULL,
  `weight` DECIMAL(5,2) NULL,
  `bmi` DECIMAL(5,2) NULL,
  `bp_systolic` INT NULL,
  `bp_diastolic` INT NULL,
  `pulse` INT NULL,
  `temperature` DECIMAL(4,1) NULL,
  `respiratory_rate` INT NULL,
  `spo2` INT NULL,
  `pain_score` INT NULL,
  `allergies` TEXT NULL,
  `current_medications` TEXT NULL,
  `medical_history` TEXT NULL,
  `nurse_notes` TEXT NULL,
  `recorded_by` VARCHAR(100) NOT NULL,
  `recorded_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `consultations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `consultation_uid` VARCHAR(64) NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `doctor_id` VARCHAR(64) NULL,
  `hospital_id` VARCHAR(50) NULL,
  `doctor_name` VARCHAR(100) NOT NULL,
  `chief_complaint` TEXT NULL,
  `history_of_present_illness` TEXT NULL,
  `clinical_examination` TEXT NULL,
  `doctor_notes` TEXT NULL,
  `treatment_plan` TEXT NULL,
  `general_advice` TEXT NULL,
  `consulted_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `next_route` VARCHAR(50) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  `outcome_type` VARCHAR(30) NULL,
  `pharmacy_note_json` JSON NULL,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  INDEX `idx_diag_patient` (`patient_id`),
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `prescriptions` (
  `id` VARCHAR(50) PRIMARY KEY,
  `consultation_id` INT NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `doctor_id` VARCHAR(64) NULL,
  `medicine` VARCHAR(200) NOT NULL,
  `medicine_code` VARCHAR(64) NULL,
  `generic_name` VARCHAR(200) NULL,
  `batch_number` VARCHAR(80) NULL,
  `expiry_date` VARCHAR(20) NULL,
  `unit_type` VARCHAR(50) NULL,
  `strength` VARCHAR(50) NOT NULL,
  `form` VARCHAR(50) NOT NULL,
  `dosage` VARCHAR(50) NOT NULL,
  `frequency` VARCHAR(50) NOT NULL,
  `duration` VARCHAR(50) NOT NULL,
  `quantity` VARCHAR(60) NULL,
  `prescribed_qty_num` DECIMAL(10,2) NULL,
  `buying_cost` DECIMAL(10,2) NULL,
  `retail_unit_price` DECIMAL(10,2) NULL,
  `quantity_manual_override` TINYINT(1) NOT NULL DEFAULT 0,
  `timing` VARCHAR(50) NOT NULL,
  `route` VARCHAR(50) NOT NULL,
  `instructions` TEXT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `status` ENUM('Draft', 'Pending', 'Preparing', 'Ready', 'Dispensed') DEFAULT 'Pending',
  `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
  `stock_deducted` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  INDEX `idx_fu_consult` (`consultation_id`),
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  INDEX `idx_dc_consult` (`consultation_id`),
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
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
  INDEX `idx_timeline_patient` (`patient_id`, `created_at`),
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lab_orders` (
  `id` VARCHAR(50) PRIMARY KEY,
  `consultation_id` INT NULL,
  `patient_id` VARCHAR(50) NOT NULL,
  `test_name` VARCHAR(200) NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `urgency` ENUM('Routine', 'Stat') DEFAULT 'Routine',
  `ordered_by` VARCHAR(100) NOT NULL,
  `ordered_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('Ordered', 'Sample Collected', 'Processing', 'Completed') DEFAULT 'Ordered',
  `sample_collected_at` DATETIME NULL,
  `completed_at` DATETIME NULL,
  `results_json` TEXT NULL,
  `technician_notes` TEXT NULL,
  FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `hospital_id` VARCHAR(50) NULL,
  `title` VARCHAR(150) NOT NULL,
  `message` TEXT NOT NULL,
  `type` ENUM('info', 'success', 'warning', 'urgent') DEFAULT 'info',
  `is_read` TINYINT(1) DEFAULT 0,
  `link_patient_id` VARCHAR(50) NULL,
  `appointment_id` VARCHAR(64) NULL,
  `patient_number` VARCHAR(50) NULL,
  `appointment_date` DATE NULL,
  `appointment_time` VARCHAR(20) NULL,
  `appointment_details` TEXT NULL,
  `target_role` VARCHAR(50) NULL,
  `dedupe_key` VARCHAR(160) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE INDEX `idx_notifications_dedupe` (`dedupe_key`),
  INDEX `idx_notif_hospital` (`hospital_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 5. INITIAL SEED DATA (Phase 1 Baseline)
-- -------------------------------------------------------------------------

-- 5.1 System Roles
INSERT INTO `roles` (`name`, `display_name`, `description`, `is_system_role`, `is_active`) VALUES
('Super Admin', 'Super Administrator', 'Full unrestricted platform and clinical governance privileges', 1, 1),
('Admin', 'Business Admin', 'Primary hospital administrator provisioned by Super Admin', 1, 1),
('Business Manager', 'Business Manager', 'Delegated hospital operations manager with administrative privileges', 1, 1),
('Hospital Admin', 'Hospital Administrator', 'Operational administration, staff management, and service pricing', 1, 1),
('Doctor', 'Consultant Physician', 'Clinical consultations, diagnoses, prescriptions, and lab orders', 1, 1),
('Nurse', 'Triage Nurse', 'Patient vitals intake, triage routing, and clinical assistance', 1, 1),
('Front Desk', 'Reception & Front Desk', 'Patient registration, appointment scheduling, and queue coordination', 1, 1),
('Pharmacy', 'Pharmacist', 'Prescription validation, dispensing, and stock management', 1, 1),
('Laboratory', 'Laboratory Technician', 'Specimen processing, diagnostic results, and report publishing', 1, 1),
('Billing', 'Billing Specialist', 'Invoicing, price check, and cashier operations', 1, 1)
ON DUPLICATE KEY UPDATE `display_name`=VALUES(`display_name`);

-- 5.2 Initial Service Categories
INSERT INTO `service_categories` (`code`, `name`, `description`, `is_active`) VALUES
('consultation', 'Doctor Consultations', 'Outpatient and specialist clinical evaluations', 1),
('laboratory', 'Diagnostic Pathology', 'Clinical lab tests, blood panels, and specimen diagnostics', 1),
('procedure', 'Clinical Procedures', 'Minor surgical procedures, dressings, and nursing care', 1),
('registration', 'Patient Registration & Cards', 'Hospital admission, intake card, and token processing', 1),
('radiology', 'Radiology & Imaging', 'X-rays, ultrasounds, and diagnostic scans', 1),
('other', 'General Services', 'Medical certificates, emergency charges, and ambulance', 1)
ON DUPLICATE KEY UPDATE `name`=VALUES(`name`);

-- 5.3 Global Platform Super Admin User (Credentials: superadmin / superadmin123)
INSERT INTO `users` (`employee_code`, `username`, `password_hash`, `email`, `phone`, `full_name`, `role`, `department`, `status`)
VALUES
('USR-SUPER-001', 'superadmin', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'superadmin@nexerawe.com', '+1 800 555 0199', 'Global Platform Super Admin', 'Super Admin', 'Global Platform Governance', 'active')
ON DUPLICATE KEY UPDATE `username`=VALUES(`username`), `status`='active';

SET FOREIGN_KEY_CHECKS = 1;
