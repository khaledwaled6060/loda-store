import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icons';
import { downloadManager, useDownloadRecord } from '../lib/download-manager';
import { formatEta, formatSpeed, formatTransferBytes, transferPercent } from '../lib/format-transfer';

export function DownloadButton({
  path,
  fileName,
  label = 'تنزيل',
  icon = 'download',
  variant = 'primary',
  size = 'lg',
  note,
  sha256,
  sizeBytes,
  appSlug,
  version,
}: {
  path: string;
  fileName?: string;
  label?: string;
  icon?: IconName;
  variant?: 'primary' | 'ghost' | 'soft';
  size?: 'md' | 'lg' | 'sm';
  note?: string;
  sha256?: string;
  sizeBytes?: number;
  appSlug?: string;
  version?: string;
}) {
  const record = useDownloadRecord(path);
  const status = record?.status ?? 'idle';
  const busy = status === 'queued' || status === 'verifying';
  const percent = record ? transferPercent(record.downloadedBytes, record.sizeBytes) : 0;

  const start = () => {
    downloadManager.start({
      path,
      fileName: fileName || path.split('/').pop() || 'app.ipa',
      sha256,
      sizeBytes,
      appSlug,
      version,
    });
  };

  const buttonClass = `btn btn-${variant}${size === 'lg' ? ' btn-lg' : size === 'sm' ? ' btn-sm' : ''}`;
  const statusMessage = (() => {
    if (!record) return null;
    switch (status) {
      case 'downloading':
        return `${formatTransferBytes(record.downloadedBytes, record.sizeBytes)} · ${formatSpeed(record.speedBps)}${record.etaSeconds !== null ? ` · متبقي ${formatEta(record.etaSeconds)}` : ''}`;
      case 'paused':
        return 'متوقف مؤقتًا — يمكنك الاستئناف من حيث توقّف.';
      case 'verifying':
        return 'جارٍ التحقق من بصمة SHA-256…';
      case 'completed':
        return record.verified ? 'تم التنزيل والتحقق من البصمة. التثبيت يتم عبر أداة التثبيت الجانبي.' : 'تم التنزيل. التثبيت يتم عبر أداة التثبيت الجانبي.';
      case 'native':
        return record.error || 'بدأ التنزيل في مدير تنزيلات المتصفح.';
      case 'error':
        return record.error || 'تعذّر إكمال التنزيل.';
      default:
        return 'جارٍ تجهيز التنزيل…';
    }
  })();

  return (
    <div className="stack download-widget" style={{ gap: 8, minWidth: 'min(100%, 260px)' }}>
      <div className="row gap-sm" style={{ flexWrap: 'wrap' }}>
        <button
          type="button"
          className={buttonClass}
          onClick={start}
          disabled={!path || busy || status === 'downloading'}
          aria-busy={busy || status === 'downloading'}
        >
          {busy ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <Icon name={status === 'completed' || status === 'native' ? 'checkCircle' : icon} size={19} />
          )}
          <span>
            {status === 'completed'
              ? 'تم التنزيل'
              : status === 'native'
                ? 'بدأ التنزيل'
                : busy
                  ? 'جارٍ التحقق…'
                  : status === 'downloading'
                    ? `جارٍ التنزيل ${percent}%`
                    : label}
          </span>
        </button>

        {status === 'downloading' ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => downloadManager.pause(path)}
            aria-label="إيقاف التنزيل مؤقتًا"
          >
            <Icon name="x" size={15} />
            إيقاف مؤقت
          </button>
        ) : null}

        {status === 'paused' ? (
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => downloadManager.resume(path)}
          >
            <Icon name="refresh" size={15} />
            استئناف
          </button>
        ) : null}

        {status === 'error' ? (
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => downloadManager.retry(path)}
          >
            <Icon name="refresh" size={15} />
            إعادة المحاولة
          </button>
        ) : null}
      </div>

      {status === 'downloading' || status === 'paused' || status === 'verifying' ? (
        <div
          className={`progress${status === 'verifying' ? ' progress-indeterminate' : ''}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={status === 'verifying' ? undefined : percent}
          aria-label="تقدّم التنزيل"
        >
          <div className="progress-bar" style={status === 'verifying' ? undefined : { width: `${percent}%` }} />
        </div>
      ) : null}

      {statusMessage ? (
        <span
          className={`field-hint${status === 'error' ? ' field-error' : ''}`}
          role={status === 'error' ? 'alert' : 'status'}
          style={
            status === 'completed' || status === 'native'
              ? { color: 'var(--success)' }
              : undefined
          }
        >
          {statusMessage}
          {status === 'completed' || status === 'native' ? (
            <>
              {' · '}
              <Link to="/downloads" style={{ color: 'inherit', fontWeight: 600, textDecoration: 'underline' }}>
                سجل التنزيلات
              </Link>
            </>
          ) : null}
        </span>
      ) : status === 'idle' && note ? (
        <span className="field-hint">{note}</span>
      ) : null}
    </div>
  );
}
