import { useMemo, useState } from 'react';
import type { AuditEntry } from '../../shared/types';
import { api } from '../api';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, LoadingBlock } from '../components/ui';
import { formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle } from '../state';

const LIMITS = [50, 100, 200];

const ACTION_LABELS: Record<string, string> = {
  'admin.setup': 'إنشاء المشرف الأول',
  'admin.create': 'إضافة مشرف',
  'admin.update': 'تغيير دور مشرف',
  'admin.delete': 'حذف مشرف',
  'user_app.create': 'تسجيل تطبيق لمستخدم',
  'user_app.update': 'تحديث حالة تطبيق لمستخدم',
  'user_app.delete': 'حذف تسجيل تطبيق لمستخدم',
  'auth.login': 'تسجيل دخول',
  'auth.logout': 'تسجيل خروج',
  'auth.password_changed': 'تغيير كلمة المرور',
  'app.create': 'إنشاء تطبيق',
  'app.update': 'تعديل بيانات تطبيق',
  'app.status': 'تغيير حالة نشر تطبيق',
  'app.delete': 'حذف تطبيق',
  'app.icon_update': 'رفع/استبدال أيقونة',
  'app.icon_delete': 'حذف أيقونة',
  'screenshot.add': 'إضافة لقطة شاشة',
  'screenshot.delete': 'حذف لقطة شاشة',
  'screenshot.reorder': 'إعادة ترتيب اللقطات',
  'upload.started': 'بدء رفع IPA',
  'upload.replace_started': 'بدء استبدال ملف IPA',
  'upload.aborted': 'إلغاء رفع',
  'upload.failed': 'فشل رفع',
  'version.create': 'إنشاء إصدار منشور',
  'version.replace': 'استبدال ملف إصدار',
  'version.update': 'تعديل إصدار',
  'version.delete': 'حذف إصدار',
  'category.create': 'إنشاء تصنيف',
  'category.update': 'تعديل تصنيف',
  'category.delete': 'حذف تصنيف',
  'settings.update': 'تحديث إعدادات الموقع',
  'backup.create': 'إنشاء نسخة احتياطية',
  'backup.scheduled': 'نسخة احتياطية مجدولة',
  'backup.delete': 'حذف نسخة احتياطية',
};

const ENTITY_LABELS: Record<string, string> = {
  app: 'تطبيق',
  version: 'إصدار',
  screenshot: 'لقطة شاشة',
  category: 'تصنيف',
  settings: 'الإعدادات',
  backup: 'نسخة احتياطية',
  admin: 'مشرف',
  upload: 'رفع',
};

function actionTone(action: string): string {
  if (action.includes('delete') || action === 'upload.failed') return 'badge badge-danger';
  if (action.includes('create') || action.includes('publish')) return 'badge badge-success';
  if (action === 'app.status' || action.startsWith('settings') || action.includes('replace')) return 'badge badge-gold';
  return 'badge badge-muted';
}

function formatDetails(details: string | null): string {
  if (!details) return '—';
  try {
    const parsed: unknown = JSON.parse(details);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed as Record<string, unknown>).filter(([, value]) => value !== null && value !== undefined);
      if (entries.length === 0) return '—';
      return entries.map(([key, value]) => `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`).join(' · ');
    }
    return String(parsed);
  } catch {
    return details;
  }
}

export function AdminAuditPage() {
  useTitle('سجل النشاط | لوحة إدارة لودا');
  const [limit, setLimit] = useState(100);
  const [query, setQuery] = useState('');
  const result = useAsync(() => api.audit(limit), [limit]);

  const items = result.data?.items ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((entry) => {
      const haystack = [
        entry.action,
        ACTION_LABELS[entry.action] ?? '',
        entry.entityType ?? '',
        entry.entityId ?? '',
        entry.adminEmail ?? '',
        entry.details ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query]);

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>سجل النشاط</h2>
          <p>سجل تدقيق غير قابل للتعديل لكل الإجراءات الإدارية: النشر، الرفع، التعديل، الحذف، الإعدادات والنسخ الاحتياطي.</p>
        </div>
        <div className="row">
          <label className="sr-only" htmlFor="audit-limit">
            عدد السجلات
          </label>
          <select
            id="audit-limit"
            className="select"
            value={limit}
            onChange={(event) => setLimit(Number(event.target.value))}
            style={{ width: 'auto' }}
          >
            {LIMITS.map((value) => (
              <option key={value} value={value}>
                آخر {value} سجل
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            تحديث
          </button>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head" style={{ gap: 12 }}>
          <div>
            <h3>
              <Icon name="fileText" size={18} />
              الإجراءات المسجّلة
            </h3>
            <p>مرتبة من الأحدث إلى الأقدم</p>
          </div>
          <div className="toolbar-search" style={{ maxWidth: 320 }}>
            <Icon name="search" size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث في الإجراءات أو التفاصيل…"
              aria-label="بحث في سجل النشاط"
            />
          </div>
        </div>
        <div className="panel-body flush">
          {result.loading && !result.data ? (
            <LoadingBlock label="جارٍ تحميل سجل النشاط…" />
          ) : result.error && !result.data ? (
            <div style={{ padding: 20 }}>
              <ErrorBlock message={result.error} onRetry={result.reload} />
            </div>
          ) : items.length === 0 ? (
            <div style={{ padding: 20 }}>
              <EmptyState
                icon="fileText"
                title="السجل فارغ"
                description="لم تُسجَّل أي إجراءات إدارية بعد. ستظهر هنا كل عملية نشر أو تعديل أو رفع تقوم بها."
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="table-empty">لا توجد سجلات تطابق «{query}».</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>الإجراء</th>
                    <th>المشرف</th>
                    <th>الكيان</th>
                    <th>التفاصيل</th>
                    <th>الوقت (UTC)</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => {
                    const details = formatDetails(entry.details);
                    return (
                      <tr key={entry.id}>
                        <td>
                          <div className="cell-main">
                            <span className={actionTone(entry.action)} title={entry.action}>
                              {ACTION_LABELS[entry.action] ?? entry.action}
                            </span>
                            <span className="mono ltr" style={{ fontSize: '0.72rem' }}>
                              {entry.action}
                            </span>
                          </div>
                        </td>
                        <td>
                          {entry.adminEmail ? (
                            <span className="ltr" style={{ display: 'inline-block' }}>
                              {entry.adminEmail}
                            </span>
                          ) : (
                            <span className="faint">—</span>
                          )}
                        </td>
                        <td>
                          {entry.entityType || entry.entityId ? (
                            <div className="cell-main">
                              <strong>{entityLabel(entry.entityType)}</strong>
                              {entry.entityId ? (
                                <span className="mono ltr" style={{ fontSize: '0.72rem' }} title={entry.entityId}>
                                  {entry.entityId}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="faint">—</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={details === '—' ? 'faint' : undefined}
                            style={{ fontSize: '0.8rem', wordBreak: 'break-word' }}
                            title={details}
                          >
                            {details.length > 120 ? `${details.slice(0, 120)}…` : details}
                          </span>
                        </td>
                        <td className="nowrap">{formatDateTime(entry.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {result.data && items.length > 0 ? (
          <div className="panel-foot">
            <span className="field-hint">
              عرض {formatNumber(filtered.length)} من {formatNumber(items.length)} سجل (الحد الأقصى 200 سجل لكل طلب)
            </span>
          </div>
        ) : null}
      </section>
    </>
  );
}

function entityLabel(type: string | null): string {
  if (!type) return '—';
  return ENTITY_LABELS[type] ?? type;
}
