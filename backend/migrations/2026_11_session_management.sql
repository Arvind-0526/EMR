-- =========================================================================
-- NexeraWe EMR — Login History & Active Session Management Migration
-- Extends existing `auth_sessions` and `login_events` tables safely.
-- Compatible with MySQL 8+ / MariaDB 10.4+ (Hostinger Shared Hosting).
-- =========================================================================

-- 1. Extend auth_sessions with full device, network, status, CSRF and revocation tracking
ALTER TABLE `auth_sessions`
  ADD COLUMN IF NOT EXISTS `hospital_id` VARCHAR(50) NULL AFTER `user_id`,
  ADD COLUMN IF NOT EXISTS `user_name` VARCHAR(150) NOT NULL DEFAULT '' AFTER `hospital_id`,
  ADD COLUMN IF NOT EXISTS `role` VARCHAR(50) NOT NULL DEFAULT 'Staff' AFTER `user_name`,
  ADD COLUMN IF NOT EXISTS `csrf_token_hash` CHAR(64) NOT NULL DEFAULT '' AFTER `session_token_hash`,
  ADD COLUMN IF NOT EXISTS `device_os` VARCHAR(80) NOT NULL DEFAULT 'Unknown OS' AFTER `user_agent`,
  ADD COLUMN IF NOT EXISTS `browser` VARCHAR(80) NOT NULL DEFAULT 'Web Browser' AFTER `device_os`,
  ADD COLUMN IF NOT EXISTS `device_type` VARCHAR(40) NOT NULL DEFAULT 'PC / Desktop' AFTER `browser`,
  ADD COLUMN IF NOT EXISTS `location_network` VARCHAR(100) NOT NULL DEFAULT 'Local Network' AFTER `device_type`,
  ADD COLUMN IF NOT EXISTS `status` ENUM('ACTIVE', 'LOGGED_OUT', 'REVOKED', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE' AFTER `location_network`,
  ADD COLUMN IF NOT EXISTS `revoked_by` VARCHAR(150) NULL AFTER `revoked_at`;

CREATE INDEX IF NOT EXISTS `idx_auth_sessions_token` ON `auth_sessions` (`session_token_hash`);
CREATE INDEX IF NOT EXISTS `idx_auth_sessions_hospital_status` ON `auth_sessions` (`hospital_id`, `status`);
CREATE INDEX IF NOT EXISTS `idx_auth_sessions_created` ON `auth_sessions` (`created_at`);

-- 2. Extend login_events to link cleanly with auth_sessions and capture device/network metadata
ALTER TABLE `login_events`
  ADD COLUMN IF NOT EXISTS `session_id` VARCHAR(64) NULL AFTER `id`,
  ADD COLUMN IF NOT EXISTS `hospital_id` VARCHAR(50) NULL AFTER `user_id`,
  ADD COLUMN IF NOT EXISTS `device_os` VARCHAR(80) NULL AFTER `user_agent`,
  ADD COLUMN IF NOT EXISTS `browser` VARCHAR(80) NULL AFTER `device_os`,
  ADD COLUMN IF NOT EXISTS `device_type` VARCHAR(40) NULL AFTER `browser`,
  ADD COLUMN IF NOT EXISTS `location_network` VARCHAR(100) NULL AFTER `device_type`;

CREATE INDEX IF NOT EXISTS `idx_login_events_session` ON `login_events` (`session_id`);
CREATE INDEX IF NOT EXISTS `idx_login_events_hospital` ON `login_events` (`hospital_id`, `occurred_at`);
