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
  useTitle('نظرة عامة | لوحة إدارة لودا');
  const result = useAsync<OverviewData>(async () => {
    const [analytics, system, audit] = await Promise.all([
      api.analytics(30),
      api.system(),
      api.audit(8),
    ]);
    return { analytics, system, audit: audit.items };
  }, []);

  if (result.loading && !result.data) return <LoadingBlock label="جارٍ تحميل لوحة التحكم…" />;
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
          <h2>أهلًا بك في لوحة إدارة لودا</h2>
          <p>نظرة سريعة على الكتالوج، التنزيلات آخر 30 يومًا، حالة التخزين وآخر الإجراءات الإدارية.</p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            تحديث
          </button>
          <Link to="/admin/apps/new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={16} />
            إضافة تطبيق
          </Link>
        </div>
      </div>

      {totals.apps === 0 ? (
        <div className="alert alert-info">
          <Icon name="info" size={18} />
          <div>
            <strong>الكتالوج فارغ حاليًا.</strong> هذا هو الوضع الافتراضي الآمن: لا تُنشر تطبيقات وهمية أو نسخ غير مصرّح
            بها. أضف أول تطبيق تملك ترخيص توزيعه، وارفع أيقونته وملف IPA ليبدأ ظهوره في المتجر والمغذيات.{' '}
            <Link to="/admin/apps/new" style={{ color: 'var(--accent-text)', fontWeight: 700 }}>
              إضافة تطبيق الآن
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
            <span>تطبيقات منشورة</span>
            <strong>{formatNumber(totals.publishedApps)}</strong>
            <small>من إجمالي {formatNumber(totals.apps)} تطبيق</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="edit" size={21} />
          </span>
          <div className="stat-body">
            <span>مسودات</span>
            <strong>{formatNumber(totals.draftApps)}</strong>
            <small>{formatNumber(totals.versions)} إصدار مخزّن</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon mint">
            <Icon name="download" size={21} />
          </span>
          <div className="stat-body">
            <span>تنزيلات آخر 30 يومًا</span>
            <strong>{formatNumber(totals.periodDownloads)}</strong>
            <small>اليوم: {formatNumber(totals.downloadsToday)} تنزيل</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="trending" size={21} />
          </span>
          <div className="stat-body">
            <span>إجمالي التنزيلات</span>
            <strong>{formatNumber(totals.downloads)}</strong>
            <small>منذ إطلاق المتجر</small>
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
                  التنزيلات خلال 30 يومًا
                </h3>
                <p>كل عمود يمثّل يومًا واحدًا بتوقيت UTC</p>
              </div>
              <span className="badge badge-gold">
                اليوم: {formatNumber(today?.downloads ?? 0)} تنزيل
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
                    لا توجد تنزيلات في هذه الفترة بعد. ستظهر هنا تلقائيًا مع أول عملية تنزيل.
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
                          {formatArabicDate(day.date)}: {formatNumber(day.downloads)} تنزيل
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
                  أحدث التنزيلات
                </h3>
                <p>آخر 15 عملية تنزيل مسجّلة</p>
              </div>
              <Link to="/admin/analytics" className="btn btn-ghost btn-sm">
                التحليلات الكاملة
                <Icon name="arrowLeft" size={15} />
              </Link>
            </div>
            <div className="panel-body flush">
              {analytics.recent.length === 0 ? (
                <div className="table-empty">لا توجد عمليات تنزيل مسجّلة بعد.</div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>التطبيق</th>
                        <th>الإصدار</th>
                        <th>البلد</th>
                        <th>الوقت</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.recent.slice(0, 8).map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.appName}</strong>
                          </td>
                          <td className="ltr">{item.version}</td>
                          <td>{item.country || 'غير معروف'}</td>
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
                  حالة النظام
                </h3>
                <p>فحص مباشر للتخزين وقاعدة البيانات</p>
              </div>
              <Link to="/admin/system" className="btn btn-ghost btn-sm">
                التفاصيل
              </Link>
            </div>
            <div className="panel-body stack" style={{ gap: 12 }}>
              <div className="row-between">
                <span className="muted">قاعدة بيانات D1</span>
                <span className={`dot-status ${system.checks.database ? 'ok' : 'bad'}`}>
                  {system.checks.database ? 'متصلة' : 'غير متصلة'}
                </span>
              </div>
              <div className="row-between">
                <span className="muted">تخزين R2</span>
                <span className={`dot-status ${system.checks.storage ? 'ok' : 'bad'}`}>
                  {system.checks.storage ? 'متاح' : 'غير متاح'}
                </span>
              </div>
              <div className="row-between">
                <span className="muted">البيئة</span>
                <span className="badge">{system.environment}</span>
              </div>
              <div className="row-between">
                <span className="muted">إصدار Worker</span>
                <span className="badge ltr">v{system.workerVersion}</span>
              </div>
              <div className="row-between">
                <span className="muted">جدول النسخ الاحتياطي</span>
                <span className="badge badge-mint">{system.backupSchedule}</span>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <Icon name="fileText" size={18} />
                  آخر النشاطات
                </h3>
                <p>أحدث الإجراءات في سجل التدقيق</p>
              </div>
              <Link to="/admin/audit" className="btn btn-ghost btn-sm">
                السجل
              </Link>
            </div>
            <div className="panel-body flush">
              {audit.length === 0 ? (
                <div className="table-empty">لا توجد إجراءات مسجّلة بعد.</div>
              ) : (
                <div className="admin-app-list">
                  {audit.map((entry) => (
                    <div key={entry.id} className="admin-app-row" style={{ padding: '11px 20px', gap: 10 }}>
                      <div className="grow">
                        <strong className="mono" style={{ fontSize: '0.8rem', direction: 'ltr', display: 'block', textAlign: 'right' }}>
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
                إجراءات سريعة
              </h3>
            </div>
            <div className="panel-body stack" style={{ gap: 8 }}>
              <Link to="/admin/apps" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                <Icon name="package" size={17} />
                إدارة التطبيقات والإصدارات
              </Link>
              <Link to="/admin/backups" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                <Icon name="archive" size={17} />
                إنشاء نسخة احتياطية الآن
              </Link>
              <Link to="/admin/settings" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                <Icon name="settings" size={17} />
                تعديل نصوص الموقع والسياسة
              </Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
