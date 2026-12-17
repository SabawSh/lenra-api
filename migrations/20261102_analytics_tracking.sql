-- First-party analytics: visitors, sessions, events, attribution.
-- Anonymous visitors may later link to authenticated users without losing history.

CREATE TABLE IF NOT EXISTS analytics_visitors (
  id CHAR(36) NOT NULL,
  user_id VARCHAR(36) NULL,
  first_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  first_landing_path VARCHAR(512) NULL,
  first_referrer_url VARCHAR(1024) NULL,
  first_referrer_domain VARCHAR(255) NULL,
  first_utm_source VARCHAR(191) NULL,
  first_utm_medium VARCHAR(191) NULL,
  first_utm_campaign VARCHAR(191) NULL,
  first_utm_content VARCHAR(191) NULL,
  first_utm_term VARCHAR(191) NULL,
  first_channel VARCHAR(64) NULL,
  last_landing_path VARCHAR(512) NULL,
  last_referrer_url VARCHAR(1024) NULL,
  last_channel VARCHAR(64) NULL,
  device_category VARCHAR(32) NULL,
  browser VARCHAR(64) NULL,
  os VARCHAR(64) NULL,
  country CHAR(2) NULL,
  is_returning TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY analytics_visitors_user_id (user_id),
  KEY analytics_visitors_last_seen (last_seen_at),
  KEY analytics_visitors_first_channel (first_channel),
  CONSTRAINT analytics_visitors_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analytics_sessions (
  id CHAR(36) NOT NULL,
  visitor_id CHAR(36) NOT NULL,
  user_id VARCHAR(36) NULL,
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ended_at DATETIME(3) NULL,
  last_activity_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  entry_path VARCHAR(512) NULL,
  exit_path VARCHAR(512) NULL,
  page_count INT UNSIGNED NOT NULL DEFAULT 0,
  event_count INT UNSIGNED NOT NULL DEFAULT 0,
  duration_ms INT UNSIGNED NOT NULL DEFAULT 0,
  is_bounce TINYINT(1) NOT NULL DEFAULT 0,
  landing_channel VARCHAR(64) NULL,
  device_category VARCHAR(32) NULL,
  browser VARCHAR(64) NULL,
  os VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY analytics_sessions_visitor_id (visitor_id),
  KEY analytics_sessions_user_id (user_id),
  KEY analytics_sessions_started_at (started_at),
  CONSTRAINT analytics_sessions_visitor_id_fkey
    FOREIGN KEY (visitor_id) REFERENCES analytics_visitors (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT analytics_sessions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id CHAR(36) NOT NULL,
  visitor_id CHAR(36) NOT NULL,
  session_id CHAR(36) NULL,
  user_id VARCHAR(36) NULL,
  event_name VARCHAR(64) NOT NULL,
  event_category ENUM('website', 'learning', 'conversion', 'system') NOT NULL,
  path VARCHAR(512) NULL,
  properties JSON NULL,
  client_ts DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY analytics_events_event_id (event_id),
  KEY analytics_events_visitor_id (visitor_id),
  KEY analytics_events_session_id (session_id),
  KEY analytics_events_user_id (user_id),
  KEY analytics_events_name_created (event_name, created_at),
  KEY analytics_events_created_at (created_at),
  CONSTRAINT analytics_events_visitor_id_fkey
    FOREIGN KEY (visitor_id) REFERENCES analytics_visitors (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT analytics_events_session_id_fkey
    FOREIGN KEY (session_id) REFERENCES analytics_sessions (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT analytics_events_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analytics_attribution (
  visitor_id CHAR(36) NOT NULL,
  touch ENUM('first', 'last') NOT NULL,
  channel VARCHAR(64) NULL,
  referrer_url VARCHAR(1024) NULL,
  referrer_domain VARCHAR(255) NULL,
  landing_path VARCHAR(512) NULL,
  utm_source VARCHAR(191) NULL,
  utm_medium VARCHAR(191) NULL,
  utm_campaign VARCHAR(191) NULL,
  utm_content VARCHAR(191) NULL,
  utm_term VARCHAR(191) NULL,
  captured_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (visitor_id, touch),
  KEY analytics_attribution_channel (channel),
  CONSTRAINT analytics_attribution_visitor_id_fkey
    FOREIGN KEY (visitor_id) REFERENCES analytics_visitors (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
