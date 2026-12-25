import { Link, useParams } from 'react-router-dom';
import { useState, type CSSProperties } from 'react';
import { api } from '../api';
import { AppIcon } from '../components/AppIcon';
import { AppCard, FavoriteButton } from '../components/AppCards';
import { DownloadButton } from '../components/DownloadButton';
import { Icon } from '../components/Icons';
import { CopyButton, EmptyState, ErrorBlock, LoadingBlock } from '../components/ui';
import { formatBytes, formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useAuth, useMeta, useTitle, useToast } from '../state';

export function AppDetailPage() {
  const { slug = '' } = useParams();
  const { meta } = useMeta();
  const { admin } = useAuth();
  const toast = useToast();
  const [tracking, setTracking] = useState(false);
  const result = useAsync(() => api.app(slug), [slug]);
  const app = result.data;
  const related = useAsync(async () => {
    if (!result.data) return [];
    const data = await api.apps({ category: result.data.category?.slug, sort: 'downloads', limit: 6 });
    return data.items.filter((item) => item.id !== result.data?.id).slice(0, 4);
  }, [result.data?.id, result.data?.category?.slug]);
  useTitle(app ? `${app.name} | ${meta?.siteName ?? 'متجر لودا'}` : 'تفاصيل التطبيق | متجر لودا');

  if (result.loading && !result.data) {
    return (
      <div className="container">
        <LoadingBlock label="جارٍ تحميل التطبيق…" />
      </div>
    );
  }

  if (result.error) {
    const notFound = result.error.includes('غير موجود');
    return (
      <div className="container">
        <div className="notfound">
          <span className="empty-icon" style={{ width: 72, height: 72, borderRadius: 24 }}>
            <Icon name={notFound ? 'package' : 'alertTriangle'} size={30} />
          </span>
          <h1>{notFound ? 'التطبيق غير موجود أو غير منشور' : 'تعذّر تحميل التطبيق'}</h1>
          <p>{notFound ? 'ربما تغيّر الرابط أو أن التطبيق لم يُنشر بعد.' : result.error}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            {notFound ? null : (
              <button type="button" className="btn btn-primary" onClick={result.reload}>
                <Icon name="refresh" size={17} />
                إعادة المحاولة
              </button>
            )}
            <Link to="/apps" className="btn btn-ghost">
              <Icon name="grid" size={17} />
              كل التطبيقات
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!app) return null;

  const latest = app.versions[0];
  const style = { ['--tint' as string]: app.tintColor || '#f5b942' } as CSSProperties;
  const fileBase = `${app.slug}-${app.version}.ipa`;

  const trackApp = async () => {
    setTracking(true);
    try {
      await api.createUserApp({ appId: app.id });
      toast.success('أُضيف التطبيق إلى «تطبيقاتي».');
    } catch (error) {
      toast.error(error);
    } finally {
      setTracking(false);
    }
  };

  return (
    <div className="container">
      <nav className="row" style={{ paddingTop: 20, fontSize: '0.84rem', color: 'var(--faint)' }} aria-label="مسار التنقّل">
        <Link to="/" className="muted">الرئيسية</Link>
        <Icon name="chevronLeft" size={14} />
        <Link to="/apps" className="muted">التطبيقات</Link>
        <Icon name="chevronLeft" size={14} />
        <span style={{ color: 'var(--text)' }}>{app.name}</span>
      </nav>

      <section className="detail-hero" style={style}>
        <div className="detail-top">
          <AppIcon name={app.name} iconUrl={app.iconUrl} tintColor={app.tintColor} size={112} />
          <div className="detail-info">
            <div className="detail-badges">
              {app.category ? (
                <Link to={`/apps?category=${encodeURIComponent(app.category.slug)}`} className="badge badge-gold">
                  {app.category.nameAr}
                </Link>
              ) : null}
              {app.featured ? (
                <span className="badge badge-mint">
                  <Icon name="sparkles" size={12} />
                  اختيار لودا
                </span>
              ) : null}
              <span className="badge ltr">v{app.version}</span>
            </div>
            <h1>{app.name}</h1>
            {app.nameEn ? <span className="muted ltr" style={{ fontSize: '0.86rem', textAlign: 'right' }}>{app.nameEn}</span> : null}
            <span className="detail-dev">{app.developerName}</span>
            {app.subtitle ? <p className="detail-sub">{app.subtitle}</p> : null}

            <div className="detail-actions">
              <DownloadButton
                path={app.downloadPath}
                fileName={fileBase}
                label={`تنزيل IPA — ${formatBytes(app.sizeBytes)}`}
                sha256={latest?.sha256}
                sizeBytes={app.sizeBytes}
                appSlug={app.slug}
                version={app.version}
              />
              <FavoriteButton id={app.id} name={app.name} />
              {admin ? (
                <button type="button" className="btn btn-ghost" disabled={tracking} onClick={() => void trackApp()}>
                  <Icon name="bookmark" size={17} />
                  {tracking ? 'جارٍ الإضافة…' : 'أضف إلى تطبيقاتي'}
                </button>
              ) : null}
              <Link to="/feeds" className="btn btn-ghost">
                <Icon name="rss" size={17} />
                التثبيت عبر أداتك
              </Link>
              {app.sourceUrl ? (
                <a href={app.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                  <Icon name="external" size={17} />
                  المصدر الرسمي
                </a>
              ) : null}
            </div>
          </div>
        </div>

        <div className="fact-grid">
          <div className="fact">
            <span>أحدث إصدار</span>
            <strong className="ltr" style={{ display: 'inline-block' }}>v{app.version}{app.build ? ` (${app.build})` : ''}</strong>
          </div>
          <div className="fact">
            <span>حجم الملف</span>
            <strong>{formatBytes(app.sizeBytes)}</strong>
          </div>
          <div className="fact">
            <span>الحد الأدنى لـ iOS</span>
            <strong className="ltr" style={{ display: 'inline-block' }}>{app.minOs ? `iOS ${app.minOs}+` : 'غير محدد'}</strong>
          </div>
          <div className="fact">
            <span>مرات التنزيل</span>
            <strong>{formatNumber(app.downloadCount)}</strong>
          </div>
        </div>
      </section>

      <div className="detail-body">
        <div className="stack" style={{ gap: 20 }}>
          {app.screenshots.length > 0 ? (
            <section className="card card-pad">
              <div className="editor-section-title">
                <Icon name="image" size={18} />
                لقطات الشاشة
              </div>
              <div className="screenshots">
                {app.screenshots.map((shot) => (
                  <figure key={shot.id} className="screenshot" style={{ margin: 0 }}>
                    <img
                      src={shot.url}
                      alt={shot.caption || `لقطة من ${app.name}`}
                      loading="lazy"
                      decoding="async"
                      {...(shot.width ? { width: shot.width } : {})}
                      {...(shot.height ? { height: shot.height } : {})}
                    />
                    {shot.caption ? <figcaption>{shot.caption}</figcaption> : null}
                  </figure>
                ))}
              </div>
            </section>
          ) : null}

          <section className="card card-pad">
            <div className="editor-section-title">
              <Icon name="fileText" size={18} />
              عن التطبيق
            </div>
            <p className="prose">
              {app.description?.trim() || app.subtitle || 'لم يضف المطوّر وصفًا تفصيليًا لهذا التطبيق بعد.'}
            </p>
          </section>

          <section className="card card-pad">
            <div className="row-between" style={{ marginBottom: 14 }}>
              <div className="editor-section-title" style={{ marginBottom: 0 }}>
                <Icon name="layers" size={18} />
                الإصدارات المتاحة
              </div>
              <span className="badge badge-muted">{formatNumber(app.versions.length)} إصدار منشور</span>
            </div>
            <div className="version-list">
              {app.versions.map((version, index) => (
                <article key={version.id} className={`version-item${index === 0 ? ' is-latest' : ''}`}>
                  <div className="version-main">
                    <strong>
                      <span className="ltr">الإصدار {version.version}</span>
                      {version.build ? <span className="badge ltr">بناء {version.build}</span> : null}
                      {index === 0 ? <span className="badge badge-gold">الأحدث</span> : null}
                    </strong>
                    <span>
                      {formatBytes(version.sizeBytes)}
                      {version.minOs ? ` · يتطلب iOS ${version.minOs}+` : ''}
                      {version.publishedAt ? ` · ${formatDateTime(version.publishedAt)}` : ''}
                      {` · ${formatNumber(version.downloadCount)} تنزيل`}
                    </span>
                    {version.changelog ? (
                      <details style={{ marginTop: 6 }}>
                        <summary style={{ cursor: 'pointer', fontSize: '0.82rem', color: 'var(--accent-text)', fontWeight: 600 }}>
                          ما الجديد في هذا الإصدار؟
                        </summary>
                        <p className="version-note">{version.changelog}</p>
                      </details>
                    ) : null}
                  </div>
                  <DownloadButton
                    path={version.downloadPath}
                    fileName={`${app.slug}-${version.version}.ipa`}
                    label={`تنزيل ${version.version}`}
                    icon="download"
                    variant={index === 0 ? 'primary' : 'ghost'}
                    size="sm"
                    sha256={version.sha256}
                    sizeBytes={version.sizeBytes}
                    appSlug={app.slug}
                    version={version.version}
                  />
                </article>
              ))}
            </div>
          </section>
        </div>

        <aside className="stack" style={{ gap: 16 }}>
          <section className="card card-pad">
            <div className="editor-section-title">
              <Icon name="info" size={18} />
              معلومات التطبيق
            </div>
            <div className="info-list">
              <div className="info-row">
                <span>المطوّر</span>
                <strong>{app.developerName}</strong>
              </div>
              <div className="info-row">
                <span>معرّف الحزمة</span>
                <strong className="mono ltr" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {app.bundleId}
                  <CopyButton value={app.bundleId} iconOnly className="btn btn-ghost btn-sm" label="نسخ معرّف الحزمة" />
                </strong>
              </div>
              <div className="info-row">
                <span>التصنيف</span>
                <strong>{app.category?.nameAr ?? 'غير مصنّف'}</strong>
              </div>
              <div className="info-row">
                <span>الإصدار الحالي</span>
                <strong className="ltr">{app.version}{app.build ? ` (${app.build})` : ''}</strong>
              </div>
              <div className="info-row">
                <span>المنصة</span>
                <strong>iOS / iPadOS</strong>
              </div>
              <div className="info-row">
                <span>عدد الإصدارات</span>
                <strong>{formatNumber(app.versions.length)}</strong>
              </div>
              <div className="info-row">
                <span>آخر تحديث</span>
                <strong>{formatDateTime(app.updatedAt)}</strong>
              </div>
              {latest?.sha256 ? (
                <div className="info-row">
                  <span>بصمة SHA-256</span>
                  <strong className="mono ltr" style={{ fontSize: '0.74rem' }} title={latest.sha256}>
                    {latest.sha256.slice(0, 12)}…{latest.sha256.slice(-8)}
                  </strong>
                </div>
              ) : null}
            </div>
          </section>

          {app.licenseNote ? (
            <div className="notice-box">
              <Icon name="fileText" size={18} />
              <div>
                <strong>الترخيص وإذن التوزيع:</strong> {app.licenseNote}
              </div>
            </div>
          ) : null}

          <div className="notice-box" style={{ background: 'var(--mint-soft)', borderColor: 'rgba(60, 203, 181, 0.3)' }}>
            <Icon name="shieldCheck" size={18} style={{ color: 'var(--mint)' }} />
            <div>
              <strong>ملاحظة التوافق:</strong>{' '}
              {meta?.compatibilityNotice ??
                'توافق التطبيق يعتمد على إصدار iOS لديك وشهادة التوقيع وأداة التثبيت الجانبي، وتُوقَّع الملفات محليًا على جهازك.'}
            </div>
          </div>

          <div className="notice-box">
            <Icon name="shield" size={18} />
            <div>
              <strong>سياسة المحتوى:</strong>{' '}
              {meta?.sourcePolicy ??
                'لا يستضيف متجر لودا نسخًا مقرصنة أو معدّلة دون تصريح.'}{' '}
              <Link to="/legal" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
                اقرأ المزيد
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {related.data && related.data.length > 0 ? (
        <section className="section" style={{ paddingTop: 28 }}>
          <div className="section-head">
            <div>
              <span className="eyebrow">قد يعجبك أيضًا</span>
              <h2>تطبيقات ذات صلة</h2>
            </div>
            <Link to={`/apps?category=${encodeURIComponent(app.category?.slug ?? '')}`} className="btn btn-ghost btn-sm">
              المزيد في التصنيف
              <Icon name="chevronLeft" size={15} />
            </Link>
          </div>
          <div className="app-grid">
            {related.data.map((item) => (
              <AppCard key={item.id} app={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
