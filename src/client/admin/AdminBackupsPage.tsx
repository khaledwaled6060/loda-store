import { useState } from 'react';
import type { BackupEntry } from '../../shared/types';
import { api } from '../api';
import { Icon } from '../components/Icons';
import { ConfirmModal, EmptyState, ErrorBlock, LoadingBlock, Spinner } from '../components/ui';
import { formatBytes, formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle, useToast } from '../state';

export function AdminBackupsPage() {
  useTitle('Backups | Loda Store Admin');
  const toast = useToast();
  const result = useAsync(() => api.backups(), []);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<BackupEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const backups = result.data?.items ?? [];

  const createBackup = async () => {
    setCreating(true);
    try {
      const response = await api.createBackup();
      result.setData((current) => ({ items: [response.backup, ...(current?.items ?? [])] }));
      toast.success(`Backup created (${formatBytes(response.backup.size)}).`);
    } catch (err) {
      toast.error(err);
    } finally {
      setCreating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteBackup(deleting.filename);
      result.setData((current) =>
        current ? { items: current.items.filter((item) => item.filename !== deleting.filename) } : current,
      );
      toast.success('Backup deleted from storage.');
      setDeleting(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>Backups</h2>
          <p>
            Complete JSON snapshots of the D1 database (apps, versions, settings, categories, log) stored in the R2 bucket
            under <span className="mono ltr">backups/</span>. The latest 30 backups are kept.
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload} disabled={creating}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void createBackup()} disabled={creating}>
            {creating ? <Spinner size="sm" /> : <Icon name="archive" size={16} />}
            {creating ? 'Creating backup…' : 'Create backup now'}
          </button>
        </div>
      </div>

      <div className="notice-box" style={{ marginBottom: 20 }}>
        <Icon name="info" size={18} />
        <div>
          <strong>Note:</strong> Backups contain admin data, settings, and the audit log as unencrypted JSON in your R2
          storage. Download only to a trusted device and store it securely; do not share publicly. Restore via D1 or
          Cloudflare tools manually.
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="archive" size={18} />
              Saved backups
            </h3>
            <p>Newest first</p>
          </div>
          <span className="badge badge-muted">{formatNumber(backups.length)} / 30 backups</span>
        </div>
        <div className="panel-body flush">
          {result.loading && !result.data ? (
            <LoadingBlock label="Loading backups…" />
          ) : result.error && !result.data ? (
            <div style={{ padding: 20 }}>
              <ErrorBlock message={result.error} onRetry={result.reload} />
            </div>
          ) : backups.length === 0 ? (
            <div style={{ padding: 20 }}>
              <EmptyState
                icon="archive"
                title="No backups yet"
                description="Create your first backup now to capture the catalog and settings. We recommend backing up before major changes and after publishing a new app."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => void createBackup()} disabled={creating}>
                    {creating ? <Spinner size="sm" /> : <Icon name="archive" size={17} />}
                    Create backup
                  </button>
                }
              />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Size</th>
                    <th>Created (UTC)</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {backups.map((backup) => (
                    <tr key={backup.key}>
                      <td>
                        <div className="cell-main">
                          <strong className="mono ltr break">{backup.filename}</strong>
                          <span className="mono ltr" style={{ fontSize: '0.72rem' }}>
                            {backup.key}
                          </span>
                        </div>
                      </td>
                      <td className="nowrap">{formatBytes(backup.size)}</td>
                      <td className="nowrap">{formatDateTime(backup.uploadedAt)}</td>
                      <td>
                        <div className="actions">
                          <a
                            href={api.backupDownloadUrl(backup.filename)}
                            className="btn btn-soft btn-sm"
                            download={backup.filename}
                          >
                            <Icon name="download" size={15} />
                            Download
                          </a>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => setDeleting(backup)}
                          >
                            <Icon name="trash" size={15} />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <div className="two-col" style={{ marginTop: 20 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="shieldCheck" size={18} />
                What's included
              </h3>
            </div>
          </div>
          <div className="panel-body">
            <ul className="prose" style={{ paddingInlineStart: 18, margin: 0 }}>
              <li>Categories and site text settings.</li>
              <li>App and version data (including hashes, file sizes, and storage paths).</li>
              <li>Screenshots and icon references.</li>
              <li>Admin accounts (without passwords) and the audit log.</li>
            </ul>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="cloud" size={18} />
                Restoring a backup
              </h3>
            </div>
          </div>
          <div className="panel-body">
            <p className="prose" style={{ margin: 0 }}>
              IPA files, icons, and screenshots are not included in the JSON backup; they remain in the R2 bucket. For a full
              restore, download the backup and copy the bucket with Cloudflare tools (rclone or Wrangler), then import the
              data into D1 as described in the README.
            </p>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={deleting !== null}
        title="Delete backup?"
        message={
          deleting ? (
            <>
              The file <span className="mono ltr">{deleting.filename}</span> will be permanently deleted from storage and cannot be recovered.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Delete backup"
        danger
        busy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
