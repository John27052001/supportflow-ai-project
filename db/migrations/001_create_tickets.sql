CREATE TABLE IF NOT EXISTS tickets (
  id text PRIMARY KEY,
  subject varchar(160) NOT NULL,
  customer varchar(100) NOT NULL,
  email text NOT NULL,
  message text NOT NULL,
  category varchar(80) NOT NULL,
  priority varchar(16) NOT NULL CHECK (priority IN ('Urgent', 'High', 'Normal', 'Low')),
  status varchar(20) NOT NULL CHECK (status IN ('Needs review', 'Open', 'Resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  ai_draft text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS tickets_status_created_at_idx ON tickets (status, created_at DESC);
