import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { PublicAppListResponse } from '../../shared/types';
import { api } from '../api';
import { AppCard, CategoryTile, FeaturedCard } from '../components/AppCards';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, LoadingBlock } from '../components/ui';
import { useAsync, useMeta, useTitle } from '../state';

const TOOLS = [
  { id: 'altstore', name: 'AltStore', icon: 'shieldCheck' as const, sub: 'مغذى AltStore/SideStore' },
  { id: 'sidestore', name: 'SideStore', icon: 'smartphone' as const, sub: 'نفس المغذى المتوافق' },
  { id: 'feather', name: 'Feather', icon: 'sparkles' as const, sub: 'مغذى Feather/ESign' },
  { id: 'esign', name: 'ESign', icon: 'package' as const, sub: 'ملف JSON متوافق' },
];

const TRUST = [
  {
    icon: 'rss' as const,
    title: 'مغذيات جاهزة للتثبيت الجانبي',
    text: 'أضف المتجر بضغطة واحدة إلى AltStore أو SideStore أو Feather وESign، وتُولَّد المغذيات مباشرة من الكتالوج المنشور.',
  },
  {
    icon: 'shieldCheck' as const,
    title: 'تحقق تقني من كل ملف IPA',
    text: 'يفحص الخادم بنية الملف وبصمة SHA-256 ومعرّف الحزمة قبل قبول أي إصدار، ولا يُنشر إلا ما يجتاز التحقق.',
  },
  {
    icon: 'fileText' as const,
    title: 'سياسة محتوى واضحة',
    text: 'لا نستضيف نسخًا مقرصنة أو معدّلة دون تصريح. يُنشر فقط ما يملك ترخيصًا يسمح بإعادة التوزيع أو إذنًا صريحًا من صاحب الحقوق.',
  },
];

