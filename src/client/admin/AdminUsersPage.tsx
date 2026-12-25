import { useState, type FormEvent } from 'react';
import type { AdminRole, AdminUser } from '../../shared/types';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { ConfirmModal, ErrorBlock, LoadingBlock, Spinner } from '../components/ui';
import { formatDateTime } from '../../shared/format';
import { errorMessage, useAsync, useAuth, useTitle, useToast } from '../state';

const ROLE_LABEL: Record<AdminRole, string> = {
  owner: 'Owner',
  editor: 'Editor',
  viewer: 'Viewer',
};

const ROLE_HINT: Record<AdminRole, string> = {
  owner: 'Full access, including users, settings, and backups.',
  editor: 'Manage apps, versions, uploads, and categories only.',
  viewer: 'Read-only access to the dashboard and analytics.',
};

interface UserForm {
  email: string;
  password: string;
  role: AdminRole;
}

const EMPTY_FORM: UserForm = { email: '', password: '', role: 'editor' };

export function AdminUsersPage() {
  useTitle('Users & Roles | Loda Store Admin');
  const toast = useToast();
  const { admin } = useAuth();
  const result = useAsync(() => api.adminUsers(), []);
  const [form, setForm] = useState<UserForm>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<AdminUser | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setDetails([]);
    try {
      await api.createAdminUser(form);
      toast.success('Admin account added.');
      setForm(EMPTY_FORM);
      result.reload();
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setDetails(err.details ?? []);
    } finally {
      setBusy(false);
    }
  };

  const changeRole = async (user: AdminUser, role: AdminRole) => {
    if (user.role === role) return;
    setRoleBusyId(user.id);
    try {
      await api.updateAdminRole(user.id, role);
      toast.success('Role updated.');
      result.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setRoleBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteAdminUser(deleting.id);
      toast.success('Account deleted and all its sessions ended.');
      setDeleting(null);
      result.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (result.loading && !result.data) return <LoadingBlock label="Loading admins…" />;
  if (result.error) return <ErrorBlock message={result.error} onRetry={result.reload} />;

  const users = result.data?.items ?? [];

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>Users & Roles</h2>
          <p>Manage admin accounts and their roles. Only owners can add users or change settings and backups.</p>
        </div>
      </div>

      <div className="admin-grid">
        <section className="card card-pad">
          <div className="editor-section-title">
            <Icon name="plus" size={18} />
            Add admin
          </div>
          <form className="stack" style={{ gap: 14 }} onSubmit={(event) => void submit(event)}>
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                placeholder="admin@example.com"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                placeholder="At least 12 characters with a letter and a number"
              />
            </label>
            <label className="field">
              <span>Role</span>
              <select
                value={form.role}
                onChange={(event) => setForm((current) => ({ ...current, role: event.target.value as AdminRole }))}
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
                <option value="owner">Owner</option>
              </select>
              <small className="field-hint">{ROLE_HINT[form.role]}</small>
            </label>
            {error ? (
              <div className="field-error" role="alert">
                {error}
                {details.length ? <ul>{details.map((item) => <li key={item}>{item}</li>)}</ul> : null}
              </div>
            ) : null}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Spinner /> : <Icon name="plus" size={17} />}
              Add account
            </button>
          </form>
        </section>

        <section className="card card-pad">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <div className="editor-section-title" style={{ marginBottom: 0 }}>
              <Icon name="shield" size={18} />
              Accounts ({users.length})
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Last sign-in</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <strong className="ltr" style={{ display: 'inline-block' }}>{user.email}</strong>
                      {user.id === admin?.id ? <span className="badge badge-mint" style={{ marginInlineStart: 8 }}>You</span> : null}
                    </td>
                    <td>
                      <select
                        className="select select-sm"
                        value={user.role}
                        disabled={roleBusyId === user.id || user.id === admin?.id}
                        aria-label={`Role for ${user.email}`}
                        onChange={(event) => void changeRole(user, event.target.value as AdminRole)}
                      >
                        <option value="owner">{ROLE_LABEL.owner}</option>
                        <option value="editor">{ROLE_LABEL.editor}</option>
                        <option value="viewer">{ROLE_LABEL.viewer}</option>
                      </select>
                    </td>
                    <td>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never signed in'}</td>
                    <td>{formatDateTime(user.createdAt)}</td>
                    <td>
                      {user.id === admin?.id ? (
                        <span className="muted">—</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setDeleting(user)}
                          aria-label={`Delete ${user.email}`}
                        >
                          <Icon name="trash" size={15} />
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleting)}
        title="Delete admin account?"
        message={deleting ? `The account "${deleting.email}" will be deleted and all its sessions ended immediately.` : ''}
        confirmLabel="Delete permanently"
        danger
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}
