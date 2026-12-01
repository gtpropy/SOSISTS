-- CATALYST schema update: lets an organizer set the Gmail address + app
-- password used to send "you're confirmed" emails from the admin Config
-- page itself, instead of needing `wrangler pages secret put` from a
-- laptop. Seeded blank like the other payment config fields. Run via:
--   wrangler d1 execute catalyst-db --local  --file=./functions/catalyst/_migrations/0008_email_config.sql
--   wrangler d1 execute catalyst-db --remote --file=./functions/catalyst/_migrations/0008_email_config.sql

INSERT OR IGNORE INTO config (key, value) VALUES
  ('gmail_address', ''),
  ('gmail_app_password', '');
