import { Link } from 'react-router-dom';
import type { AnalyticsResponse, AuditEntry, SystemInfo } from '../../shared/types';
import { api } from '../api';
import { Icon } from '../components/Icons';
import { ErrorBlock, LoadingBlock } from '../components/ui';
import { formatArabicDate, formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle } from '../state';

interface OverviewData {
  analytics: AnalyticsResponse;
  system: SystemInfo;
  audit: AuditEntry[];
}

export function AdminOverviewPage() {
  useTitle('Overview | Loda Store Admin');
  const result = useAsync<OverviewData>(async () => {
    const [analytics, system, audit] = await Promise.all([
      api.analytics(30),
      api.system(),
      api.audit(8),
    ]);
    return { analytics, system, audit: audit.items };
  }, []);

  if (result.loading && !result.data) return <LoadingBlock label="Loading dashboard…" />;
  if (result.error && !result.data) return <ErrorBlock message={result.error} onRetry={result.reload} />;
  if (!result.data) return null;

  const { analytics, system, audit } = result.data;
  const { totals, daily } = analytics;
  const maxDaily = Math.max(1, ...daily.map((day) => day.downloads));
  const today = daily[daily.length - 1];

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>Welcome to Loda Store Admin</h2>
          <p>A quick look at the catalog, downloads over the last 30 days, storage status, and recent admin activity.</p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
          <Link to="/admin/apps/new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={16} />
            Add App
          </Link>
        </div>
      </div>

      {totals.apps === 0 ? (
        <div className="alert alert-info">
          <Icon name="info" size={18} />
          <div>
            <strong>The catalog is currently empty.</strong> This is the safe default: no placeholder or unauthorized apps
            are published. Add your first authorized app, upload its icon and IPA file, and it will start appearing in the store
            and feeds.{' '}
            <Link to="/admin/apps/new" style={{ color: 'var(--accent-text)', fontWeight: 700 }}>
              Add an app now
            </Link>
          </div>
        </div>
      ) : null}

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-icon success">
            <Icon name="package" size={21} />
          </span>
          <div className="stat-body">
            <span>Published apps</span>
            <strong>{formatNumber(totals.publishedApps)}</strong>
            <small>of {formatNumber(totals.apps)} apps total</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="edit" size={21} />
          </span>
          <div className="stat-body">
            <span>Drafts</span>
            <strong>{formatNumber(totals.draftApps)}</strong>
            <small>{formatNumber(totals.versions)} stored versions</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon mint">
            <Icon name="download" size={21} />
          </span>
          <div className="stat-body">
            <span>Downloads in the last 30 days</span>
            <strong>{formatNumber(totals.periodDownloads)}</strong>
            <small>Today: {formatNumber(totals.downloadsToday)} downloads</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="trending" size={21} />
          </span>
          <div className="stat-body">
            <span>Total downloads</span>
            <strong>{formatNumber(totals.downloads)}</strong>
            <small>Since the store launched</small>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="stack" style={{ gap: 20 }}>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <Icon name="chart" size={18} />
                  Downloads over 30 days
                </h3>
                <p>Each bar represents one day in UTC</p>
              </div>
              <span className="badge badge-gold">
                Today: {formatNumber(today?.downloads ?? 0)} downloads
              </span>
            </div>
            <div className="panel-body">
              {totals.periodDownloads === 0 ? (
                <div className="stack" style={{ gap: 6 }}>
                  <div className="chart" aria-hidden="true">
                    {daily.map((day) => (
                      <div key={day.date} className="chart-col" style={{ height: '2%' }}>
                        <span>
                          {formatArabicDate(day.date)}: 0
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="chart-axis">
                    <span>{daily[0] ? formatArabicDate(daily[0].date) : ''}</span>
                    <span>{today ? formatArabicDate(today.date) : ''}</span>
                  </div>
                  <p className="field-hint" style={{ textAlign: 'center' }}>
                    No downloads in this period yet. They will appear here automatically with the first download.
                  </p>
                </div>
              ) : (
                <>
                  <div className="chart">
                    {daily.map((day) => (
                      <div
                        key={day.date}
                        className={`chart-col${day.downloads > 0 ? ' has-value' : ''}`}
                        style={{ height: `${Math.max(2, Math.round((day.downloads / maxDaily) * 100))}%` }}
                      >
                        <span>
                          {formatArabicDate(day.date)}: {formatNumber(day.downloads)} downloads
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="chart-axis">
                    <span>{daily[0] ? formatArabicDate(daily[0].date) : ''}</span>
                    <span>{formatArabicDate(daily[Math.floor(daily.length / 2)]?.date ?? '')}</span>
                    <span>{today ? formatArabicDate(today.date) : ''}</span>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <Icon name="download" size={18} />
                  Recent downloads
                </h3>
                <p>Last 15 recorded downloads</p>
              </div>
              <Link to="/admin/analytics" className="btn btn-ghost btn-sm">
                Full Analytics
                <Icon name="arrowLeft" size={15} />
              </Link>
            </div>
            <div className="panel-body flush">
              {analytics.recent.length === 0 ? (
                <div className="table-empty">No downloads recorded yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>App</th>
                        <th>Version</th>
                        <th>Country</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.recent.slice(0, 8).map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.appName}</strong>
                          </td>
                          <td className="ltr">{item.version}</td>
                          <td>{item.country || 'Unknown'}</td>
                          <td className="nowrap">{formatDateTime(item.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="stack" style={{ gap: 20 }}>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <Icon name="activity" size={18} />
                  System
                </h3>
                <p>Live check of storage and database</p>
              </div>
              <Link to="/admin/system" className="btn btn-ghost btn-sm">
                Details
              </Link>
            </div>
            <div className="panel-body stack" style={{ gap: 12 }}>
              <div className="row-between">
                <span className="muted">D1 database</span>
                <span className={`dot-status ${system.checks.database ? 'ok' : 'bad'}`}>
                  {system.checks.database ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              <div className="row-between">
                <span className="muted">R2 storage</span>
                <span className={`dot-status ${system.checks.storage ? 'ok' : 'bad'}`}>
                  {system.checks.storage ? 'Available' : 'Unavailable'}
                </span>
              </div>
              <div className="row-between">
                <span className="muted">Environment</span>
                <span className="badge">{system.environment}</span>
              </div>
              <div className="row-between">
                <span className="muted">Worker version</span>
                <span className="badge ltr">v{system.workerVersion}</span>
              </div>
              <div className="row-between">
                <span className="muted">Backup schedule</span>
                <span className="badge badge-mint">{system.backupSchedule}</span>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <Icon name="fileText" size={18} />
                  Recent activity
                </h3>
                <p>Latest actions in the audit log</p>
              </div>
              <Link to="/admin/audit" className="btn btn-ghost btn-sm">
                Log
              </Link>
            </div>
            <div className="panel-body flush">
              {audit.length === 0 ? (
                <div className="table-empty">No actions recorded yet.</div>
              ) : (
                <div className="admin-app-list">
                  {audit.map((entry) => (
                    <div key={entry.id} className="admin-app-row" style={{ padding: '11px 20px', gap: 10 }}>
                      <div className="grow">
                        <strong className="mono" style={{ fontSize: '0.8rem', direction: 'ltr', display: 'block', textAlign: 'left' }}>
                          {entry.action}
                        </strong>
                        <span style={{ fontSize: '0.76rem' }}>{formatDateTime(entry.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>
                <Icon name="bolt" size={18} />
                Quick actions
              </h3>
            </div>
            <div className="panel-body stack" style={{ gap: 8 }}>
              <Link to="/admin/apps" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                <Icon name="package" size={17} />
                Manage apps & versions
              </Link>
              <Link to="/admin/backups" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                <Icon name="archive" size={17} />
                Create backup now
              </Link>
              <Link to="/admin/settings" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                <Icon name="settings" size={17} />
                Edit site text & policy
              </Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
