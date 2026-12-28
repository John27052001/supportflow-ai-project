CREATE TABLE IF NOT EXISTS agents (
  id text PRIMARY KEY,
  name varchar(100) NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role varchar(16) NOT NULL CHECK (role IN ('admin', 'agent')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS agents_name_idx ON agents (name);
