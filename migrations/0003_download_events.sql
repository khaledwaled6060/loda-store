-- تمييز طلبات استئناف Range عن التنزيلات الجديدة مع الاحتفاظ بالسجل الخام
ALTER TABLE downloads ADD COLUMN is_resume INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_downloads_day_resume ON downloads(day, is_resume);
