-- تسجيلات المستخدمين لتطبيقات IPA (الربط بتطبيق موجود أو بيانات يدوية)
CREATE TABLE IF NOT EXISTS user_apps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  app_id TEXT REFERENCES apps(id) ON DELETE SET NULL,
  source_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'signed', 'installed')),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_apps_user ON user_apps(user_id);
CREATE INDEX IF NOT EXISTS idx_user_apps_user_app ON user_apps(user_id, app_id);