export function HomePage() {
  const { meta, loading: metaLoading, error: metaError, refresh } = useMeta();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  useTitle(meta ? `${meta.siteName} | ${meta.tagline}` : 'متجر لودا | تطبيقات iOS المصرّح بها');

  const catalog = useAsync<{
    featured: PublicAppListResponse;
    latest: PublicAppListResponse;
    popular: PublicAppListResponse;
  }>(async () => {
    const [featured, latest, popular] = await Promise.all([
      api.apps({ featured: true, sort: 'featured', limit: 6 }),
      api.apps({ sort: 'newest', limit: 8 }),
      api.apps({ sort: 'downloads', limit: 8 }),
    ]);
    return { featured, latest, popular };
  }, []);

  const totalApps = meta?.stats.apps ?? catalog.data?.latest.total ?? 0;
  const hasApps = totalApps > 0;
  const featured = catalog.data?.featured.items ?? [];
  const latest = catalog.data?.latest.items ?? [];
  const popular = catalog.data?.popular.items ?? [];

  const headline = useMemo(() => {
    const tagline = meta?.tagline ?? 'تطبيقات iOS المصرّح بها، في مكان واحد أنيق.';
    const parts = tagline.split('،');
    if (parts.length > 1) {
      return { main: `${parts[0]}،`, accent: parts.slice(1).join('،').trim() };
    }
    return { main: tagline, accent: '' };
  }, [meta?.tagline]);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/apps?q=${encodeURIComponent(trimmed)}` : '/apps');
  };

  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">{meta?.heroEyebrow ?? 'متجر عربي أولًا لتطبيقات iOS'}</span>
              <h1>
                {headline.main}{' '}
                {headline.accent ? <span className="accent">{headline.accent}</span> : null}
              </h1>
              <p className="lead">
                {meta?.description ??
                  'متجر لودا منصة عربية أولًا لاستعراض وتنزيل تطبيقات iOS المصرّح بها، مع مصادر جاهزة لـ AltStore وSideStore وFeather وESign.'}
              </p>

              <form className="hero-search" role="search" onSubmit={onSearch}>
                <Icon name="search" size={19} />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="ابحث باسم التطبيق أو المطوّر أو المعرّف…"
                  aria-label="البحث في المتجر"
                />
              </form>

              <div className="hero-actions">
                <Link to="/apps" className="btn btn-primary btn-lg">
                  <Icon name="grid" size={19} />
                  استعرض التطبيقات
                </Link>
                <Link to="/feeds" className="btn btn-ghost btn-lg">
                  <Icon name="rss" size={19} />
                  أضف المغذيات إلى أداتك
                </Link>
              </div>

              <div className="hero-stats" aria-label="إحصاءات المتجر">
                <div className="hero-stat">
                  <strong>{meta?.stats.apps ?? 0}</strong>
                  <span>تطبيق منشور</span>
                </div>
                <div className="hero-stat">
                  <strong>{meta?.stats.versions ?? 0}</strong>
                  <span>إصدار متاح</span>
                </div>
                <div className="hero-stat">
                  <strong>{meta?.stats.downloads ?? 0}</strong>
                  <span>عملية تنزيل</span>
                </div>
              </div>
            </div>

            <div className="hero-art" aria-hidden="true">
              <div className="hero-orb" />
              <div className="hero-panel">
                <div className="hero-panel-top">
                  <img className="hero-panel-icon" src="/assets/loda-icon.png" alt="" width={66} height={66} />
                  <div>
                    <div className="hero-panel-title">{meta?.siteName ?? 'متجر لودا'}</div>
                    <div className="hero-panel-sub">LODA · IPA STORE</div>
                  </div>
                </div>
                <p className="hero-panel-tagline">
                  {meta?.tagline ?? 'تطبيقات iOS المصرّح بها، في مكان واحد أنيق.'}
                </p>
                <div className="hero-panel-rows">
                  <div className="hero-panel-row">
                    <span>
                      <Icon name="rss" size={15} />
                      AltStore / SideStore
                    </span>
                    <strong className="ok">
                      <Icon name="checkCircle" size={15} />
                      جاهز
                    </strong>
                  </div>
                  <div className="hero-panel-row">
                    <span>
                      <Icon name="sparkles" size={15} />
                      Feather / ESign
                    </span>
                    <strong className="ok">
                      <Icon name="checkCircle" size={15} />
                      جاهز
                    </strong>
                  </div>
                  <div className="hero-panel-row">
                    <span>
                      <Icon name="shieldCheck" size={15} />
                      سياسة النشر
                    </span>
                    <strong>
                      <Icon name="shield" size={15} />
                      مصرّح فقط
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 8 }}>
        <div className="container">
          <div className="feed-strip">
            {TOOLS.map((tool) => (
              <Link key={tool.id} to={`/feeds#${tool.id}`} className="feed-pill">
                <span className="feed-pill-icon">
                  <Icon name={tool.icon} size={20} />
                </span>
                <span>
                  <strong>{tool.name}</strong>
                  <span>{tool.sub}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 12 }}>
        <div className="container">
          {metaError && !meta ? (
            <ErrorBlock message={metaError} onRetry={refresh} />
          ) : catalog.loading && metaLoading && !catalog.data ? (
            <LoadingBlock label="جارٍ تجهيز المتجر…" />
          ) : catalog.error ? (
            <ErrorBlock message={catalog.error} onRetry={catalog.reload} />
          ) : !hasApps ? (
            <EmptyState
              icon="package"
              title="المتجر جاهز، والكتالوج قيد التجهيز"
              description={
                <>
                  لا توجد تطبيقات منشورة بعد. يُنشر في متجر لودا فقط ما يملك ترخيصًا يسمح بإعادة التوزيع أو
                  إذنًا صريحًا من صاحب الحقوق، ولا نضيف أي روابط أو نسخًا غير مصرّح بها.
                  <br />
                  إن كنت مطوّرًا أو صاحب حقوق وتريد نشر تطبيقك، اطّلع على سياسة المحتوى.
                </>
              }
              action={
                <div className="row" style={{ justifyContent: 'center' }}>
                  <Link to="/legal" className="btn btn-primary">
                    <Icon name="fileText" size={17} />
                    سياسة المحتوى والنشر
                  </Link>
                  <Link to="/feeds" className="btn btn-ghost">
                    <Icon name="rss" size={17} />
                    جهّز أداتك الآن
                  </Link>
                </div>
              }
            />
          ) : (
            <div className="stack" style={{ gap: 40 }}>
              {featured.length > 0 ? (
                <div>
                  <div className="section-head">
                    <div>
                      <span className="eyebrow">مختارات لودا</span>
                      <h2>تطبيقات مميّزة</h2>
                    </div>
                    <Link to="/apps" className="btn btn-ghost btn-sm">
                      كل التطبيقات
                      <Icon name="arrowLeft" size={16} />
                    </Link>
                  </div>
                  <div className="featured-grid">
                    {featured.map((app) => (
                      <FeaturedCard key={app.id} app={app} />
                    ))}
                  </div>
                </div>
              ) : null}

              {popular.length > 0 ? (
                <div>
                  <div className="section-head">
                    <div>
                      <span className="eyebrow">رائج الآن</span>
                      <h2>الأكثر تنزيلًا</h2>
                    </div>
                    <Link to="/apps?sort=downloads" className="btn btn-ghost btn-sm">
                      عرض الكل
                      <Icon name="arrowLeft" size={16} />
                    </Link>
                  </div>
                  <div className="app-grid">
                    {popular.map((app) => (
                      <AppCard key={app.id} app={app} />
                    ))}
                  </div>
                </div>
              ) : null}

              {latest.length > 0 ? (
                <div>
                  <div className="section-head">
                    <div>
                      <span className="eyebrow">أحدث الإضافات والتحديثات</span>
                      <h2>حديثًا في لودا</h2>
                    </div>
                    <Link to="/apps?sort=newest" className="btn btn-ghost btn-sm">
                      عرض الكل
                      <Icon name="arrowLeft" size={16} />
                    </Link>
                  </div>
                  <div className="app-grid">
                    {latest.map((app) => (
                      <AppCard key={app.id} app={app} />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {meta && meta.categories.length > 0 ? (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">تصفّح بحسب المجال</span>
                <h2>التصنيفات</h2>
              </div>
            </div>
            <div className="category-grid">
              {meta.categories.map((category) => (
                <CategoryTile key={category.slug} slug={category.slug} nameAr={category.nameAr} count={category.count} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="section" style={{ paddingTop: 12 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">لماذا لودا؟</span>
              <h2>توزيع نظيف وآمن لتطبيقات iOS</h2>
            </div>
          </div>
          <div className="stat-grid cols-3">
            {TRUST.map((item) => (
              <div key={item.title} className="card card-pad stack" style={{ gap: 10 }}>
                <span className="empty-icon" style={{ width: 52, height: 52, borderRadius: 16, marginBottom: 2 }}>
                  <Icon name={item.icon} size={24} />
                </span>
                <h3 style={{ fontSize: '1.05rem' }}>{item.title}</h3>
                <p className="muted" style={{ fontSize: '0.9rem', lineHeight: 1.85 }}>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="card card-pad" style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="grow" style={{ minWidth: 240 }}>
              <span className="eyebrow">قبل التثبيت</span>
              <h2 style={{ fontSize: 'clamp(1.25rem, 2.4vw, 1.6rem)', marginTop: 4 }}>
                وثّق تطبيقك أو أبلغ عن محتوى
              </h2>
              <p className="muted" style={{ marginTop: 6, fontSize: '0.92rem', lineHeight: 1.85 }}>
                {meta?.legalNotice ??
                  'يُنشر في متجر لودا فقط ما يملك ترخيصًا يسمح بإعادة التوزيع أو إذنًا صريحًا من صاحب الحقوق.'}
              </p>
            </div>
            <div className="row">
              <Link to="/legal" className="btn btn-primary">
                <Icon name="fileText" size={17} />
                اقرأ السياسة
              </Link>
              {meta?.contactUrl ? (
                <a href={meta.contactUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                  <Icon name="mail" size={17} />
                  تواصل مع الإدارة
                </a>
              ) : (
                <Link to="/feeds" className="btn btn-ghost">
                  <Icon name="rss" size={17} />
                  المغذيات
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
