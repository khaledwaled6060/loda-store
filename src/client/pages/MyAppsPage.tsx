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
  pending: { label: 'Pending', badge: 'badge badge-muted' },
  signed: { label: 'Signed', badge: 'badge badge-gold' },
  installed: { label: 'Installed', badge: 'badge badge-mint' },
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
  useTitle('My Apps | Loda Store');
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
      toast.success('Entry added to My Apps.');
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
      toast.success('Status updated.');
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
      toast.success('Entry removed.');
      entries.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) return <LoadingBlock label="Checking session…" />;
  if (!admin) {
    return (
      <div className="container">
        <div className="page-head">
          <span className="eyebrow">Personal tracking</span>
          <h1>My Apps</h1>
        </div>
        <EmptyState
          icon="lock"
          title="Sign in to track your apps"
          description="IPA entries are tied to your account only. Sign in to add apps and update their status (Pending, Signed, Installed)."
          action={<Link to="/admin/login" className="btn btn-primary">Sign in</Link>}
        />
      </div>
    );
  }

  const items = entries.data?.items ?? [];
  const apps = catalog.data?.items ?? [];

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">Personal tracking</span>
        <h1>My Apps</h1>
        <p>
          Track your apps and their status (Pending → Signed → Installed). Entries are private to your account "{admin.email}" and do not affect the public catalog.
        </p>
      </div>

      <div className="admin-grid">
        <section className="card card-pad">
          <div className="editor-section-title">
            <Icon name="plus" size={18} />
            Add an entry
          </div>
          <form className="stack" style={{ gap: 14 }} onSubmit={(event) => void submit(event)}>
            <label className="field">
              <span>App from the catalog (optional)</span>
              <select
                value={form.appId}
                onChange={(event) => setForm((current) => ({ ...current, appId: event.target.value }))}
              >
                <option value="">Manual entry</option>
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name} — v{app.version}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Source URL or IPA file (HTTPS, optional)</span>
              <input
                type="url"
                value={form.sourceUrl}
                onChange={(event) => setForm((current) => ({ ...current, sourceUrl: event.target.value }))}
                placeholder="https://…"
              />
            </label>
            <label className="field">
              <span>Notes</span>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Example: Signed with AltStore on iPad"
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
              Add to My Apps
            </button>
          </form>
        </section>

        <section className="card card-pad">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <div className="editor-section-title" style={{ marginBottom: 0 }}>
              <Icon name="layers" size={18} />
              My Entries ({items.length})
            </div>
          </div>

          {entries.error ? <ErrorBlock message={entries.error} onRetry={entries.reload} /> : null}
          {entries.loading && !entries.data ? <LoadingBlock label="Loading your entries…" /> : null}
          {entries.data && items.length === 0 ? (
            <EmptyState
              icon="package"
              title="No entries yet"
              description="Add an app from the catalog or enter your own details to track signing and installation status."
            />
          ) : null}

          {items.length > 0 ? (
            <div className="stack" style={{ gap: 12 }}>
              {items.map((item) => (
                <article key={item.id} className="download-record">
                  <div className="download-record-main">
                    <div className="row gap-sm" style={{ flexWrap: 'wrap' }}>
                      <strong>{item.appName ?? 'Manual entry'}</strong>
                      <span className={STATUS[item.status].badge}>{STATUS[item.status].label}</span>
                      {item.appSlug ? (
                        <Link to={`/apps/${item.appSlug}`} className="btn btn-ghost btn-sm">
                          <Icon name="download" size={14} />
                          Download page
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
                    <small>Last updated: {formatDateTime(item.updatedAt)}</small>
                  </div>
                  <div className="download-record-actions">
                    <select
                      className="select select-sm"
                      value={item.status}
                      disabled={busyId === item.id}
                      aria-label={`Status of ${item.appName ?? item.id}`}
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
                      aria-label={`Remove entry ${item.appName ?? item.id}`}
                    >
                      <Icon name="trash" size={14} />
                      Remove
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
