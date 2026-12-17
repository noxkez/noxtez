DO $$ BEGIN
  CREATE ROLE noxtez_app NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SCHEMA IF NOT EXISTS noxtez;
REVOKE ALL ON SCHEMA noxtez FROM PUBLIC;

CREATE TABLE IF NOT EXISTS noxtez.profiles (
  id uuid PRIMARY KEY, username text UNIQUE NOT NULL CHECK (username ~ '^[a-z][a-z0-9_]{2,23}$'),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 48),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 180),
  avatar text NOT NULL DEFAULT 'violet' CHECK (char_length(avatar) <= 44100),
  suspended boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS noxtez.sessions (
  token_hash text PRIMARY KEY, profile_id uuid REFERENCES noxtez.profiles ON DELETE CASCADE,
  is_admin boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL,
  CHECK (is_admin <> (profile_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON noxtez.sessions(expires_at);
CREATE INDEX IF NOT EXISTS sessions_profile ON noxtez.sessions(profile_id);

CREATE TABLE IF NOT EXISTS noxtez.rooms (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z][a-z0-9-]{1,31}$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 48), description text NOT NULL CHECK (char_length(description) <= 160),
  active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 0
);
INSERT INTO noxtez.rooms(slug,title,description) VALUES
 ('general','General','Introduce yourself and talk about anything related to Noxtez.'),
 ('developers','Developers','Share ideas and ask about code, data and technical tools.'),
 ('design','Design','Talk about image workflows, design and creative projects.'),
 ('business','Business','Discuss practical workflows for running a business.'),
 ('tool-requests','Tool requests','Suggest a new utility or an improvement to an existing one.')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS noxtez.messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, room_slug text NOT NULL REFERENCES noxtez.rooms(slug),
  author_id uuid NOT NULL REFERENCES noxtez.profiles ON DELETE CASCADE, reply_id bigint,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1500), hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (room_slug,id),
  FOREIGN KEY (room_slug,reply_id) REFERENCES noxtez.messages(room_slug,id) ON DELETE SET NULL (reply_id)
);
CREATE INDEX IF NOT EXISTS messages_cursor ON noxtez.messages(room_slug,id DESC) WHERE NOT hidden;
CREATE INDEX IF NOT EXISTS messages_author ON noxtez.messages(author_id);
CREATE INDEX IF NOT EXISTS messages_reply ON noxtez.messages(room_slug,reply_id);
CREATE TABLE IF NOT EXISTS noxtez.reactions (
  message_id bigint REFERENCES noxtez.messages ON DELETE CASCADE, profile_id uuid REFERENCES noxtez.profiles ON DELETE CASCADE,
  emoji text CHECK (emoji IN ('👍','❤️','✨')), PRIMARY KEY(message_id,profile_id,emoji)
);
CREATE INDEX IF NOT EXISTS reactions_profile ON noxtez.reactions(profile_id);
CREATE TABLE IF NOT EXISTS noxtez.blocks (
  blocker_id uuid REFERENCES noxtez.profiles ON DELETE CASCADE, blocked_id uuid REFERENCES noxtez.profiles ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (blocker_id,blocked_id), CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS blocks_blocked ON noxtez.blocks(blocked_id);
CREATE TABLE IF NOT EXISTS noxtez.reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, message_id bigint NOT NULL REFERENCES noxtez.messages ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES noxtez.profiles ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 240), reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(message_id,reporter_id)
);
CREATE INDEX IF NOT EXISTS reports_queue ON noxtez.reports(id DESC) WHERE reviewed_at IS NULL;
CREATE INDEX IF NOT EXISTS reports_reporter ON noxtez.reports(reporter_id);

CREATE TABLE IF NOT EXISTS noxtez.sponsors (
  id uuid PRIMARY KEY, placement text NOT NULL CHECK (placement IN ('home','category','tool','community')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80), description text NOT NULL CHECK (char_length(description) <= 220),
  logo text NOT NULL DEFAULT '', destination text NOT NULL CHECK (destination LIKE 'https://%'),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, active boolean NOT NULL DEFAULT false,
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS sponsors_schedule ON noxtez.sponsors(placement,starts_at,ends_at) WHERE active;
CREATE TABLE IF NOT EXISTS noxtez.sponsor_metrics (
  sponsor_id uuid REFERENCES noxtez.sponsors ON DELETE CASCADE, day date NOT NULL,
  impressions bigint NOT NULL DEFAULT 0, clicks bigint NOT NULL DEFAULT 0, PRIMARY KEY(sponsor_id,day)
);
CREATE TABLE IF NOT EXISTS noxtez.tool_settings (
  slug text PRIMARY KEY, enabled boolean NOT NULL DEFAULT true, featured boolean
);
CREATE TABLE IF NOT EXISTS noxtez.category_settings (
  slug text PRIMARY KEY, enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS noxtez.settings (
  key text PRIMARY KEY, value jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS noxtez.rate_buckets (
  scope text NOT NULL, subject text NOT NULL, bucket bigint NOT NULL, count integer NOT NULL,
  PRIMARY KEY(scope,subject,bucket)
);
CREATE INDEX IF NOT EXISTS rate_buckets_cleanup ON noxtez.rate_buckets(scope,bucket);
CREATE TABLE IF NOT EXISTS noxtez.tez_usage (
  day date PRIMARY KEY, reserved integer NOT NULL DEFAULT 0, succeeded integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0, cancelled integer NOT NULL DEFAULT 0, input_tokens bigint NOT NULL DEFAULT 0,
  output_tokens bigint NOT NULL DEFAULT 0, estimated_microusd bigint NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS noxtez.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, action text NOT NULL, subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS noxtez.admin_totp_replays (step bigint PRIMARY KEY, expires_at timestamptz NOT NULL);

DO $$ DECLARE item record; BEGIN
  FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='noxtez' LOOP
    EXECUTE format('ALTER TABLE noxtez.%I ENABLE ROW LEVEL SECURITY', item.tablename);
    EXECUTE format('REVOKE ALL ON noxtez.%I FROM PUBLIC', item.tablename);
    BEGIN
      EXECUTE format('CREATE POLICY app_backend ON noxtez.%I TO noxtez_app USING (true) WITH CHECK (true)', item.tablename);
    EXCEPTION WHEN duplicate_object THEN NULL; END;
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA noxtez TO noxtez_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA noxtez TO noxtez_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA noxtez TO noxtez_app;

