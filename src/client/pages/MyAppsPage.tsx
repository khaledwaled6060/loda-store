import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { UserAppDto, UserAppStatus } from '../../shared/types';
import { canTransitionUserAppStatus, USER_APP_STATUSES } from '../../shared/user-apps';
import { api } from '../api';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, LoadingBlock, Spinner } from '../components/ui';
import { formatDateTime } from '../../shared/format';
import { errorMessage, useAsync, useAuth, useTitle, useToast } from '../state';

const STATUS: Record<UserAppStatus, { label: string; badge: string }> = {
  pending: { label: 'قيد الانتظار', badge: 'badge badge-muted' },
  signed: { label: 'مُوقَّع', badge: 'badge badge-gold' },
  installed: { label: 'مُثبَّت', badge: 'badge badge-mint' },
};

interface FormState {
  appId: string;
  sourceUrl: string;
  notes: string;
}

const EMPTY_FORM: FormState = { appId: '', sourceUrl: '', notes: '' };

export function MyAppsPage() {
  const { admin, loading: authLoading } = useAuth();
  const toast = useToast();
  useTitle('تطبيقاتي | متجر لودا');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const entries = useAsync(async () => {
    if (!admin) return { items: [] as UserAppDto[] };
    return api.userApps();
  }, [admin?.id]);

  const catalog = useAsync(async () => {
    if (!admin) return { items: [] as Awaited<ReturnType<typeof api.adminApps>>['items'] };
    return api.adminApps();
  }, [admin?.id]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setDetails([]);
    try {
      await api.createUserApp({
        appId: form.appId || null,
        sourceUrl: form.sourceUrl.trim() || null,
        notes: form.notes.trim() || null,
      });
      toast.success('تمت إضافة التسجيل إلى تطبيقاتك.');
      setForm(EMPTY_FORM);
      entries.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (item: UserAppDto, status: UserAppStatus) => {
    if (status === item.status) return;
    setBusyId(item.id);
    try {
      await api.updateUserApp(item.id, { status });
      toast.success('تم تحديث الحالة.');
      entries.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (item: UserAppDto) => {
    setBusyId(item.id);
    try {
      await api.deleteUserApp(item.id);
      toast.success('تم حذف التسجيل.');
      entries.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) return <LoadingBlock label="جارٍ التحقق من الجلسة…" />;
  if (!admin) {
    return (
      <div className="container">
        <div className="page-head">
          <span className="eyebrow">تتبّع شخصي</span>
          <h1>تطبيقاتي</h1>
        </div>
        <EmptyState
          icon="lock"
          title="سجّل الدخول لمتابعة تطبيقاتك"
          description="تُربط تسجيلات IPA بحسابك فقط. سجّل الدخول لإضافة التطبيقات وتحديث حالتها (قيد الانتظار، مُوقَّع، مُثبَّت)."
          action={<Link to="/admin/login" className="btn btn-primary">تسجيل الدخول</Link>}
        />
      </div>
    );
  }

  const items = entries.data?.items ?? [];
  const apps = catalog.data?.items ?? [];

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">تتبّع شخصي</span>
        <h1>تطبيقاتي</h1>
        <p>
          سجّل تطبيقاتك وحالتها (قيد الانتظار ← مُوقَّع ← مُثبَّت). التسجيلات خاصة بحسابك «{admin.email}» ولا تؤثر على الكتالوج العام.
        </p>
      </div>

      <div className="admin-grid">
        <section className="card card-pad">
          <div className="editor-section-title">
            <Icon name="plus" size={18} />
            إضافة تسجيل
          </div>
          <form className="stack" style={{ gap: 14 }} onSubmit={(event) => void submit(event)}>
            <label className="field">
              <span>تطبيق من الكتالوج (اختياري)</span>
              <select
                value={form.appId}
                onChange={(event) => setForm((current) => ({ ...current, appId: event.target.value }))}
              >
                <option value="">إدخال يدوي</option>
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name} — v{app.version}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>رابط المصدر أو ملف IPA (HTTPS اختياري)</span>
              <input
                type="url"
                value={form.sourceUrl}
                onChange={(event) => setForm((current) => ({ ...current, sourceUrl: event.target.value }))}
                placeholder="https://…"
              />
            </label>
            <label className="field">
              <span>ملاحظات</span>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                placeholder="مثال: مُوقَّع بـ AltStore على iPad"
              />
            </label>
            {error ? (
              <div className="field-error" role="alert">
                {error}
                {details.length ? <ul>{details.map((item) => <li key={item}>{item}</li>)}</ul> : null}
              </div>
            ) : null}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Spinner /> : <Icon name="plus" size={17} />}
              إضافة إلى تطبيقاتي
            </button>
          </form>
        </section>

        <section className="card card-pad">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <div className="editor-section-title" style={{ marginBottom: 0 }}>
              <Icon name="layers" size={18} />
              تسجيلاتي ({items.length})
            </div>
          </div>

          {entries.error ? <ErrorBlock message={entries.error} onRetry={entries.reload} /> : null}
          {entries.loading && !entries.data ? <LoadingBlock label="جارٍ تحميل تسجيلاتك…" /> : null}
          {entries.data && items.length === 0 ? (
            <EmptyState
              icon="package"
              title="لا توجد تسجيلات بعد"
              description="أضف تطبيقًا من الكتالوج أو أدخل بياناتك اليدوية لتتبع حالة التوقيع والتثبيت."
            />
          ) : null}

          {items.length > 0 ? (
            <div className="stack" style={{ gap: 12 }}>
              {items.map((item) => (
                <article key={item.id} className="download-record">
                  <div className="download-record-main">
                    <div className="row gap-sm" style={{ flexWrap: 'wrap' }}>
                      <strong>{item.appName ?? 'إدخال يدوي'}</strong>
                      <span className={STATUS[item.status].badge}>{STATUS[item.status].label}</span>
                      {item.appSlug ? (
                        <Link to={`/apps/${item.appSlug}`} className="btn btn-ghost btn-sm">
                          <Icon name="download" size={14} />
                          صفحة التنزيل
                        </Link>
                      ) : null}
                    </div>
                    <small>
                      {item.sourceUrl ? (
                        <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="ltr" style={{ color: 'var(--accent-text)' }}>
                          {item.sourceUrl}
                        </a>
                      ) : null}
                      {item.sourceUrl && item.notes ? ' · ' : ''}
                      {item.notes}
                    </small>
                    <small>آخر تحديث: {formatDateTime(item.updatedAt)}</small>
                  </div>
                  <div className="download-record-actions">
                    <select
                      className="select select-sm"
                      value={item.status}
                      disabled={busyId === item.id}
                      aria-label={`حالة ${item.appName ?? item.id}`}
                      onChange={(event) => void changeStatus(item, event.target.value as UserAppStatus)}
                    >
                      {USER_APP_STATUSES.map((status) => (
                        <option key={status} value={status} disabled={!canTransitionUserAppStatus(item.status, status)}>
                          {STATUS[status].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busyId === item.id}
                      onClick={() => void remove(item)}
                      aria-label={`حذف تسجيل ${item.appName ?? item.id}`}
                    >
                      <Icon name="trash" size={14} />
                      حذف
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
