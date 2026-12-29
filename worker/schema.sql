-- Blind-deal relay. Blobs are end-to-end encrypted by the clients; the relay
-- cannot read packages, preferences or results.
CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  key_a_hash TEXT NOT NULL,
  key_b_hash TEXT,
  step INTEGER NOT NULL CHECK (step IN (1, 2, 3, 4)),
  blob1 TEXT NOT NULL,
  blob2 TEXT,
  blob3 TEXT,
  blob4 TEXT,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ip_hits (
  ip_hash TEXT NOT NULL,
  day INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (ip_hash, day)
);
CREATE INDEX IF NOT EXISTS deals_expiry ON deals (expires_at);
