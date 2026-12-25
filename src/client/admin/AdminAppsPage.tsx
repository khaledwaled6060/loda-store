import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AdminAppDetail, AdminAppSummary, AppStatus } from '../../shared/types';
import { api } from '../api';
import { AppIcon } from '../components/AppIcon';
import { Icon } from '../components/Icons';
import { ConfirmModal, EmptyState, ErrorBlock, LoadingBlock, StatusBadge } from '../components/ui';
import { formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle, useToast } from '../state';

type Filter = 'all' | AppStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'published', label: 'منشور' },
  { value: 'draft', label: 'مسودة' },
  { value: 'archived', label: 'مؤرشف' },
];

type PendingAction =
  | { kind: 'delete'; app: AdminAppSummary }
  | { kind: 'status'; app: AdminAppSummary; status: AppStatus }
  | null;

export function AdminAppsPage() {
  useTitle('التطبيقات | لوحة إدارة لودا');
  const toast = useToast();
  const result = useAsync(() => api.adminApps(), []);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<PendingAction>(null);
  const [busy, setBusy] = useState(false);

  const apps = result.data?.items ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (filter !== 'all' && app.status !== filter) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.nameEn.toLowerCase().includes(q) ||
        app.slug.toLowerCase().includes(q) ||
        app.bundleId.toLowerCase().includes(q) ||
        app.developerName.toLowerCase().includes(q)
      );
    });
  }, [apps, filter, query]);

  const counts = useMemo(
    () => ({
      all: apps.length,
      published: apps.filter((app) => app.status === 'published').length,
      draft: apps.filter((app) => app.status === 'draft').length,
      archived: apps.filter((app) => app.status === 'archived').length,
    }),
    [apps],
  );

  const replaceApp = (updated: AdminAppDetail | AdminAppSummary) => {
    result.setData((current) => {
      if (!current) return current;
      return {
        items: current.items.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      };
    });
  };

  const runStatus = async (app: AdminAppSummary, status: AppStatus) => {
    setBusy(true);
    try {
      const response = await api.setAppStatus(app.id, status);
      replaceApp(response.app);
      toast.success(
        status === 'published'
          ? `تم نشر «${app.name}» وأصبح ظاهرًا في المتجر والمغذيات.`
          : status === 'archived'
            ? `تمت أرشفة «${app.name}» وإخفاؤه من المتجر.`
            : `أُعيد «${app.name}» إلى المسودات وأُخفي من المتجر.`,
      );
      setPending(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const runDelete = async (app: AdminAppSummary) => {
    setBusy(true);
    try {
      await api.deleteApp(app.id);
      result.setData((current) =>
        current ? { items: current.items.filter((item) => item.id !== app.id) } : current,
      );
      toast.success(`حُذف «${app.name}» وجميع ملفاته نهائيًا.`);
      setPending(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const pendingName = pending?.app.name ?? '';
  const pendingStatus = pending?.kind === 'status' ? pending.status : null;
  const pendingDelete = pending?.kind === 'delete';

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>التطبيقات</h2>
          <p>أضف التطبيقات المصرّح بها، ارفع الإصدارات والأصول، وتحكّم في ظهورها بالمتجر والمغذيات.</p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            تحديث
          </button>
          <Link to="/admin/apps/new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={16} />
            تطبيق جديد
          </Link>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head" style={{ gap: 12 }}>
          <div className="section-tabs" role="group" aria-label="تصفية حسب الحالة">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`chip${filter === item.value ? ' is-active' : ''}`}
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
                <span className="badge badge-muted" style={{ padding: '1px 7px', fontSize: '0.7rem' }}>
                  {counts[item.value]}
                </span>
              </button>
            ))}
          </div>
          <div className="toolbar-search" style={{ maxWidth: 300 }}>
            <Icon name="search" size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث بالاسم أو المعرّف…"
              aria-label="بحث في التطبيقات"
            />
          </div>
        </div>

        {result.loading && !result.data ? (
          <LoadingBlock label="جارٍ تحميل التطبيقات…" />
        ) : result.error && !result.data ? (
          <div style={{ padding: 20 }}>
            <ErrorBlock message={result.error} onRetry={result.reload} />
          </div>
        ) : apps.length === 0 ? (
          <div style={{ padding: 20 }}>
            <EmptyState
              icon="package"
              title="لا توجد تطبيقات بعد"
              description="ابدأ بإضافة أول تطبيق تملك ترخيص توزيعه. لن يظهر للمستخدمين قبل رفع الأيقونة وإصدار منشور ثم نشر التطبيق."
              action={
                <Link to="/admin/apps/new" className="btn btn-primary">
                  <Icon name="plus" size={17} />
                  إضافة أول تطبيق
                </Link>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="table-empty">لا توجد تطبيقات تطابق البحث أو الفلتر الحالي.</div>
        ) : (
          <div className="admin-app-list">
            {filtered.map((app) => (
              <div key={app.id} className="admin-app-row">
                <AppIcon name={app.name} iconUrl={app.iconUrl} tintColor={app.tintColor} size={50} />
                <div className="admin-app-row-main">
                  <strong>
                    {app.name}{' '}
                    {app.featured ? (
                      <Icon name="star" size={13} style={{ color: 'var(--accent-text)', display: 'inline', verticalAlign: 'middle' }} />
                    ) : null}
                  </strong>
                  <span>
                    <span className="mono ltr">{app.slug}</span> · {app.developerName}
                    {app.version ? <span className="ltr"> · v{app.version}</span> : ' · بلا إصدار'}
                  </span>
                </div>
                <div className="admin-app-row-meta">
                  <StatusBadge status={app.status} />
                  <span className="badge badge-muted" title="الإصدارات المنشورة والمسودات">
                    {app.publishedVersionCount} منشور / {app.draftVersionCount} مسودة
                  </span>
                  <span className="badge">
                    <Icon name="download" size={12} />
                    {formatNumber(app.downloadCount)}
                  </span>
                  <span className="badge badge-muted nowrap">{formatDateTime(app.updatedAt)}</span>
                </div>
                <div className="admin-app-row-actions">
                  <Link to={`/admin/apps/${app.id}`} className="btn btn-ghost btn-sm">
                    <Icon name="edit" size={15} />
                    تعديل
                  </Link>
                  {app.status === 'published' ? (
                    <>
                      <Link to={`/apps/${app.slug}`} className="btn btn-ghost btn-sm" title="عرض في المتجر">
                        <Icon name="eye" size={15} />
                      </Link>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setPending({ kind: 'status', app, status: 'archived' })}
                        title="أرشفة وإخفاء من المتجر"
                      >
                        <Icon name="archive" size={15} />
                        أرشفة
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => setPending({ kind: 'status', app, status: 'published' })}
                    >
                      <Icon name="checkCircle" size={15} />
                      نشر
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setPending({ kind: 'delete', app })}
                    title="حذف التطبيق نهائيًا"
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={pending !== null}
        title={pendingDelete ? 'حذف التطبيق نهائيًا؟' : 'تغيير حالة النشر'}
        message={
          pendingDelete ? (
            <>
              سيُحذف «{pendingName}» مع جميع إصداراته وصوره وأيقونته وملفات IPA المخزّنة نهائيًا، ولن يمكن التراجع.
              سيبقى سجل التنزيلات السابقة في قاعدة البيانات دون ربط بالتطبيق.
            </>
          ) : pendingStatus === 'published' ? (
            <>
              سيظهر «{pendingName}» في المتجر العام ومغذيات AltStore وSideStore وFeather وESign. تأكد من رفع أيقونة
              وإصدار منشور واحد على الأقل ومن أنك تملك حق توزيع التطبيق.
            </>
          ) : (
            <>
              سيُخفى «{pendingName}» من المتجر والمغذيات فورًا، وتبقى بياناته وإصداراته محفوظة لإمكانية النشر لاحقًا.
            </>
          )
        }
        confirmLabel={pendingDelete ? 'حذف نهائيًا' : pendingStatus === 'published' ? 'نشر التطبيق' : 'أرشفة التطبيق'}
        danger={pendingDelete}
        busy={busy}
        onCancel={() => {
          if (!busy) setPending(null);
        }}
        onConfirm={() => {
          if (!pending) return;
          if (pending.kind === 'delete') void runDelete(pending.app);
          else void runStatus(pending.app, pending.status);
        }}
      />
    </>
  );
}
