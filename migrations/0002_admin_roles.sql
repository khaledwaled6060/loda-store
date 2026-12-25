-- أدوار المشرفين: مالك (صلاحية كاملة)، محرّر (إدارة المحتوى)، مشاهد (قراءة فقط)
ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor', 'viewer'));
UPDATE admins SET role = 'owner' WHERE (SELECT COUNT(*) FROM admins) = 1;
