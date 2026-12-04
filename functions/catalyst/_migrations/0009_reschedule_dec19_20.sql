-- CATALYST schedule change: event moved from 12-13 Dec 2026 (26-27 Mangsir
-- 2083) to 19-20 Dec 2026 (4-5 Poush 2083). These config rows already exist
-- (seeded in 0001_init.sql) — this just updates their live values, and
-- pushes the registration/team-lock deadline forward by the same 7 days so
-- it stays 2 days before the new Day 1, as it was before. Run via:
--   wrangler d1 execute catalyst-db --local  --file=./functions/catalyst/_migrations/0009_reschedule_dec19_20.sql
--   wrangler d1 execute catalyst-db --remote --file=./functions/catalyst/_migrations/0009_reschedule_dec19_20.sql

UPDATE config SET value = '2026-12-19' WHERE key = 'day1_date';
UPDATE config SET value = 'Saturday 19 December 2026 (4 Poush 2083)' WHERE key = 'day1_label';
UPDATE config SET value = '2026-12-20' WHERE key = 'day2_date';
UPDATE config SET value = 'Sunday 20 December 2026 (5 Poush 2083)' WHERE key = 'day2_label';
UPDATE config SET value = '2026-12-17T23:59:00' WHERE key = 'registration_deadline';
UPDATE config SET value = '2026-12-17T23:59:00' WHERE key = 'team_lock_date';
