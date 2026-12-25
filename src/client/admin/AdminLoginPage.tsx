import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { PasswordInput, Spinner } from '../components/ui';
import { errorMessage, useAuth, useMeta, useToast, useTitle } from '../state';

const ASIDE_POINTS = [
  { icon: 'package' as const, title: 'إدارة كاملة للكتالوج', text: 'أضف التطبيقات، ارفع ملفات IPA على أجزاء مع تحقق تلقائي، وأدر الإصدارات والأصول.' },
  { icon: 'shieldCheck' as const, title: 'أمان افتراضي', text: 'جلسات مُجزَّأة وكوكيز HttpOnly، تحديد لمحاولات الدخول، وتحقق من المصدر لكل طلب تعديل.' },
  { icon: 'archive' as const, title: 'نسخ احتياطي وسجل تدقيق', text: 'أنشئ نسخًا احتياطية من D1 إلى R2 وتابع كل إجراء إداري في سجل النشاط.' },
];

type Mode = 'loading' | 'login' | 'setup' | 'setup-disabled';

export function AdminLoginPage() {
  const { admin, loading: authLoading, setAdmin } = useAuth();
  const { meta } = useMeta();
  const toast = useToast();
  const location = useLocation();
  const from = ((location.state as { from?: string } | null)?.from) || '/admin';

  const [mode, setMode] = useState<Mode>('loading');
  const [statusError, setStatusError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<string[]>([]);

  useTitle(`لوحة الإدارة | ${meta?.siteName ?? 'متجر لودا'}`);

  const loadStatus = () => {
    setMode('loading');
    setStatusError('');
    api
      .setupStatus()
      .then((status) => {
        if (status.needsSetup) setMode(status.setupEnabled ? 'setup' : 'setup-disabled');
        else setMode('login');
      })
      .catch((err: unknown) => {
        setStatusError(errorMessage(err));
        setMode('login');
      });
  };

  useEffect(() => {
    loadStatus();
  }, []);

  if (!authLoading && admin) {
    return <Navigate to={from} replace />;
  }

  const fail = (err: unknown) => {
    setError(errorMessage(err));
    setDetails(err instanceof ApiError && err.details ? err.details : []);
  };

  const onLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setDetails([]);
    setBusy(true);
    try {
      const session = await api.login({ email: email.trim(), password });
      setAdmin(session.admin);
      toast.success('مرحبًا بك مجددًا في لوحة الإدارة.');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const onSetup = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setDetails([]);
    if (password.length < 12) {
      setError('كلمة المرور يجب أن تتكون من 12 حرفًا على الأقل وتحتوي على حرف ورقم.');
      return;
    }
    if (!/[A-Za-z\u0600-\u06FF]/.test(password) || !/[0-9]/.test(password)) {
      setError('كلمة المرور يجب أن تحتوي على حرف ورقم على الأقل.');
      return;
    }
    if (password !== confirm) {
      setError('تأكيد كلمة المرور لا يطابق كلمة المرور المدخلة.');
      return;
    }
    setBusy(true);
    try {
      const session = await api.setup({ email: email.trim(), password, setupToken: setupToken.trim() });
      setAdmin(session.admin);
      toast.success('تم إنشاء حساب المشرف بنجاح. أهلًا بك في لوحة لودا!');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Link to="/" className="brand">
          <img className="brand-mark" src="/assets/loda-icon.png" alt="" width={42} height={42} />
          <span className="brand-text">
            <span className="brand-name">{meta?.siteName ?? 'متجر لودا'}</span>
            <span className="brand-sub">LODA · ADMIN</span>
          </span>
        </Link>

        <div>
          <span className="eyebrow">لوحة تحكم متجر لودا</span>
          <h2 style={{ marginTop: 10 }}>أدر كتالوج متجرك المصرّح به من مكان واحد.</h2>
          <p>
            ارفع الإصدارات، تحقّق من الملفات، تابع التنزيلات، واعرض المغذيات الديناميكية لأدوات AltStore وSideStore
            وFeather وESign.
          </p>
        </div>

        <div className="auth-points">
          {ASIDE_POINTS.map((point) => (
            <div key={point.title} className="auth-point">
              <Icon name={point.icon} size={18} />
              <div>
                <strong>{point.title}</strong>
                {point.text}
              </div>
            </div>
          ))}
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <Link to="/" className="brand">
            <img className="brand-mark" src="/assets/loda-icon.png" alt="" width={38} height={38} />
            <span className="brand-text">
              <span className="brand-name">{meta?.siteName ?? 'متجر لودا'}</span>
              <span className="brand-sub">لوحة الإدارة</span>
            </span>
          </Link>

          {mode === 'loading' ? (
            <div className="loading-block" style={{ padding: '40px 0' }}>
              <Spinner size="lg" />
              <span>جارٍ التحقق من حالة الإعداد…</span>
            </div>
          ) : mode === 'setup-disabled' ? (
            <>
              <h1>الإعداد الأولي غير مفعّل</h1>
              <div className="alert alert-warn">
                <Icon name="alertTriangle" size={18} />
                <div>
                  لم يُضبط رمز الإعداد <span className="mono">SETUP_TOKEN</span> على الخادم، لذلك لا يمكن إنشاء حساب
                  المشرف الأول من الواجهة. أضف السر إلى Worker ثم أعد المحاولة.
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={loadStatus}>
                <Icon name="refresh" size={17} />
                إعادة المحاولة
              </button>
            </>
          ) : mode === 'setup' ? (
            <>
              <h1>إعداد المشرف الأول</h1>
              <p className="lead">
                لا يوجد حساب مشرف بعد. أنشئ الحساب الأول باستخدام رمز الإعداد الذي أضفته إلى Worker. لن يظهر هذا
                النموذج مجددًا بعد إنشاء الحساب.
              </p>
              {error ? (
                <div className="alert alert-error" role="alert">
                  <Icon name="alertCircle" size={18} />
                  <div>
                    {error}
                    {details.length ? (
                      <ul>
                        {details.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <form className="stack" onSubmit={onSetup} noValidate>
                <div className="field">
                  <label className="field-label" htmlFor="setup-email">البريد الإلكتروني للمشرف</label>
                  <input
                    id="setup-email"
                    className="input input-ltr"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="admin@example.com"
                    autoComplete="username"
                    required
                    disabled={busy}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="setup-token">رمز الإعداد (SETUP_TOKEN)</label>
                  <input
                    id="setup-token"
                    className="input input-ltr"
                    type="password"
                    value={setupToken}
                    onChange={(event) => setSetupToken(event.target.value)}
                    placeholder="الرمز السري الموجود في إعدادات Worker"
                    autoComplete="off"
                    required
                    disabled={busy}
                  />
                  <span className="field-hint">رمز لمرة واحدة يُقارن على الخادم؛ لا يُحفظ في المتصفح.</span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="setup-password">كلمة المرور</label>
                  <PasswordInput
                    id="setup-password"
                    value={password}
                    onChange={setPassword}
                    placeholder="12 حرفًا على الأقل مع حرف ورقم"
                    autoComplete="new-password"
                    disabled={busy}
                  />
                  <span className="field-hint">استخدم عبارة مرور طويلة وفريدة. تُخزَّن مُجزَّأة بـ PBKDF2 ولا يمكن استرجاعها.</span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="setup-confirm">تأكيد كلمة المرور</label>
                  <PasswordInput
                    id="setup-confirm"
                    value={confirm}
                    onChange={setConfirm}
                    placeholder="أعد كتابة كلمة المرور"
                    autoComplete="new-password"
                    disabled={busy}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
                  {busy ? <Spinner size="sm" /> : <Icon name="shieldCheck" size={19} />}
                  {busy ? 'جارٍ إنشاء الحساب…' : 'إنشاء حساب المشرف'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1>تسجيل دخول الإدارة</h1>
              <p className="lead">
                هذه المنطقة مخصّصة لمشرفي المتجر. أدخل بريدك الإلكتروني وكلمة المرور للمتابعة.
              </p>
              {statusError ? (
                <div className="alert alert-warn">
                  <Icon name="alertTriangle" size={18} />
                  <div>تعذّر قراءة حالة الإعداد ({statusError}). يمكنك متابعة تسجيل الدخول أو إعادة المحاولة لاحقًا.</div>
                </div>
              ) : null}
              {error ? (
                <div className="alert alert-error" role="alert">
                  <Icon name="alertCircle" size={18} />
                  <div>{error}</div>
                </div>
              ) : null}
              <form className="stack" onSubmit={onLogin} noValidate>
                <div className="field">
                  <label className="field-label" htmlFor="login-email">البريد الإلكتروني</label>
                  <input
                    id="login-email"
                    className="input input-ltr"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="admin@example.com"
                    autoComplete="username"
                    required
                    disabled={busy}
                    autoFocus
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="login-password">كلمة المرور</label>
                  <PasswordInput
                    id="login-password"
                    value={password}
                    onChange={setPassword}
                    placeholder="أدخل كلمة المرور"
                    autoComplete="current-password"
                    disabled={busy}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
                  {busy ? <Spinner size="sm" /> : <Icon name="lock" size={19} />}
                  {busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
                </button>
              </form>
              <p className="auth-footnote">
                محميٌّ بتحديد محاولات الدخول وجلسة آمنة. <Link to="/">العودة إلى المتجر</Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
