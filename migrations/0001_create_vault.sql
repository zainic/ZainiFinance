CREATE TABLE IF NOT EXISTS vault (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  data TEXT NOT NULL,
  last_write_token TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO vault (id, revision, data)
VALUES (1, 0, '{"currency":"IDR","opening":0,"demo":false,"tx":[],"budgets":[],"goals":[]}');
