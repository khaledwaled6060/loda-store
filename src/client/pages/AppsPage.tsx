import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { AppCard } from '../components/AppCards';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, Pagination } from '../components/ui';
import { useAsync, useMeta, useTitle } from '../state';

const SORT_OPTIONS = [
  { value: 'featured', label: 'المميّز أولًا' },
  { value: 'newest', label: 'الأحدث إضافة' },
  { value: 'downloads', label: 'الأكثر تنزيلًا' },
  { value: 'name', label: 'الاسم (أ–ي)' },
  { value: 'versions', label: 'الأكثر إصدارات' },
];

const PAGE_SIZE = 12;

export function AppsPage() {
  const [params, setParams] = useSearchParams();
  const { meta } = useMeta();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const sort = params.get('sort') ?? 'featured';
  const page = Math.max(1, Math.trunc(Number(params.get('page') ?? '1')) || 1);
  const [localQuery, setLocalQuery] = useState(q);
  useTitle(`التطبيقات | ${meta?.siteName ?? 'متجر لودا'}`);

  useEffect(() => {
    setLocalQuery(q);
  }, [q]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = localQuery.trim();
      if (trimmed === q) return;
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (trimmed) next.set('q', trimmed);
          else next.delete('q');
          next.delete('page');
          return next;
        },
        { replace: true },
      );
    }, 320);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localQuery]);

  const updateParam = (key: string, value: string, replace = false) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace },
    );
  };

  const result = useAsync(
    () => api.apps({ q, category, sort, page, limit: PAGE_SIZE }),
    [q, category, sort, page],
  );

  const categories = meta?.categories ?? [];
  const activeCategory = useMemo(
    () => categories.find((item) => item.slug === category) ?? null,
    [categories, category],
  );

  const resetFilters = () => {
    setLocalQuery('');
    setParams(new URLSearchParams());
  };

  const hasFilters = Boolean(q || category || sort !== 'featured');
  const data = result.data;
  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">كتالوج لودا</span>
        <h1>التطبيقات</h1>
        <p>
          استعرض تطبيقات iOS المصرّح بها، وابحث بالاسم أو المطوّر أو معرّف الحزمة. كل إصدار يمرّ بتحقق تقني قبل النشر.
        </p>
      </div>

      <div className="toolbar">
        <div className="toolbar-row">
          <div className="toolbar-search">
            <Icon name="search" size={18} />
            <input
              type="search"
              value={localQuery}
              onChange={(event) => setLocalQuery(event.target.value)}
              placeholder="ابحث عن تطبيق، مطوّر، أو معرّف حزمة…"
              aria-label="البحث في التطبيقات"
            />
          </div>
          <label className="sr-only" htmlFor="apps-sort">
            ترتيب النتائج
          </label>
          <select
            id="apps-sort"
            className="select"
            value={sort}
            onChange={(event) => updateParam('sort', event.target.value === 'featured' ? '' : event.target.value)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="chip-row" role="group" aria-label="تصفية حسب التصنيف">
          <button
            type="button"
            className="chip"
            aria-pressed={!category}
            onClick={() => updateParam('category', '')}
          >
            <Icon name="grid" size={15} />
            الكل
          </button>
          {categories.map((item) => (
            <button
              key={item.slug}
              type="button"
              className="chip"
              aria-pressed={category === item.slug}
              onClick={() => updateParam('category', item.slug)}
            >
              {item.nameAr}
              <span className="badge badge-muted" style={{ padding: '1px 7px', fontSize: '0.7rem' }}>
                {item.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="results-meta" aria-live="polite">
        {result.loading && !data ? (
          <span className="row gap-sm">
            <span className="spinner" style={{ width: 15, height: 15 }} />
            جارٍ البحث…
          </span>
        ) : data ? (
          <>
            <Icon name="layers" size={15} />
            <span>
              {data.total === 0
                ? 'لا توجد نتائج مطابقة'
                : `عرض ${data.items.length} من ${data.total} تطبيق`}
              {q ? ` لنتيجة البحث «${q}»` : ''}
              {activeCategory ? ` في تصنيف ${activeCategory.nameAr}` : ''}
            </span>
            {hasFilters ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters} style={{ marginInlineStart: 6 }}>
                <Icon name="x" size={14} />
                مسح الفلاتر
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      <div style={{ marginTop: 18 }}>
        {result.error ? (
          <ErrorBlock message={result.error} onRetry={result.reload} />
        ) : result.loading && !data ? (
          <div className="app-grid" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="app-card" style={{ gap: 14 }}>
                <div className="skeleton" style={{ width: 58, height: 58, borderRadius: 16 }} />
                <div className="skeleton" style={{ width: '70%', height: 18 }} />
                <div className="skeleton" style={{ width: '45%', height: 13 }} />
                <div className="skeleton" style={{ width: '92%', height: 13 }} />
              </div>
            ))}
          </div>
        ) : data && data.items.length > 0 ? (
          <>
            <div className="app-grid">
              {data.items.map((app) => (
                <AppCard key={app.id} app={app} />
              ))}
            </div>
            <Pagination
              page={data.page}
              totalPages={totalPages}
              onChange={(nextPage) => {
                updateParam('page', nextPage > 1 ? String(nextPage) : '');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </>
        ) : data && data.total === 0 && !hasFilters && !q && !category ? (
          <EmptyState
            icon="package"
            title="لا توجد تطبيقات منشورة بعد"
            description="المتجر جاهز، لكن الكتالوج فارغ حاليًا. لا نعرض تطبيقات وهمية أو نسخًا غير مصرّح بها — يُنشر فقط ما يملك ترخيصًا أو إذنًا صريحًا."
            action={
              <div className="row" style={{ justifyContent: 'center' }}>
                <Link to="/feeds" className="btn btn-primary">
                  <Icon name="rss" size={17} />
                  جهّز أداتك عبر المغذيات
                </Link>
                <Link to="/legal" className="btn btn-ghost">
                  <Icon name="fileText" size={17} />
                  سياسة المحتوى
                </Link>
              </div>
            }
          />
        ) : (
          <EmptyState
            icon="search"
            title="لا توجد نتائج مطابقة"
            description="جرّب كلمات بحث مختلفة أو أزل الفلاتر. نبحث بالاسم العربي والإنجليزي، اسم المطوّر، وصف التطبيق، ومعرّف الحزمة."
            action={
              <button type="button" className="btn btn-primary" onClick={resetFilters}>
                <Icon name="refresh" size={17} />
                عرض كل التطبيقات
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}
