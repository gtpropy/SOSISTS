-- CATALYST schema update:
--   1. Class 9 is now an eligible class alongside 10/11/12/gap. SQLite can't
--      alter a CHECK constraint in place, so this rebuilds the participants
--      table with the widened constraint, preserving every row and column.
--   2. Adds payment_esewa_pan (PAN number shown next to the eSewa QR code),
--      seeded blank like the other payment config fields.
-- Run via:
--   wrangler d1 execute catalyst-db --local  --file=./functions/catalyst/_migrations/0007_class9_and_esewa_pan.sql
--   wrangler d1 execute catalyst-db --remote --file=./functions/catalyst/_migrations/0007_class9_and_esewa_pan.sql

PRAGMA foreign_keys = OFF;

CREATE TABLE participants_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reg_no TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  school TEXT NOT NULL,
  class TEXT NOT NULL CHECK (class IN ('9', '10', '11', '12', 'gap')),
  pin_hash TEXT NOT NULL,
  guardian_name TEXT,
  guardian_phone TEXT,
  diet TEXT,
  photo_consent INTEGER NOT NULL DEFAULT 0,
  guardian_permission INTEGER NOT NULL DEFAULT 0,
  rules_agreed_at TEXT,
  team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
  solo_mode TEXT NOT NULL DEFAULT 'none' CHECK (solo_mode IN ('own', 'match', 'none')),
  failed_logins INTEGER NOT NULL DEFAULT 0,
  first_failed_at TEXT,
  locked_until TEXT,
  pin_reset_requested INTEGER NOT NULL DEFAULT 0,
  removed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  why_join TEXT,
  cv_key TEXT,
  verify_code TEXT,
  email TEXT,
  eligibility_doc_key TEXT
);

INSERT INTO participants_new (
  id, reg_no, name, phone, school, class, pin_hash, guardian_name, guardian_phone, diet,
  photo_consent, guardian_permission, rules_agreed_at, team_id, solo_mode, failed_logins,
  first_failed_at, locked_until, pin_reset_requested, removed_at, created_at,
  why_join, cv_key, verify_code, email, eligibility_doc_key
)
SELECT
  id, reg_no, name, phone, school, class, pin_hash, guardian_name, guardian_phone, diet,
  photo_consent, guardian_permission, rules_agreed_at, team_id, solo_mode, failed_logins,
  first_failed_at, locked_until, pin_reset_requested, removed_at, created_at,
  why_join, cv_key, verify_code, email, eligibility_doc_key
FROM participants;

DROP TABLE participants;
ALTER TABLE participants_new RENAME TO participants;

PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO config (key, value) VALUES ('payment_esewa_pan', '');
