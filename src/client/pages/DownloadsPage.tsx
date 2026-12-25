import { Link } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { EmptyState } from '../components/ui';
import { downloadManager, useDownloadRecords, type DownloadRecord } from '../lib/download-manager';
import { formatEta, formatSpeed, formatTransferBytes, transferPercent } from '../lib/format-transfer';
import { formatBytes, formatDateTime } from '../../shared/format';
import { useMeta, useTitle } from '../state';

const STATUS_LABEL: Record<DownloadRecord['status'], string> = {
  queued: 'قيد التجهيز',
  downloading: 'جارٍ التنزيل',
  paused: 'متوقف مؤقتًا',
  verifying: 'جارٍ التحقق',
  completed: 'مكتمل ومُتحقَّق',
  native: 'موكَّل للمتصفح',
  error: 'فشل',
};

function statusTone(status: DownloadRecord['status']): string {
  if (status === 'completed') return 'badge badge-mint';
  if (status === 'error') return 'badge';
  if (status === 'downloading') return 'badge badge-gold';
  return 'badge badge-muted';
}

export function DownloadsPage() {
  const { meta } = useMeta();
  useTitle(`سجل التنزيلات | ${meta?.siteName ?? 'متجر لودا'}`);
  const records = useDownloadRecords();
  const totalBytes = records.reduce((sum, item) => sum + Math.max(item.downloadedBytes, 0), 0);
  const completed = records.filter((item) => item.status === 'completed' || item.status === 'native').length;
  const active = records.filter((item) => item.status === 'downloading' || item.status === 'paused').length;

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">مدير التنزيلات</span>
        <h1>سجل التنزيلات</h1>
        <p>
          تابع تنزيلات IPA من هذه الصفحة مع السرعة والوقت المتبقي والتحقق من بصمة SHA-256. التنزيل لا يعني التثبيت؛
          تُثبَّت الحزم عبر AltStore أو SideStore أو Feather أو ESign.
        </p>
      </div>

      <div className="download-summary">
        <div className="card">
          <strong>{records.length}</strong>
          <span>إجمالي السجلات</span>
        </div>
        <div className="card">
          <strong>{completed}</strong>
          <span>تنزيلات مكتملة</span>
        </div>
        <div className="card">
          <strong>{active}</strong>
          <span>نشطة أو متوقفة</span>
        </div>
        <div className="card">
          <strong>{formatBytes(totalBytes)}</strong>
          <span>حجم البيانات المنقولة في هذه الجلسة</span>
        </div>
      </div>

      {records.length > 0 ? (
        <div className="row-between" style={{ marginBottom: 14 }}>
          <span className="field-hint">تُحفظ السجلات محليًا على جهازك فقط ولا تُرسل إلى الخادم.</span>
          {completed > 0 ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void downloadManager.clearCompleted()}
            >
              <Icon name="trash" size={15} />
              مسح المكتملة
            </button>
          ) : null}
        </div>
      ) : null}

      {records.length === 0 ? (
        <EmptyState
          icon="download"
          title="لا توجد تنزيلات بعد"
          description="عند تنزيل تطبيق من المتجر سيظهر هنا تقدّم التنزيل والسرعة والتحقق من البصمة."
          action={<Link to="/apps" className="btn btn-primary">تصفّح التطبيقات</Link>}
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
                        SHA-256 مطابقة
                      </span>
                    ) : null}
                  </div>
                  <small>
                    {formatTransferBytes(record.downloadedBytes, record.sizeBytes)}
                    {record.status === 'downloading' && record.speedBps > 0
                      ? ` · ${formatSpeed(record.speedBps)}${record.etaSeconds !== null ? ` · متبقي ${formatEta(record.etaSeconds)}` : ''}`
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
                      إيقاف مؤقت
                    </button>
                  ) : null}
                  {record.status === 'paused' ? (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => downloadManager.resume(record.path)}>
                      <Icon name="refresh" size={14} />
                      استئناف
                    </button>
                  ) : null}
                  {record.status === 'error' ? (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => downloadManager.retry(record.path)}>
                      <Icon name="refresh" size={14} />
                      إعادة المحاولة
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void downloadManager.remove(record.path)}
                    aria-label={`حذف ${record.fileName} من السجل`}
                  >
                    <Icon name="trash" size={14} />
                    حذف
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
