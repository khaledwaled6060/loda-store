import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { AppIcon } from '../components/AppIcon';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, LoadingBlock } from '../components/ui';
import { formatArabicDate, formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle } from '../state';

const RANGES = [
  { days: 7, label: '7 أيام' },
  { days: 14, label: '14 يومًا' },
  { days: 30, label: '30 يومًا' },
  { days: 90, label: '90 يومًا' },
];

export function AdminAnalyticsPage() {
  useTitle('التحليلات | لوحة إدارة لودا');
  const [days, setDays] = useState(30);
  const result = useAsync(() => api.analytics(days), [days]);

  if (result.loading && !result.data) return <LoadingBlock label="جارٍ تحميل التحليلات…" />;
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
          <h2>التحليلات</h2>
          <p>تنزيلات التطبيقات والإصدارات حسب اليوم والبلد خلال الفترة المحددة. تُحتسب التنزيلات عند بدء تحميل الملف.</p>
        </div>
        <div className="row">
          <div className="section-tabs" role="group" aria-label="الفترة الزمنية">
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
            تحديث
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-icon mint">
            <Icon name="download" size={21} />
          </span>
          <div className="stat-body">
            <span>تنزيلات آخر {rangeDays} يومًا</span>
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
            <Icon name="layers" size={21} />
          </span>
          <div className="stat-body">
            <span>إجمالي الإصدارات</span>
            <strong>{formatNumber(totals.versions)}</strong>
            <small>{formatNumber(totals.draftApps)} تطبيق مسودة</small>
          </div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="chart" size={18} />
              التنزيلات اليومية خلال {rangeDays} يومًا
            </h3>
            <p>كل عمود يمثّل يومًا واحدًا بتوقيت UTC. الأعمدة الفارغة أيام بلا تنزيلات.</p>
          </div>
          <span className="badge badge-gold">
            ذروة الفترة: {formatNumber(totals.periodDownloads === 0 ? 0 : maxDaily)} تنزيل/يوم
          </span>
        </div>
        <div className="panel-body">
          {totals.periodDownloads === 0 ? (
            <EmptyState
              icon="chart"
              title="لا توجد تنزيلات في الفترة المحددة"
              description="ستظهر هنا مخططات التنزيلات تلقائيًا بمجرد بدء الزوّار بتحميل التطبيقات المنشورة من المتجر أو المغذيات."
            />
          ) : (
            <>
              <div className="chart" role="img" aria-label={`مخطط تنزيلات آخر ${rangeDays} يومًا`}>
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
                التطبيقات الأكثر تنزيلًا
              </h3>
              <p>إجمالي التنزيلات وتنزيلات الفترة المحددة</p>
            </div>
          </div>
          <div className="panel-body">
            {topApps.length === 0 ? (
              <EmptyState icon="package" title="لا توجد بيانات تنزيل بعد" description="أضف تطبيقًا منشورًا وابدأ بمشاركته." />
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
                        <strong>{formatNumber(app.downloads)}</strong> إجمالي · {formatNumber(app.periodDownloads)} في الفترة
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
                التنزيلات حسب البلد
              </h3>
              <p>حسب رمز الدولة في ترويسة الشبكة (قد تكون غير معروفة خلف بعض الشبكات)</p>
            </div>
          </div>
          <div className="panel-body">
            {countries.length === 0 ? (
              <EmptyState icon="globe" title="لا توجد بيانات بلدان بعد" description="تُسجَّل الدولة تلقائيًا عند أول تنزيل." />
            ) : (
              <div className="bar-list">
                {countries.map((item) => (
                  <div key={item.country} className="bar-item">
                    <div className="bar-item-head">
                      <strong className="ltr">{item.country || 'غير معروف'}</strong>
                      <span>{formatNumber(item.downloads)} تنزيل</span>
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
                أكثر الإصدارات تنزيلًا
              </h3>
              <p>ترتيب الإصدارات حسب عدد التنزيلات الكلي</p>
            </div>
          </div>
          <div className="panel-body flush">
            {topVersions.length === 0 ? (
              <div className="table-empty">لا توجد إصدارات مسجّلة بعد.</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>التطبيق</th>
                      <th>الإصدار</th>
                      <th>التنزيلات</th>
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
                أحدث التنزيلات
              </h3>
              <p>آخر 20 عملية تنزيل مسجّلة</p>
            </div>
            <Link to="/admin/audit" className="btn btn-ghost btn-sm">
              سجل النشاط
              <Icon name="arrowLeft" size={15} />
            </Link>
          </div>
          <div className="panel-body flush">
            {recent.length === 0 ? (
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
                    {recent.slice(0, 20).map((item) => (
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
    </>
  );
}
