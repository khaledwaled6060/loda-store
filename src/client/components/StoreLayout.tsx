import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMeta, useTheme } from '../state';
import { Icon } from './Icons';

const NAV_ITEMS = [
  { to: '/', label: 'الرئيسية', end: true },
  { to: '/apps', label: 'التطبيقات', end: false },
  { to: '/downloads', label: 'التنزيلات', end: true },
  { to: '/my-apps', label: 'تطبيقاتي', end: true },
  { to: '/feeds', label: 'المغذيات', end: true },
  { to: '/legal', label: 'السياسة والمحتوى', end: true },
];

export function SiteHeader() {
  const { theme, toggleTheme } = useTheme();
  const { meta } = useMeta();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const searchSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/apps?q=${encodeURIComponent(trimmed)}` : '/apps');
  };

  return (
    <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="container">
        <Link to="/" className="brand" aria-label={`${meta?.siteName ?? 'متجر لودا'} — الصفحة الرئيسية`}>
          <img className="brand-mark" src="/assets/loda-icon.png" alt="" width={42} height={42} />
          <span className="brand-text">
            <span className="brand-name">{meta?.siteName ?? 'متجر لودا'}</span>
            <span className="brand-sub">LODA · IPA STORE</span>
          </span>
        </Link>

        <nav className={`site-nav${menuOpen ? ' is-open' : ''}`} aria-label="التنقّل الرئيسي">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="header-actions">
          <form className="header-search" role="search" onSubmit={searchSubmit}>
            <Icon name="search" size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث عن تطبيق…"
              aria-label="البحث عن تطبيق"
            />
          </form>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
            title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} />
          </button>
          <Link to="/apps?favorites=1" className="icon-btn" aria-label="المفضلة" title="المفضلة">
            <Icon name="heart" size={19} />
          </Link>
          <Link to="/downloads" className="icon-btn" aria-label="سجل التنزيلات" title="سجل التنزيلات">
            <Icon name="download" size={19} />
          </Link>
          <Link to="/admin" className="icon-btn" aria-label="لوحة الإدارة" title="لوحة الإدارة">
            <Icon name="shield" size={19} />
          </Link>
          <button
            type="button"
            className="icon-btn menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
          >
            <Icon name={menuOpen ? 'x' : 'menu'} size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { meta } = useMeta();
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" className="brand">
              <img className="brand-mark" src="/assets/loda-icon.png" alt="" width={42} height={42} />
              <span className="brand-text">
                <span className="brand-name">{meta?.siteName ?? 'متجر لودا'}</span>
                <span className="brand-sub">LODA · IPA STORE</span>
              </span>
            </Link>
            <p>{meta?.description ?? 'منصة عربية أولًا لتطبيقات iOS المصرّح بها، مع مصادر جاهزة لأدوات التثبيت الجانبي.'}</p>
          </div>

          <div className="footer-col">
            <h4>استكشف</h4>
            <ul>
              <li><Link to="/">الرئيسية</Link></li>
              <li><Link to="/apps">جميع التطبيقات</Link></li>
              <li><Link to="/apps?favorites=1">المفضلة</Link></li>
              <li><Link to="/downloads">سجل التنزيلات</Link></li>
              <li><Link to="/my-apps">تطبيقاتي</Link></li>
              <li><Link to="/feeds">مغذيات المتجر</Link></li>
              <li><Link to="/legal">سياسة المحتوى</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>أدوات التثبيت</h4>
            <ul>
              <li><Link to="/feeds#altstore">AltStore</Link></li>
              <li><Link to="/feeds#sidestore">SideStore</Link></li>
              <li><Link to="/feeds#feather">Feather</Link></li>
              <li><Link to="/feeds#esign">ESign</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>للمطوّرين وأصحاب الحقوق</h4>
            <ul>
              <li><Link to="/legal#publish">كيف يُنشر تطبيق؟</Link></li>
              <li><Link to="/legal#takedown">طلب إزالة محتوى</Link></li>
              <li><Link to="/legal#privacy">الخصوصية والبيانات</Link></li>
              <li><Link to="/admin">لوحة الإدارة</Link></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {year} {meta?.siteName ?? 'متجر لودا'}. جميع أسماء التطبيقات وشعاراتها ملك لمطوريها.</span>
          <span>لا نستضيف نسخًا مقرصنة أو معدّلة دون تصريح.</span>
        </div>
      </div>
    </footer>
  );
}

export function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <a href="#main" className="skip-link">
        تخطَّ إلى المحتوى
      </a>
      <SiteHeader />
      <main id="main" className="site-main">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
