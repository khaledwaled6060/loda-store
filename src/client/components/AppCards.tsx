import { Link } from 'react-router-dom';
import type { CSSProperties } from 'react';
import type { PublicAppSummary } from '../../shared/types';
import { categoryColor } from '../../shared/constants';
import { formatBytes, formatNumber } from '../../shared/format';
import { AppIcon } from './AppIcon';
import { Icon, type IconName } from './Icons';

const CATEGORY_ICONS: Record<string, IconName> = {
  lifestyle: 'sparkles',
  utilities: 'settings',
  'photo-video': 'image',
  games: 'bolt',
  social: 'globe',
  developer: 'key',
  entertainment: 'star',
  other: 'layers',
};

export function categoryIcon(slug: string | null | undefined): IconName {
  return CATEGORY_ICONS[slug ?? 'other'] ?? 'layers';
}

export function AppCard({ app }: { app: PublicAppSummary }) {
  const tint = { ['--tint' as string]: app.tintColor || '#f5b942' } as CSSProperties;
  return (
    <Link
      to={`/apps/${app.slug}`}
      className="app-card"
      style={tint}
      aria-label={`${app.name} — الإصدار ${app.version}`}
    >
      <div className="app-card-top">
        <AppIcon name={app.name} iconUrl={app.iconUrl} tintColor={app.tintColor} size={58} />
        {app.featured ? (
          <span className="badge badge-gold">
            <Icon name="star" size={12} />
            مميّز
          </span>
        ) : app.category ? (
          <span className="badge">{app.category.nameAr}</span>
        ) : null}
      </div>
      <div className="app-card-body">
        <h3 className="app-card-name">{app.name}</h3>
        <span className="app-card-dev">{app.developerName}</span>
        <p className="app-card-sub">{app.subtitle || 'تطبيق iOS مصرّح به — التفاصيل والإصدارات داخل الصفحة.'}</p>
      </div>
      <div className="app-card-meta">
        <span className="ltr">v{app.version}</span>
        <span className="dot" />
        <span>{formatBytes(app.sizeBytes)}</span>
        <span className="dot" />
        <span>{formatNumber(app.downloadCount)} تنزيل</span>
      </div>
    </Link>
  );
}

export function FeaturedCard({ app }: { app: PublicAppSummary }) {
  const style = { ['--tint' as string]: app.tintColor || '#f5b942' } as CSSProperties;
  return (
    <Link to={`/apps/${app.slug}`} className="featured-card" style={style} aria-label={`${app.name} — الإصدار ${app.version}`}>
      <AppIcon name={app.name} iconUrl={app.iconUrl} tintColor={app.tintColor} size={78} />
      <div className="featured-card-body">
        <div className="row gap-sm">
          <h3>{app.name}</h3>
          <span className="badge badge-gold">
            <Icon name="sparkles" size={12} />
            مميّز
          </span>
        </div>
        <span className="dev">{app.developerName}</span>
        <p className="sub">{app.subtitle || 'تطبيق iOS مصرّح به — استعرض التفاصيل والإصدارات وابدأ التنزيل.'}</p>
        <div className="featured-card-foot">
          <span className="badge badge-mint ltr">v{app.version}</span>
          <span className="badge">{formatBytes(app.sizeBytes)}</span>
          {app.category ? <span className="badge">{app.category.nameAr}</span> : null}
          <span className="badge badge-muted">{formatNumber(app.downloadCount)} تنزيل</span>
        </div>
      </div>
    </Link>
  );
}

export function CategoryTile({
  slug,
  nameAr,
  count,
}: {
  slug: string;
  nameAr: string;
  count?: number;
}) {
  const color = categoryColor(slug);
  return (
    <Link to={`/apps?category=${encodeURIComponent(slug)}`} className="category-tile" style={{ ['--cat' as string]: color }}>
      <span className="category-tile-icon">
        <Icon name={categoryIcon(slug)} size={20} />
      </span>
      <div>
        <strong>{nameAr}</strong>
        <span>{count !== undefined ? `${formatNumber(count)} تطبيق` : 'استعرض'}</span>
      </div>
    </Link>
  );
}
