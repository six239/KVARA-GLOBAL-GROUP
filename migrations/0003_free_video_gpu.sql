-- KGG free video generation quota and queue.
-- Apply with: wrangler d1 migrations apply webora-auth-db --remote
CREATE TABLE IF NOT EXISTS video_daily_usage (
  user_id TEXT NOT NULL,
  quota_day_utc TEXT NOT NULL,
  used_gpu_seconds INTEGER NOT NULL DEFAULT 0 CHECK (used_gpu_seconds BETWEEN 0 AND 300),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, quota_day_utc),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS video_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  quota_day_utc TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','running','succeeded','failed','cancelled')),
  prompt TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('text','image')),
  provider_job_id TEXT,
  result_url TEXT,
  error_code TEXT,
  gpu_seconds INTEGER NOT NULL DEFAULT 0 CHECK (gpu_seconds BETWEEN 0 AND 300),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_video_jobs_user_created ON video_jobs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_jobs_queue ON video_jobs(status, created_at);
