BEGIN;
DELETE FROM noxtez.sessions WHERE expires_at < now();
DELETE FROM noxtez.admin_totp_replays WHERE expires_at < now();

-- Buckets have different widths. Retain enough history for each configured period.
DELETE FROM noxtez.rate_buckets
WHERE bucket < floor(extract(epoch FROM now() - interval '30 days') /
  CASE scope WHEN 'guest-create' THEN 3600 WHEN 'guest-report' THEN 3600 WHEN 'owner-login' THEN 900 ELSE 60 END);

WITH removed AS (
  DELETE FROM noxtez.messages WHERE created_at < now() - interval '180 days' RETURNING room_slug
)
UPDATE noxtez.rooms SET version=version+1 WHERE slug IN (SELECT room_slug FROM removed);

DELETE FROM noxtez.sponsor_metrics m
USING noxtez.sponsors s
WHERE m.sponsor_id=s.id AND s.ends_at < now()-interval '90 days';
COMMIT;

