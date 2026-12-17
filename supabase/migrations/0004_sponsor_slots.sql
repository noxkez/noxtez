ALTER TABLE noxtez.sponsors ADD COLUMN IF NOT EXISTS slot integer CHECK (slot BETWEEN 1 AND 24);
ALTER TABLE noxtez.inquiries ADD COLUMN IF NOT EXISTS slot integer CHECK (slot BETWEEN 1 AND 24);
ALTER TABLE noxtez.inquiries ADD COLUMN IF NOT EXISTS requested_from date;
ALTER TABLE noxtez.inquiries ADD COLUMN IF NOT EXISTS requested_until date;
CREATE INDEX IF NOT EXISTS home_sponsor_schedule ON noxtez.sponsors(slot,starts_at,ends_at) WHERE placement='home' AND active;
WITH positions AS (
  SELECT id,row_number() OVER (ORDER BY (active AND starts_at<=now() AND ends_at>now()) DESC,starts_at DESC,id) AS n
  FROM noxtez.sponsors WHERE placement='home' AND slot IS NULL
)
UPDATE noxtez.sponsors AS s SET slot=positions.n FROM positions WHERE s.id=positions.id AND positions.n<=24;
INSERT INTO noxtez.settings(key,value) VALUES('home-slots','5'::jsonb) ON CONFLICT(key) DO NOTHING;
