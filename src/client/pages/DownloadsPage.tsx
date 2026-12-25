import { Link } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { EmptyState } from '../components/ui';
import { downloadManager, useDownloadRecords, type DownloadRecord } from '../lib/download-manager';
import { formatEta, formatSpeed, formatTransferBytes, transferPercent } from '../lib/format-transfer';
import { formatBytes, formatDateTime } from '../../shared/format';
import { useMeta, useTitle } from '../state';

const STATUS_LABEL: Record<DownloadRecord['status'], string> = {
  queued: 'Queued',
  downloading: 'Downloading',
  paused: 'Paused',
  verifying: 'Verifying',
  completed: 'Completed & verified',
  native: 'Handled by browser',
  error: 'Failed',
};

function statusTone(status: DownloadRecord['status']): string {
  if (status === 'completed') return 'badge badge-mint';
  if (status === 'error') return 'badge';
  if (status === 'downloading') return 'badge badge-gold';
  return 'badge badge-muted';
}

export function DownloadsPage() {
  const { meta } = useMeta();
  useTitle(`Downloads | ${meta?.siteName ?? 'Loda Store'}`);
  const records = useDownloadRecords();
  const totalBytes = records.reduce((sum, item) => sum + Math.max(item.downloadedBytes, 0), 0);
  const completed = records.filter((item) => item.status === 'completed' || item.status === 'native').length;
  const active = records.filter((item) => item.status === 'downloading' || item.status === 'paused').length;

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">Download manager</span>
        <h1>Downloads</h1>
        <p>
          Track IPA downloads here with speed, time remaining, and SHA-256 verification. Downloading does not install the app;
          install packages through AltStore, SideStore, Feather, or ESign.
        </p>
      </div>

      <div className="download-summary">
        <div className="card">
          <strong>{records.length}</strong>
          <span>Total records</span>
        </div>
        <div className="card">
          <strong>{completed}</strong>
          <span>Completed downloads</span>
        </div>
        <div className="card">
          <strong>{active}</strong>
          <span>Active or paused</span>
        </div>
        <div className="card">
          <strong>{formatBytes(totalBytes)}</strong>
          <span>Data transferred this session</span>
        </div>
      </div>

      {records.length > 0 ? (
        <div className="row-between" style={{ marginBottom: 14 }}>
          <span className="field-hint">Records are stored locally on your device only and are never sent to the server.</span>
          {completed > 0 ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void downloadManager.clearCompleted()}
            >
              <Icon name="trash" size={15} />
              Clear completed
            </button>
          ) : null}
        </div>
      ) : null}

      {records.length === 0 ? (
        <EmptyState
          icon="download"
          title="No downloads yet"
          description="When you download an app from the store, its progress, speed, and hash verification will appear here."
          action={<Link to="/apps" className="btn btn-primary">Browse Apps</Link>}
        />
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          {records.map((record) => {
            const percent = transferPercent(record.downloadedBytes, record.sizeBytes);
            return (
              <article key={record.id} className="download-record">
                <div className="download-record-main">
                  <div className="row gap-sm" style={{ flexWrap: 'wrap' }}>
                    <strong>{record.fileName}</strong>
                    <span className={statusTone(record.status)}>{STATUS_LABEL[record.status]}</span>
                    {record.verified === true ? (
                      <span className="badge badge-mint">
                        <Icon name="shieldCheck" size={12} />
                        SHA-256 matched
                      </span>
                    ) : null}
                  </div>
                  <small>
                    {formatTransferBytes(record.downloadedBytes, record.sizeBytes)}
                    {record.status === 'downloading' && record.speedBps > 0
                      ? ` · ${formatSpeed(record.speedBps)}${record.etaSeconds !== null ? ` · ${formatEta(record.etaSeconds)} left` : ''}`
                      : ''}
                    {` · ${formatDateTime(record.updatedAt)}`}
                  </small>
                  {record.error ? (
                    <small style={{ color: 'var(--danger)' }}>{record.error}</small>
                  ) : null}
                  {record.status === 'downloading' || record.status === 'paused' || record.status === 'verifying' ? (
                    <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                      <div className="progress-bar" style={{ width: `${percent}%` }} />
                    </div>
                  ) : null}
                </div>
                <div className="download-record-actions">
                  {record.status === 'downloading' ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadManager.pause(record.path)}>
                      <Icon name="pause" size={14} />
                      Pause
                    </button>
                  ) : null}
                  {record.status === 'paused' ? (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => downloadManager.resume(record.path)}>
                      <Icon name="refresh" size={14} />
                      Resume
                    </button>
                  ) : null}
                  {record.status === 'error' ? (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => downloadManager.retry(record.path)}>
                      <Icon name="refresh" size={14} />
                      Retry
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void downloadManager.remove(record.path)}
                    aria-label={`Remove ${record.fileName} from history`}
                  >
                    <Icon name="trash" size={14} />
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
