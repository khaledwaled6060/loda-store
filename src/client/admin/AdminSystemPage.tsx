import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { CopyButton, ErrorBlock, LoadingBlock, PasswordInput, Spinner } from '../components/ui';
import { errorMessage, useAsync, useTitle, useToast } from '../state';

interface SystemData {
  system: Awaited<ReturnType<typeof api.system>>;
  health: Awaited<ReturnType<typeof api.health>>;
}

function CheckRow({ label, ok, okText, badText, hint }: { label: string; ok: boolean; okText: string; badText: string; hint?: string }) {
  return (
    <div className="kv">
      <span>
        {label}
        {hint ? <span className="field-hint" style={{ display: 'block', marginTop: 2 }}>{hint}</span> : null}
      </span>
      <strong className={ok ? 'ok' : undefined} style={ok ? { color: 'var(--success)' } : { color: 'var(--danger)' }}>
        <Icon name={ok ? 'checkCircle' : 'alertCircle'} size={16} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} />
        {ok ? okText : badText}
      </strong>
    </div>
  );
}

export function AdminSystemPage() {
  useTitle('System | Loda Store Admin');
  const toast = useToast();
  const result = useAsync<SystemData>(async () => {
    const [system, health] = await Promise.all([api.system(), api.health()]);
    return { system, health };
  }, []);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwDetails, setPwDetails] = useState<string[]>([]);

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPwError('');
    setPwDetails([]);
    if (newPassword.length < 12) {
      setPwError('New password must be at least 12 characters and contain a letter and a number.');
      return;
    }
    if (!/[A-Za-z\u0600-\u06FF]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwError('New password must contain at least one letter and one number.');
      return;
    }
    if (newPassword !== confirm) {
      setPwError('Password confirmation does not match the new password.');
      return;
    }
    if (newPassword === currentPassword) {
      setPwError('Choose a new password different from the current one.');
      return;
    }
    setPwBusy(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
      toast.success('Password changed. Use the new password next time you sign in.');
    } catch (err) {
      setPwError(errorMessage(err));
      setPwDetails(err instanceof ApiError && err.details ? err.details : []);
      toast.error(err);
    } finally {
      setPwBusy(false);
    }
  };

  if (result.loading && !result.data) return <LoadingBlock label="Checking system status…" />;
  if (result.error && !result.data) return <ErrorBlock message={result.error} onRetry={result.reload} />;
  if (!result.data) return null;

  const { system, health } = result.data;
  const allOk = system.checks.database && system.checks.storage && health.ok;

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>System</h2>
          <p>Live information about the Worker, D1 database, R2 storage, and feeds, plus the option to change the admin password.</p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            Re-check
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className={`stat-icon ${allOk ? 'success' : ''}`}>
            <Icon name={allOk ? 'shieldCheck' : 'alertTriangle'} size={21} />
          </span>
          <div className="stat-body">
            <span>Overall status</span>
            <strong>{allOk ? 'Healthy' : 'Needs attention'}</strong>
            <small>{allOk ? 'All checks passed' : 'Review the checks below'}</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon mint">
            <Icon name="activity" size={21} />
          </span>
          <div className="stat-body">
            <span>Environment</span>
            <strong style={{ fontSize: '1.25rem' }}>{system.environment}</strong>
            <small>Worker version: <span className="ltr">v{system.workerVersion}</span></small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="clock" size={21} />
          </span>
          <div className="stat-body">
            <span>Backup schedule</span>
            <strong style={{ fontSize: '1.15rem' }}>{system.backupSchedule}</strong>
            <small>Via Worker Cron Trigger</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="key" size={21} />
          </span>
          <div className="stat-body">
            <span>Admin setup</span>
            <strong style={{ fontSize: '1.25rem' }}>{system.setupComplete ? 'Complete' : 'Incomplete'}</strong>
            <small>{system.setupComplete ? 'Setup token no longer in use' : 'Create the first admin account'}</small>
          </div>
        </div>
      </div>

      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="shieldCheck" size={18} />
                Health checks
              </h3>
              <p>Run live when the page opens</p>
            </div>
            <span className={`badge ${allOk ? 'badge-success' : 'badge-danger'}`}>{allOk ? 'Ready' : 'Check'}</span>
          </div>
          <div className="panel-body stack" style={{ gap: 14 }}>
            <CheckRow label="D1 database" ok={system.checks.database} okText="Connected and responding" badText="Disconnected" hint="Used to store the catalog, settings, and analytics." />
            <CheckRow label="R2 storage" ok={system.checks.storage} okText="Available and responding" badText="Unavailable" hint="Used to store IPA files, assets, and backups." />
            <CheckRow label="/api/health endpoint" ok={health.ok} okText="Operational" badText="Unhealthy response" hint="Can be used to monitor service availability." />
            <hr className="divider" />
            <div className="kv">
              <span>Public store domain</span>
              <strong className="ltr mono" style={{ fontSize: '0.8rem' }}>{system.publicUrl}</strong>
            </div>
            <div className="kv">
              <span>Database provider</span>
              <strong>{system.database.provider} · <span className="ltr">{system.database.name}</span></strong>
            </div>
            <div className="kv">
              <span>Storage provider</span>
              <strong>{system.storage.provider} · <span className="ltr">{system.storage.bucket}</span></strong>
            </div>
            <div className="kv">
              <span>Custom CDN domain</span>
              <strong className="ltr mono" style={{ fontSize: '0.8rem' }}>{system.storage.cdnDomain || 'Not enabled — files are served directly from the Worker'}</strong>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="rss" size={18} />
                Dynamic feed URLs
              </h3>
              <p>Generated directly from the database and updated with every catalog change</p>
            </div>
          </div>
          <div className="panel-body stack" style={{ gap: 12 }}>
            {[
              { label: 'AltStore / SideStore', url: `${system.publicUrl}/feeds/altstore.json` },
              { label: 'Feather / ESign', url: `${system.publicUrl}/feeds/feather-esign.json` },
              { label: 'Unified Master JSON', url: `${system.publicUrl}/feeds/master.json` },
              { label: 'Health check', url: `${system.publicUrl}/api/health` },
            ].map((item) => (
              <div key={item.url} className="stack" style={{ gap: 6 }}>
                <strong style={{ fontSize: '0.85rem' }}>{item.label}</strong>
                <div className="url-box" style={{ margin: 0 }}>
                  <code title={item.url}>{item.url}</code>
                  <CopyButton value={item.url} className="btn btn-soft btn-sm" label="Copy" />
                </div>
              </div>
            ))}
            <p className="field-hint">
              For a quick test, open the AltStore URL in a desktop browser and confirm that <span className="mono ltr">"identifier"</span>{' '}
              and <span className="mono ltr">"apps"</span> appear. An empty shell means there are no published apps in the public catalog yet.
            </p>
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="lock" size={18} />
              Change admin password
            </h3>
            <p>Change the initial password after your first sign-in and use a long, unique passphrase.</p>
          </div>
        </div>
        <form onSubmit={changePassword} noValidate>
          <div className="panel-body stack" style={{ gap: 14 }}>
            {pwError ? (
              <div className="alert alert-error" role="alert">
                <Icon name="alertCircle" size={18} />
                <div>
                  {pwError}
                  {pwDetails.length ? (
                    <ul>
                      {pwDetails.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div className="form-grid">
              <div className="field span-2" style={{ maxWidth: 460 }}>
                <label className="field-label" htmlFor="pw-current">Current password *</label>
                <PasswordInput
                  id="pw-current"
                  value={currentPassword}
                  onChange={setCurrentPassword}
                  placeholder="Enter your current password"
                  autoComplete="current-password"
                  disabled={pwBusy}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="pw-new">New password *</label>
                <PasswordInput
                  id="pw-new"
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder="At least 12 characters with a letter and a number"
                  autoComplete="new-password"
                  disabled={pwBusy}
                />
                <span className="field-hint">Hashed with PBKDF2 using a unique salt per account.</span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="pw-confirm">Confirm new password *</label>
                <PasswordInput
                  id="pw-confirm"
                  value={confirm}
                  onChange={setConfirm}
                  placeholder="Re-enter the new password"
                  autoComplete="new-password"
                  disabled={pwBusy}
                />
              </div>
            </div>
          </div>
          <div className="panel-foot">
            <span className="field-hint">Changing your password does not end your current session, and the action is recorded in the audit log.</span>
            <button type="submit" className="btn btn-primary" disabled={pwBusy || !currentPassword || !newPassword || !confirm}>
              {pwBusy ? <Spinner size="sm" /> : <Icon name="key" size={17} />}
              {pwBusy ? 'Changing…' : 'Change password'}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
