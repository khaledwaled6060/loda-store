import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { AppCard } from '../components/AppCards';
import { AppIcon } from '../components/AppIcon';
import { Icon } from '../components/Icons';
import { EmptyState, ErrorBlock, Pagination } from '../components/ui';
import { useFavorites } from '../lib/favorites';
import type { PublicAppSummary } from '../../shared/types';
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
  const navigate = useNavigate();
  const { meta } = useMeta();
  const { ids: favoriteIds } = useFavorites();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const sort = params.get('sort') ?? 'featured';
  const favoritesOnly = params.get('favorites') === '1';
  const page = Math.max(1, Math.trunc(Number(params.get('page') ?? '1')) || 1);
  const [localQuery, setLocalQuery] = useState(q);
  const [suggestions, setSuggestions] = useState<PublicAppSummary[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  useTitle(`${favoritesOnly ? 'المفضلة' : 'التطبيقات'} | ${meta?.siteName ?? 'متجر لودا'}`);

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

  useEffect(() => {
    const trimmed = localQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void api
        .apps({ q: trimmed, limit: 6 })
        .then((data) => {
          if (!cancelled) setSuggestions(data.items);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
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

  const result = useAsync(async () => {
    const data = await api.apps({
      q,
      category,
      sort,
      page: favoritesOnly ? 1 : page,
      limit: favoritesOnly ? 100 : PAGE_SIZE,
    });
    if (!favoritesOnly) return data;
    const items = data.items.filter((app) => favoriteIds.includes(app.id));
    return { items, total: items.length, page: 1, pageSize: 100, totalPages: 1 };
  }, [q, category, sort, page, favoritesOnly, favoriteIds]);

  const categories = meta?.categories ?? [];
  const activeCategory = useMemo(
    () => categories.find((item) => item.slug === category) ?? null,
    [categories, category],
  );

  const resetFilters = () => {
    setLocalQuery('');
    setSuggestOpen(false);
    setParams(new URLSearchParams());
  };

  const hasFilters = Boolean(q || category || favoritesOnly || sort !== 'featured');
  const data = result.data;
  const totalPages = data?.totalPages ?? 1;
  const showSuggestions = suggestOpen && suggestions.length > 0 && localQuery.trim().length >= 2;

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">كتالوج لودا</span>
        <h1>{favoritesOnly ? 'التطبيقات المفضلة' : 'التطبيقات'}</h1>
        <p>
          استعرض تطبيقات iOS المصرّح بها، وابحث بالاسم أو المطوّر أو معرّف الحزمة. كل إصدار يمرّ بتحقق تقني قبل النشر.
        </p>
      </div>

      <div className="toolbar">
        <div className="toolbar-row">
          <div className="search-suggest">
            <div className="toolbar-search">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={localQuery}
                onChange={(event) => {
                  setLocalQuery(event.target.value);
                  setSuggestOpen(true);
                }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => window.setTimeout(() => setSuggestOpen(false), 180)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSuggestOpen(false);
                }}
                placeholder="ابحث عن تطبيق، مطوّر، أو معرّف حزمة…"
                aria-label="البحث في التطبيقات"
                aria-autocomplete="list"
                aria-expanded={showSuggestions}
              />
            </div>
            {showSuggestions ? (
              <div className="search-suggest-list" role="listbox" aria-label="اقتراحات البحث">
                {suggestions.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="search-suggest-item"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setSuggestOpen(false);
                      navigate(`/apps/${app.slug}`);
                    }}
                  >
                    <AppIcon name={app.name} iconUrl={app.iconUrl} tintColor={app.tintColor} size={32} />
                    <span>
                      <strong>{app.name}</strong>
                      <small>{app.developerName} · الإصدار {app.version}</small>
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  className="search-suggest-item search-suggest-all"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setSuggestOpen(false);
                    updateParam('q', localQuery.trim());
                  }}
                >
                  <Icon name="search" size={15} />
                  عرض كل النتائج لـ «{localQuery.trim()}»
                </button>
              </div>
            ) : null}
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
            aria-pressed={!category && !favoritesOnly}
            onClick={() => {
              updateParam('category', '');
              updateParam('favorites', '');
            }}
          >
            <Icon name="grid" size={15} />
            الكل
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={favoritesOnly}
            onClick={() => updateParam('favorites', favoritesOnly ? '' : '1')}
          >
            <Icon name="heart" size={15} />
            المفضلة
            <span className="badge badge-muted" style={{ padding: '1px 7px', fontSize: '0.7rem' }}>
              {favoriteIds.length}
            </span>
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
              {favoritesOnly ? ' في المفضلة' : ''}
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
        ) : favoritesOnly ? (
          <EmptyState
            icon="heart"
            title="المفضلة فارغة"
            description="اضغط على أيقونة القلب في أي تطبيق لإضافته إلى قائمتك المفضلة على هذا الجهاز."
            action={<Link to="/apps" className="btn btn-primary">تصفّح التطبيقات</Link>}
          />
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
                <Icon name="x" size={16} />
                مسح الفلاتر
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}
