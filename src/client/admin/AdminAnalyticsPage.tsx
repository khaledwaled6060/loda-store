import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { AppIcon } from '../components/AppIcon';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, LoadingBlock } from '../components/ui';
import { formatArabicDate, formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle } from '../state';

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

export function AdminAnalyticsPage() {
  useTitle('Analytics | Loda Store Admin');
  const [days, setDays] = useState(30);
  const result = useAsync(() => api.analytics(days), [days]);

  if (result.loading && !result.data) return <LoadingBlock label="Loading analytics…" />;
  if (result.error && !result.data) return <ErrorBlock message={result.error} onRetry={result.reload} />;
  if (!result.data) return null;

  const { totals, daily, topApps, topVersions, countries, recent, rangeDays } = result.data;
  const maxDaily = Math.max(1, ...daily.map((day) => day.downloads));
  const maxApp = Math.max(1, ...topApps.map((app) => Math.max(app.downloads, app.periodDownloads)));
  const maxCountry = Math.max(1, ...countries.map((item) => item.downloads));
  const today = daily[daily.length - 1];

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>Analytics</h2>
          <p>App and version downloads by day and country for the selected period. Downloads are counted when the file download starts.</p>
        </div>
        <div className="row">
          <div className="section-tabs" role="group" aria-label="Time range">
            {RANGES.map((range) => (
              <button
                key={range.days}
                type="button"
                className={`chip${days === range.days ? ' is-active' : ''}`}
                aria-pressed={days === range.days}
                onClick={() => setDays(range.days)}
              >
                {range.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-icon mint">
            <Icon name="download" size={21} />
          </span>
          <div className="stat-body">
            <span>Downloads in the last {rangeDays} days</span>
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
            <Icon name="layers" size={21} />
          </span>
          <div className="stat-body">
            <span>Total versions</span>
            <strong>{formatNumber(totals.versions)}</strong>
            <small>{formatNumber(totals.draftApps)} draft apps</small>
          </div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="chart" size={18} />
              Daily downloads over {rangeDays} days
            </h3>
            <p>Each bar represents one day in UTC. Empty bars are days with no downloads.</p>
          </div>
          <span className="badge badge-gold">
            Peak: {formatNumber(totals.periodDownloads === 0 ? 0 : maxDaily)} downloads/day
          </span>
        </div>
        <div className="panel-body">
          {totals.periodDownloads === 0 ? (
            <EmptyState
              icon="chart"
              title="No downloads in the selected period"
              description="Download charts appear here automatically as soon as visitors start downloading published apps from the store or feeds."
            />
          ) : (
            <>
              <div className="chart" role="img" aria-label={`Downloads over the last ${rangeDays} days`}>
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
                <span>{daily[Math.floor(daily.length / 2)] ? formatArabicDate(daily[Math.floor(daily.length / 2)].date) : ''}</span>
                <span>{today ? formatArabicDate(today.date) : ''}</span>
              </div>
            </>
          )}
        </div>
      </section>

      <div className="two-col" style={{ marginTop: 20 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="package" size={18} />
                Top apps
              </h3>
              <p>Total downloads and downloads in the selected period</p>
            </div>
          </div>
          <div className="panel-body">
            {topApps.length === 0 ? (
              <EmptyState icon="package" title="No download data yet" description="Add a published app and start sharing it." />
            ) : (
              <div className="bar-list">
                {topApps.map((app, index) => (
                  <div key={app.id} className="bar-item">
                    <div className="bar-item-head">
                      <div className="row" style={{ gap: 10, minWidth: 0 }}>
                        <span className="badge badge-muted">{index + 1}</span>
                        <AppIcon name={app.name} iconUrl={app.iconUrl} size={34} />
                        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                          <strong className="break">{app.name}</strong>
                          <span className="mono ltr" style={{ fontSize: '0.72rem' }}>
                            {app.slug}
                          </span>
                        </div>
                      </div>
                      <span>
                        <strong>{formatNumber(app.downloads)}</strong> total · {formatNumber(app.periodDownloads)} in period
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.max(3, Math.round((app.downloads / maxApp) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="globe" size={18} />
                Downloads by country
              </h3>
              <p>Based on the country code in the network header (may be unknown behind some networks)</p>
            </div>
          </div>
          <div className="panel-body">
            {countries.length === 0 ? (
              <EmptyState icon="globe" title="No country data yet" description="Country is recorded automatically on the first download." />
            ) : (
              <div className="bar-list">
                {countries.map((item) => (
                  <div key={item.country} className="bar-item">
                    <div className="bar-item-head">
                      <strong className="ltr">{item.country || 'Unknown'}</strong>
                      <span>{formatNumber(item.downloads)} downloads</span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.max(3, Math.round((item.downloads / maxCountry) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="two-col" style={{ marginTop: 20 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="layers" size={18} />
                Top versions
              </h3>
              <p>Versions ranked by total download count</p>
            </div>
          </div>
          <div className="panel-body flush">
            {topVersions.length === 0 ? (
              <div className="table-empty">No versions recorded yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>App</th>
                      <th>Version</th>
                      <th>Downloads</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topVersions.map((item) => (
                      <tr key={item.versionId}>
                        <td>
                          <strong>{item.appName}</strong>
                        </td>
                        <td>
                          <span className="badge ltr">v{item.version}</span>
                        </td>
                        <td className="num">{formatNumber(item.downloads)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="clock" size={18} />
                Recent downloads
              </h3>
              <p>Last 20 recorded downloads</p>
            </div>
            <Link to="/admin/audit" className="btn btn-ghost btn-sm">
              Audit Log
              <Icon name="arrowLeft" size={15} />
            </Link>
          </div>
          <div className="panel-body flush">
            {recent.length === 0 ? (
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
                    {recent.slice(0, 20).map((item) => (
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
    </>
  );
}
