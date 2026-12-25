import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMeta, useTheme } from '../state';
import { Icon } from './Icons';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/apps', label: 'Apps', end: false },
  { to: '/downloads', label: 'Downloads', end: true },
  { to: '/my-apps', label: 'My Apps', end: true },
  { to: '/feeds', label: 'Feeds', end: true },
  { to: '/legal', label: 'Policy & Content', end: true },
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
        <Link to="/" className="brand" aria-label={`${meta?.siteName ?? 'Loda Store'} — Home`}>
          <img className="brand-mark" src="/assets/loda-icon.png" alt="" width={42} height={42} />
          <span className="brand-text">
            <span className="brand-name">{meta?.siteName ?? 'Loda Store'}</span>
            <span className="brand-sub">LODA · IPA STORE</span>
          </span>
        </Link>

        <nav className={`site-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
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
              placeholder="Search for an app…"
              aria-label="Search for an app"
            />
          </form>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} />
          </button>
          <Link to="/apps?favorites=1" className="icon-btn" aria-label="Favorites" title="Favorites">
            <Icon name="heart" size={19} />
          </Link>
          <Link to="/downloads" className="icon-btn" aria-label="Download history" title="Download history">
            <Icon name="download" size={19} />
          </Link>
          <Link to="/admin" className="icon-btn" aria-label="Admin panel" title="Admin panel">
            <Icon name="shield" size={19} />
          </Link>
          <button
            type="button"
            className="icon-btn menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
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
                <span className="brand-name">{meta?.siteName ?? 'Loda Store'}</span>
                <span className="brand-sub">LODA · IPA STORE</span>
              </span>
            </Link>
            <p>{meta?.description ?? 'A catalog of authorized iOS apps, with ready-made sources for sideloading tools.'}</p>
          </div>

          <div className="footer-col">
            <h4>Explore</h4>
            <ul>
              <li><Link to="/">Home</Link></li>
              <li><Link to="/apps">All Apps</Link></li>
              <li><Link to="/apps?favorites=1">Favorites</Link></li>
              <li><Link to="/downloads">Download history</Link></li>
              <li><Link to="/my-apps">My Apps</Link></li>
              <li><Link to="/feeds">Store Feeds</Link></li>
              <li><Link to="/legal">Content Policy</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Sideloading Tools</h4>
            <ul>
              <li><Link to="/feeds#altstore">AltStore</Link></li>
              <li><Link to="/feeds#sidestore">SideStore</Link></li>
              <li><Link to="/feeds#feather">Feather</Link></li>
              <li><Link to="/feeds#esign">ESign</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>For Developers & Rights Holders</h4>
            <ul>
              <li><Link to="/legal#publish">How to publish an app</Link></li>
              <li><Link to="/legal#takedown">Request a content takedown</Link></li>
              <li><Link to="/legal#privacy">Privacy & Data</Link></li>
              <li><Link to="/admin">Admin panel</Link></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {year} {meta?.siteName ?? 'Loda Store'}. All app names and logos belong to their respective developers.</span>
          <span>We do not host pirated or modified copies without permission.</span>
        </div>
      </div>
    </footer>
  );
}

export function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="site-main">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
