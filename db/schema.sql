CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  model TEXT,
  system_prompt TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  prompt TEXT NOT NULL,
  negative_prompt TEXT,
  model TEXT,
  size TEXT,
  file_path TEXT NOT NULL,
  remote_url TEXT,
  created_at INTEGER NOT NULL,
  tags TEXT
);

CREATE INDEX IF NOT EXISTS idx_images_created ON images(created_at DESC);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  prompt TEXT NOT NULL,
  model TEXT,
  duration_sec INTEGER,
  file_path TEXT NOT NULL,
  remote_url TEXT,
  created_at INTEGER NOT NULL,
  tags TEXT
);

CREATE INDEX IF NOT EXISTS idx_videos_created ON videos(created_at DESC);