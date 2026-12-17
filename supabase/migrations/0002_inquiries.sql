CREATE TABLE IF NOT EXISTS noxtez.inquiries (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  message text NOT NULL,
  placement text NOT NULL CHECK (placement IN ('home','category','tool','community')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE noxtez.inquiries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON noxtez.inquiries FROM PUBLIC;
DO $$ BEGIN
  CREATE POLICY app_backend ON noxtez.inquiries TO noxtez_app USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT SELECT, INSERT, DELETE ON noxtez.inquiries TO noxtez_app;
