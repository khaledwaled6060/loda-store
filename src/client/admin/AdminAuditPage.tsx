import { useMemo, useState } from 'react';
import type { AuditEntry } from '../../shared/types';
import { api } from '../api';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, LoadingBlock } from '../components/ui';
import { formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle } from '../state';

const LIMITS = [50, 100, 200];

const ACTION_LABELS: Record<string, string> = {
  'admin.setup': 'Create first admin',
  'admin.create': 'Add admin',
  'admin.update': 'Change admin role',
  'admin.delete': 'Delete admin',
  'user_app.create': 'Register app for user',
  'user_app.update': 'Update user app status',
  'user_app.delete': 'Remove user app registration',
  'auth.login': 'Sign in',
  'auth.logout': 'Sign out',
  'auth.password_changed': 'Change password',
  'app.create': 'Create app',
  'app.update': 'Update app details',
  'app.status': 'Change app publishing status',
  'app.delete': 'Delete app',
  'app.icon_update': 'Upload/replace icon',
  'app.icon_delete': 'Delete icon',
  'screenshot.add': 'Add screenshot',
  'screenshot.delete': 'Delete screenshot',
  'screenshot.reorder': 'Reorder screenshots',
  'upload.started': 'Start IPA upload',
  'upload.replace_started': 'Start IPA file replacement',
  'upload.aborted': 'Cancel upload',
  'upload.failed': 'Upload failed',
  'version.create': 'Create published version',
  'version.replace': 'Replace version file',
  'version.update': 'Edit version',
  'version.delete': 'Delete version',
  'category.create': 'Create category',
  'category.update': 'Edit category',
  'category.delete': 'Delete category',
  'settings.update': 'Update site settings',
  'backup.create': 'Create backup',
  'backup.scheduled': 'Scheduled backup',
  'backup.delete': 'Delete backup',
};

const ENTITY_LABELS: Record<string, string> = {
  app: 'App',
  version: 'Version',
  screenshot: 'Screenshot',
  category: 'Category',
  settings: 'Settings',
  backup: 'Backup',
  admin: 'Admin',
  upload: 'Upload',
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
  useTitle('Audit Log | Loda Store Admin');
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
          <h2>Audit Log</h2>
          <p>Immutable audit trail of all admin actions: publishing, uploads, edits, deletions, settings, and backups.</p>
        </div>
        <div className="row">
          <label className="sr-only" htmlFor="audit-limit">
            Number of entries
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
                Last {value} entries
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head" style={{ gap: 12 }}>
          <div>
            <h3>
              <Icon name="fileText" size={18} />
              Recorded actions
            </h3>
            <p>Newest first</p>
          </div>
          <div className="toolbar-search" style={{ maxWidth: 320 }}>
            <Icon name="search" size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search actions or details…"
              aria-label="Search audit log"
            />
          </div>
        </div>
        <div className="panel-body flush">
          {result.loading && !result.data ? (
            <LoadingBlock label="Loading audit log…" />
          ) : result.error && !result.data ? (
            <div style={{ padding: 20 }}>
              <ErrorBlock message={result.error} onRetry={result.reload} />
            </div>
          ) : items.length === 0 ? (
            <div style={{ padding: 20 }}>
              <EmptyState
                icon="fileText"
                title="Log is empty"
                description="No admin actions recorded yet. Publishing, editing, and upload activity will appear here."
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="table-empty">No entries match "{query}".</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Admin</th>
                    <th>Entity</th>
                    <th>Details</th>
                    <th>Time (UTC)</th>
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
              Showing {formatNumber(filtered.length)} of {formatNumber(items.length)} entries (max 200 per request)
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
