import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icons';
import { LoadingBlock } from '../components/ui';
import { useAuth, useMeta, useTheme } from '../state';

const NAV_GROUPS: {
  label: string;
  items: { to: string; label: string; icon: IconName; end?: boolean; ownerOnly?: boolean }[];
}[] = [
  {
    label: 'المتجر',
    items: [
      { to: '/admin', label: 'نظرة عامة', icon: 'home', end: true },
      { to: '/admin/apps', label: 'التطبيقات', icon: 'package' },
      { to: '/admin/categories', label: 'التصنيفات', icon: 'folder' },
      { to: '/admin/analytics', label: 'التحليلات', icon: 'chart' },
    ],
  },
  {
    label: 'التشغيل',
    items: [
      { to: '/admin/backups', label: 'النسخ الاحتياطي', icon: 'archive', ownerOnly: true },
      { to: '/admin/audit', label: 'سجل النشاط', icon: 'fileText' },
      { to: '/admin/settings', label: 'إعدادات الموقع', icon: 'settings', ownerOnly: true },
      { to: '/admin/users', label: 'المستخدمون والصلاحيات', icon: 'shield', ownerOnly: true },
      { to: '/admin/system', label: 'حالة النظام', icon: 'activity' },
    ],
  },
];

function pageTitle(pathname: string): string {
  if (pathname === '/admin') return 'نظرة عامة';
  if (pathname === '/admin/apps') return 'التطبيقات';
  if (pathname === '/admin/apps/new') return 'إضافة تطبيق';
  if (pathname.startsWith('/admin/apps/')) return 'تعديل التطبيق';
  if (pathname.startsWith('/admin/categories')) return 'التصنيفات';
  if (pathname.startsWith('/admin/analytics')) return 'التحليلات';
  if (pathname.startsWith('/admin/backups')) return 'النسخ الاحتياطي';
  if (pathname.startsWith('/admin/audit')) return 'سجل النشاط';
  if (pathname.startsWith('/admin/settings')) return 'إعدادات الموقع';
  if (pathname.startsWith('/admin/users')) return 'المستخدمون والصلاحيات';
  if (pathname.startsWith('/admin/system')) return 'حالة النظام';
  return 'لوحة الإدارة';
}

export function AdminLayout() {
  const { admin, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { meta } = useMeta();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <LoadingBlock label="جارٍ التحقق من جلسة الإدارة…" />
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  }

  const onLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const title = pageTitle(location.pathname);

  return (
    <div className="admin-shell">
      <aside id="admin-sidebar" className={`admin-sidebar${open ? ' is-open' : ''}`} aria-label="قائمة الإدارة">
        <Link to="/admin" className="brand">
          <img className="brand-mark" src="/assets/loda-icon.png" alt="" width={42} height={42} />
          <span className="brand-text">
            <span className="brand-name">{meta?.siteName ?? 'متجر لودا'}</span>
            <span className="brand-sub">لوحة الإدارة</span>
          </span>
        </Link>

        <nav className="admin-nav" aria-label="أقسام لوحة الإدارة">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="admin-nav-label">{group.label}</div>
              {group.items
                .filter((item) => !item.ownerOnly || admin.role === 'owner')
                .map((item) => (
                  <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? 'active' : undefined)}
                >
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-foot">
          <div className="admin-user">
            <span className="admin-user-avatar" aria-hidden="true">
              {(admin.email[0] ?? 'A').toUpperCase()}
            </span>
            <div className="grow" style={{ minWidth: 0 }}>
              <strong title={admin.email}>{admin.email}</strong>
              <span>مشرف المتجر · {admin.role === 'owner' ? 'مالك' : admin.role === 'editor' ? 'محرّر' : 'مشاهد'}</span>
            </div>
          </div>
          <div className="row gap-sm">
            <Link to="/" className="btn btn-ghost btn-sm grow">
              <Icon name="external" size={15} />
              عرض المتجر
            </Link>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
              title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
          </div>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => void onLogout()}>
            <Icon name="logout" size={15} />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      <div className={`admin-overlay${open ? ' is-open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="admin-main">
        <header className="admin-topbar">
          <button
            type="button"
            className="icon-btn admin-menu-toggle"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={open}
            aria-controls="admin-sidebar"
          >
            <Icon name={open ? 'x' : 'menu'} size={20} />
          </button>
          <div className="grow">
            <h1>{title}</h1>
            <div className="topbar-sub">إدارة كتالوج لودا، الإصدارات، الإحصاءات والنسخ الاحتياطي</div>
          </div>
          <div className="admin-topbar-actions">
            <Link to="/admin/apps/new" className="btn btn-primary btn-sm">
              <Icon name="plus" size={16} />
              تطبيق جديد
            </Link>
          </div>
        </header>

        <div className="admin-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
