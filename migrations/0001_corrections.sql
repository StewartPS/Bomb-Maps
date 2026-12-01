-- Corrections sent through the "Suggest a correction" form on the map.
CREATE TABLE corrections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  record_id TEXT,
  kind TEXT,
  subject TEXT,
  detail TEXT NOT NULL,
  source TEXT,
  sender TEXT,
  message TEXT,
  country TEXT,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX corrections_status ON corrections (status, created_at);
