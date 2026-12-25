import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { PasswordInput, Spinner } from '../components/ui';
import { errorMessage, useAuth, useMeta, useToast, useTitle } from '../state';

const ASIDE_POINTS = [
  { icon: 'package' as const, title: 'Complete catalog management', text: 'Add apps, upload IPAs in chunks with automatic verification, and manage versions and assets.' },
  { icon: 'shieldCheck' as const, title: 'Secure by default', text: 'Segmented sessions and HttpOnly cookies, login rate limiting, and origin checks on every write request.' },
  { icon: 'archive' as const, title: 'Backups & audit log', text: 'Back up D1 to R2 and track every admin action in the audit log.' },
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

  useTitle(`Admin | ${meta?.siteName ?? 'Loda Store'}`);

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
      toast.success('Welcome back to the admin panel.');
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
      setError('Password must be at least 12 characters and contain a letter and a number.');
      return;
    }
    if (!/[A-Za-z\u0600-\u06FF]/.test(password) || !/[0-9]/.test(password)) {
      setError('Password must contain at least one letter and one number.');
      return;
    }
    if (password !== confirm) {
      setError('Password confirmation does not match.');
      return;
    }
    setBusy(true);
    try {
      const session = await api.setup({ email: email.trim(), password, setupToken: setupToken.trim() });
      setAdmin(session.admin);
      toast.success('Admin account created. Welcome to Loda Store Admin!');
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
            <span className="brand-name">{meta?.siteName ?? 'Loda Store'}</span>
            <span className="brand-sub">LODA · ADMIN</span>
          </span>
        </Link>

        <div>
          <span className="eyebrow">Loda Store Admin</span>
          <h2 style={{ marginTop: 10 }}>Manage your authorized app catalog in one place.</h2>
          <p>
            Upload versions, verify files, track downloads, and serve dynamic feeds for AltStore, SideStore,
            Feather, and ESign.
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
              <span className="brand-name">{meta?.siteName ?? 'Loda Store'}</span>
              <span className="brand-sub">Admin</span>
            </span>
          </Link>

          {mode === 'loading' ? (
            <div className="loading-block" style={{ padding: '40px 0' }}>
              <Spinner size="lg" />
              <span>Checking setup status…</span>
            </div>
          ) : mode === 'setup-disabled' ? (
            <>
              <h1>Initial setup is disabled</h1>
              <div className="alert alert-warn">
                <Icon name="alertTriangle" size={18} />
                <div>
                  The <span className="mono">SETUP_TOKEN</span> secret is not configured on the server, so the first admin
                  account cannot be created from the UI. Add the secret to the Worker, then retry.
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={loadStatus}>
                <Icon name="refresh" size={17} />
                Retry
              </button>
            </>
          ) : mode === 'setup' ? (
            <>
              <h1>Set up the first admin</h1>
              <p className="lead">
                No admin account exists yet. Create the first one using the setup token configured in your Worker. This
                form will not appear again after the account is created.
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
                  <label className="field-label" htmlFor="setup-email">Admin email</label>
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
                  <label className="field-label" htmlFor="setup-token">Setup token (SETUP_TOKEN)</label>
                  <input
                    id="setup-token"
                    className="input input-ltr"
                    type="password"
                    value={setupToken}
                    onChange={(event) => setSetupToken(event.target.value)}
                    placeholder="Secret token from Worker settings"
                    autoComplete="off"
                    required
                    disabled={busy}
                  />
                  <span className="field-hint">One-time token verified on the server; not stored in the browser.</span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="setup-password">Password</label>
                  <PasswordInput
                    id="setup-password"
                    value={password}
                    onChange={setPassword}
                    placeholder="At least 12 characters with a letter and a number"
                    autoComplete="new-password"
                    disabled={busy}
                  />
                  <span className="field-hint">Use a long, unique passphrase. Stored hashed with PBKDF2 and cannot be recovered.</span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="setup-confirm">Confirm password</label>
                  <PasswordInput
                    id="setup-confirm"
                    value={confirm}
                    onChange={setConfirm}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    disabled={busy}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
                  {busy ? <Spinner size="sm" /> : <Icon name="shieldCheck" size={19} />}
                  {busy ? 'Creating account…' : 'Create admin account'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1>Admin sign in</h1>
              <p className="lead">
                This area is for store administrators. Enter your email and password to continue.
              </p>
              {statusError ? (
                <div className="alert alert-warn">
                  <Icon name="alertTriangle" size={18} />
                  <div>Could not read setup status ({statusError}). You can continue signing in or retry later.</div>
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
                  <label className="field-label" htmlFor="login-email">Email</label>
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
                  <label className="field-label" htmlFor="login-password">Password</label>
                  <PasswordInput
                    id="login-password"
                    value={password}
                    onChange={setPassword}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    disabled={busy}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
                  {busy ? <Spinner size="sm" /> : <Icon name="lock" size={19} />}
                  {busy ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
              <p className="auth-footnote">
                Protected by login rate limiting and a secure session. <Link to="/">Back to Store</Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
