import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import type { AdminAppDetail, AdminUploadDto, AdminVersionDto } from '../../shared/types';
import { api } from '../api';
import { Icon } from '../components/Icons';
import { ConfirmModal, Spinner, StatusBadge } from '../components/ui';
import { uploadIpa, type UploadProgress } from '../lib/upload';
import { formatBytes, formatDateTime, formatNumber, shortSha } from '../../shared/format';
import { useAsync, useToast } from '../state';

const MAX_IPA_BYTES = 4 * 1024 * 1024 * 1024;
const OS_RE = /^\d+(?:\.\d+){0,2}$/;

const UPLOAD_STATUS_LABEL: Record<AdminUploadDto['status'], string> = {
  uploading: 'Uploading',
  completed: 'Completed',
  failed: 'Failed',
  aborted: 'Aborted',
};

function uploadStatusClass(status: AdminUploadDto['status']): string {
  if (status === 'completed') return 'badge badge-success';
  if (status === 'failed') return 'badge badge-danger';
  if (status === 'uploading') return 'badge badge-gold';
  return 'badge badge-muted';
}

interface EditState {
  id: string;
  version: string;
  minOs: string;
  changelog: string;
}

export function AppVersionsPanel({
  app,
  onAppChange,
}: {
  app: AdminAppDetail;
  onAppChange: (app: AdminAppDetail) => void;
}) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadPanelRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [version, setVersion] = useState('');
  const [build, setBuild] = useState('');
  const [minOs, setMinOs] = useState('');
  const [changelog, setChangelog] = useState('');
  const [publish, setPublish] = useState(true);

  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<AdminVersionDto | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);

  const [busyVersionId, setBusyVersionId] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [deleting, setDeleting] = useState<AdminVersionDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const uploads = useAsync(() => api.uploads(), [app.id]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!edit) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !editBusy) setEdit(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [edit, editBusy]);

  const recentUploads = useMemo(
    () => (uploads.data?.items ?? []).filter((item) => item.appId === app.id).slice(0, 6),
    [uploads.data, app.id],
  );

  const setSelectedFile = (next: File | null) => {
    if (!next) {
      setFile(null);
      return;
    }
    if (!/\.ipa$/i.test(next.name)) {
      toast.error('Only .ipa files are supported.');
      return;
    }
    if (next.size <= 0) {
      toast.error('The selected file is empty.');
      return;
    }
    if (next.size > MAX_IPA_BYTES) {
      toast.error('File exceeds the 4 GB limit.');
      return;
    }
    setFile(next);
  };

  const onFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(event.target.files?.[0] ?? null);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (uploading) return;
    setSelectedFile(event.dataTransfer.files?.[0] ?? null);
  };

  const startReplace = (versionRow: AdminVersionDto) => {
    if (uploading) return;
    setReplaceTarget(versionRow);
    setFile(null);
    setProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    window.setTimeout(() => uploadPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const cancelReplace = () => {
    if (uploading) return;
    setReplaceTarget(null);
    setFile(null);
    setProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submitUpload = async (event: FormEvent) => {
    event.preventDefault();
    if (uploading) return;
    if (!file) {
      toast.error('Choose an IPA file first.');
      return;
    }
    if (!replaceTarget) {
      if (!version.trim()) {
        toast.error('Version number is required (e.g. 1.0.0).');
        return;
      }
    }
    if (!replaceTarget && minOs.trim() && !OS_RE.test(minOs.trim())) {
      toast.error('Invalid minimum iOS version. Use a format like 16.0 or 16.4.1.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setUploading(true);
    setProgress({ phase: 'hashing', percent: 0, message: 'Calculating SHA-256 hash…' });

    const target = replaceTarget;
    try {
      const input = target
        ? { replaceVersionId: target.id }
        : {
            appId: app.id,
            version: version.trim(),
            build: build.trim(),
            minOs: minOs.trim() || null,
            changelog: changelog.trim(),
            publish,
          };
      const result = await uploadIpa(file, input, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      const refreshed = await api.adminApp(app.id);
      onAppChange(refreshed.app);
      toast.success(
        target
          ? `Version ${target.version} file replaced successfully after verification.`
          : `Version ${result.version.version} uploaded and passed IPA structure verification.`,
      );
      setFile(null);
      setReplaceTarget(null);
      setVersion('');
      setBuild('');
      setMinOs('');
      setChangelog('');
      setPublish(true);
      setProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info('Upload canceled.');
      } else {
        toast.error(err);
      }
      setProgress(null);
    } finally {
      setUploading(false);
      abortRef.current = null;
      uploads.reload();
    }
  };

  const toggleVersionStatus = async (versionRow: AdminVersionDto) => {
    const next = versionRow.status === 'published' ? 'draft' : 'published';
    setBusyVersionId(versionRow.id);
    try {
      const response = await api.updateVersion(versionRow.id, { status: next });
      onAppChange(response.app);
      toast.success(
        next === 'published'
          ? `Version ${versionRow.version} published. It will appear in feeds if the app is published.`
          : `Version ${versionRow.version} removed from the store and returned to Draft.`,
      );
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyVersionId(null);
    }
  };

  const openEdit = (versionRow: AdminVersionDto) => {
    setEdit({
      id: versionRow.id,
      version: versionRow.version,
      minOs: versionRow.minOs ?? '',
      changelog: versionRow.changelog ?? '',
    });
  };

  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!edit) return;
    const os = edit.minOs.trim();
    if (os && !OS_RE.test(os)) {
      toast.error('Invalid minimum iOS version. Use a format like 16.0 or 16.4.1.');
      return;
    }
    setEditBusy(true);
    try {
      const response = await api.updateVersion(edit.id, {
        minOs: os || null,
        changelog: edit.changelog.trim(),
      });
      onAppChange(response.app);
      toast.success(`Version ${edit.version} details updated.`);
      setEdit(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const response = await api.deleteVersion(deleting.id);
      onAppChange(response.app);
      toast.success(`Version ${deleting.version} and its file were permanently deleted from storage.`);
      setDeleting(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="layers" size={18} />
              Versions
            </h3>
            <p>Each version is linked to one IPA file stored in R2. You can publish, unpublish, edit, replace, and delete.</p>
          </div>
          <span className="badge badge-muted">{formatNumber(app.versions.length)} versions</span>
        </div>
        <div className="panel-body stack" style={{ gap: 12 }}>
          {app.versions.length === 0 ? (
            <p className="field-hint" style={{ padding: '16px', border: '1px dashed var(--border-strong)', borderRadius: 14 }}>
              No versions yet. Upload your first IPA file using the form below; the file is automatically checked (archive
              structure, Info.plist, bundle ID match) before the version is saved.
            </p>
          ) : (
            app.versions.map((versionRow) => {
              const isLiveLatest = app.status === 'published' && versionRow.version === app.version && versionRow.build === app.build && versionRow.status === 'published';
              const busy = busyVersionId === versionRow.id || uploading;
              return (
                <article key={versionRow.id} className={`version-card${versionRow.status === 'published' ? ' is-published' : ''}`}>
                  <div className="version-card-head">
                    <div className="version-card-title">
                      <strong className="ltr">Version {versionRow.version}</strong>
                      {versionRow.build ? <span className="badge ltr">Build {versionRow.build}</span> : null}
                      <StatusBadge status={versionRow.status} />
                      {isLiveLatest ? <span className="badge badge-gold">Live version</span> : null}
                    </div>
                    <div className="version-card-actions">
                      <button
                        type="button"
                        className={`btn btn-sm ${versionRow.status === 'published' ? 'btn-ghost' : 'btn-soft'}`}
                        disabled={busy || uploading}
                        onClick={() => void toggleVersionStatus(versionRow)}
                      >
                        {busyVersionId === versionRow.id ? (
                          <Spinner size="sm" />
                        ) : (
                          <Icon name={versionRow.status === 'published' ? 'eyeOff' : 'checkCircle'} size={15} />
                        )}
                        {versionRow.status === 'published' ? 'Unpublish' : 'Publish version'}
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy || uploading} onClick={() => openEdit(versionRow)}>
                        <Icon name="edit" size={15} />
                        Edit
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy || uploading} onClick={() => startReplace(versionRow)}>
                        <Icon name="refresh" size={15} />
                        Replace file
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busy || uploading}
                        onClick={() => setDeleting(versionRow)}
                      >
                        <Icon name="trash" size={15} />
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="version-card-meta">
                    <span>Size: <b>{formatBytes(versionRow.sizeBytes)}</b></span>
                    <span>Min iOS: <b className="ltr">{versionRow.minOs ? versionRow.minOs : 'Not specified'}</b></span>
                    <span>Downloads: <b>{formatNumber(versionRow.downloadCount)}</b></span>
                    <span>Uploaded: <b>{formatDateTime(versionRow.createdAt)}</b></span>
                    {versionRow.publishedAt ? <span>Published: <b>{formatDateTime(versionRow.publishedAt)}</b></span> : null}
                  </div>
                  <div className="version-card-meta">
                    <span>File: <b className="mono" dir="ltr">{versionRow.fileName}</b></span>
                    <span>
                      SHA-256: <b className="mono" dir="ltr" title={versionRow.sha256}>{shortSha(versionRow.sha256)}</b>
                    </span>
                  </div>
                  {versionRow.changelog ? <p className="version-note">{versionRow.changelog}</p> : null}
                </article>
              );
            })
          )}
        </div>
      </section>

      <section ref={uploadPanelRef} className="panel" style={replaceTarget ? { borderColor: 'var(--saffron-line)' } : undefined}>
        <form onSubmit={submitUpload} noValidate>
          <div className="panel-head">
            <div>
              <h3>
                <Icon name={replaceTarget ? 'refresh' : 'upload'} size={18} />
                {replaceTarget ? `Replace version ${replaceTarget.version} file` : 'Upload a new version (IPA)'}
              </h3>
              <p>
                {replaceTarget
                  ? 'Only the IPA file is replaced; version number, build, and publishing status are preserved.'
                  : 'Upload an authorized IPA file; it is uploaded in 8 MB chunks, then the server verifies its structure and hash.'}
              </p>
            </div>
            {replaceTarget ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={cancelReplace} disabled={uploading}>
                <Icon name="x" size={15} />
                Cancel replacement
              </button>
            ) : null}
          </div>

          <div className="panel-body stack" style={{ gap: 16 }}>
            {replaceTarget ? (
              <div className="alert alert-warn">
                <Icon name="refresh" size={18} />
                <div>
                  <strong>File replacement mode:</strong> Version <span className="ltr">{replaceTarget.version}</span>
                  {replaceTarget.build ? <> (Build <span className="ltr">{replaceTarget.build}</span>)</> : null} — current file{' '}
                  <span className="mono" dir="ltr">{replaceTarget.fileName}</span> ({formatBytes(replaceTarget.sizeBytes)}). The old
                  file is removed from R2 after a successful replacement.
                </div>
              </div>
            ) : (
              <div className="form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="ver-version">Version number *</label>
                  <input
                    id="ver-version"
                    className="input input-ltr mono"
                    value={version}
                    onChange={(event) => setVersion(event.target.value)}
                    placeholder="1.0.0"
                    maxLength={64}
                    disabled={uploading}
                  />
                  <span className="field-hint">e.g. 1.2.0 or 2.0.1. Must be unique for the same build number.</span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="ver-build">
                    Build number <span className="optional">Optional</span>
                  </label>
                  <input
                    id="ver-build"
                    className="input input-ltr mono"
                    value={build}
                    onChange={(event) => setBuild(event.target.value)}
                    placeholder="100"
                    maxLength={64}
                    disabled={uploading}
                  />
                  <span className="field-hint">Internal build number that distinguishes releases sharing the same version number.</span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="ver-minos">
                    Minimum iOS <span className="optional">Optional</span>
                  </label>
                  <input
                    id="ver-minos"
                    className="input input-ltr mono"
                    value={minOs}
                    onChange={(event) => setMinOs(event.target.value)}
                    placeholder="16.0"
                    maxLength={12}
                    disabled={uploading}
                  />
                  <span className="field-hint">e.g. 16.0 or 17.4.1. Leave blank if not specified.</span>
                </div>
                <div className="field">
                  <label className="field-label">Version status after upload</label>
                  <label className="check" style={{ minHeight: 46 }}>
                    <input
                      type="checkbox"
                      checked={publish}
                      onChange={(event) => setPublish(event.target.checked)}
                      disabled={uploading}
                    />
                    <span>Publish version immediately (if unchecked, saved as Draft)</span>
                  </label>
                  <span className="field-hint">Publishing a version does not publish the app automatically; the app must also be Published.</span>
                </div>
                <div className="field span-2">
                  <label className="field-label" htmlFor="ver-changelog">
                    Changelog <span className="optional">Optional</span>
                  </label>
                  <textarea
                    id="ver-changelog"
                    className="textarea"
                    rows={3}
                    value={changelog}
                    onChange={(event) => setChangelog(event.target.value)}
                    placeholder="What's new in this version?"
                    maxLength={6000}
                    disabled={uploading}
                  />
                </div>
              </div>
            )}

            <div className="stack" style={{ gap: 8 }}>
              <div
                className={`dropzone${dragOver ? ' is-drag' : ''}${file ? ' has-file' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!uploading) setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ipa,application/octet-stream"
                  aria-label="Choose IPA file"
                  onChange={onFileInput}
                  disabled={uploading}
                />
                <span className="dropzone-icon">
                  <Icon name={file ? 'package' : 'upload'} size={24} />
                </span>
                {file ? (
                  <>
                    <strong className="break" dir="ltr">
                      {file.name}
                    </strong>
                    <span>{formatBytes(file.size)} — ready to upload</span>
                  </>
                ) : (
                  <>
                    <strong>Drag an IPA file here or click to choose</strong>
                    <span>Max 4 GB · must contain Payload/&lt;Name&gt;.app/Info.plist</span>
                  </>
                )}
              </div>
              {file ? (
                <div className="row">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Icon name="refresh" size={15} />
                    Change file
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={uploading}
                    onClick={() => {
                      setFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                  >
                    <Icon name="x" size={15} />
                    Remove selected file
                  </button>
                </div>
              ) : null}
            </div>

            {progress || uploading ? (
              <div className="upload-progress" role="status" aria-live="polite">
                <div className="upload-progress-head">
                  <strong>
                    <Icon
                      name={
                        progress?.phase === 'hashing'
                          ? 'shieldCheck'
                          : progress?.phase === 'finalizing'
                            ? 'scan'
                            : progress?.phase === 'starting'
                              ? 'cloud'
                              : 'upload'
                      }
                      size={16}
                      style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 6 }}
                    />
                    {progress?.message ?? 'Uploading…'}
                  </strong>
                  <span>{progress ? `${progress.percent}%` : '…'}</span>
                </div>
                <div
                  className={`progress${progress?.phase === 'starting' || progress?.phase === 'finalizing' ? ' progress-indeterminate' : ''}`}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress?.percent ?? 0}
                  aria-label="IPA upload progress"
                >
                  <div
                    className="progress-bar"
                    style={{ width: progress?.phase === 'uploading' ? `${progress.percent}%` : undefined }}
                  />
                </div>
                <span className="field-hint">
                  Do not close the page during upload. For large files, hashing and uploading may take several minutes depending
                on your connection speed.
                </span>
              </div>
            ) : null}
          </div>

          <div className="panel-foot">
            <span className="field-hint">
              {replaceTarget ? 'The new file will be rejected if its bundle ID or IPA structure does not match the app.' : 'A version is saved only after passing the structure and bundle ID checks.'}
            </span>
            <div className="row">
              {uploading ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => abortRef.current?.abort()}
                >
                  <Icon name="x" size={16} />
                  Cancel upload
                </button>
              ) : null}
              <button type="submit" className="btn btn-primary" disabled={uploading || !file}>
                {uploading ? <Spinner size="sm" /> : <Icon name={replaceTarget ? 'refresh' : 'upload'} size={17} />}
                {uploading ? 'Uploading & verifying…' : replaceTarget ? 'Replace file now' : 'Upload version'}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="clock" size={18} />
              Recent uploads for this app
            </h3>
            <p>Log of recent upload and verification sessions</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={uploads.reload}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
        </div>
        <div className="panel-body flush">
          {uploads.loading && !uploads.data ? (
            <div className="table-empty">Loading upload log…</div>
          ) : recentUploads.length === 0 ? (
            <div className="table-empty">No uploads recorded for this app yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {recentUploads.map((upload) => (
                    <tr key={upload.id}>
                      <td>
                        <span className="mono ltr break">{upload.fileName}</span>
                        {upload.error ? (
                          <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--danger)' }}>{upload.error}</span>
                        ) : null}
                      </td>
                      <td className="nowrap">{formatBytes(upload.totalSize)}</td>
                      <td>
                        <span className={uploadStatusClass(upload.status)}>{UPLOAD_STATUS_LABEL[upload.status]}</span>
                      </td>
                      <td className="nowrap">{formatDateTime(upload.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {edit ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !editBusy) setEdit(null);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-label={`Edit version ${edit.version}`}>
            <h3>Edit version {edit.version} details</h3>
            <form className="stack" onSubmit={saveEdit} noValidate style={{ marginTop: 12 }}>
              <div className="field">
                <label className="field-label" htmlFor="edit-minos">
                  Minimum iOS <span className="optional">Optional</span>
                </label>
                <input
                  id="edit-minos"
                  className="input input-ltr mono"
                  value={edit.minOs}
                  onChange={(event) => setEdit({ ...edit, minOs: event.target.value })}
                  placeholder="16.0"
                  maxLength={12}
                  disabled={editBusy}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="edit-changelog">Changelog</label>
                <textarea
                  id="edit-changelog"
                  className="textarea"
                  rows={5}
                  value={edit.changelog}
                  onChange={(event) => setEdit({ ...edit, changelog: event.target.value })}
                  placeholder="What's new in this version?"
                  maxLength={6000}
                  disabled={editBusy}
                />
              </div>
              <div className="modal-actions">
                <button type="submit" className="btn btn-primary" disabled={editBusy}>
                  {editBusy ? <Spinner size="sm" /> : <Icon name="check" size={17} />}
                  {editBusy ? 'Saving…' : 'Save changes'}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)} disabled={editBusy}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={deleting !== null}
        title="Delete version permanently?"
        message={
          deleting ? (
            <>
              Version <strong className="ltr">{deleting.version}</strong>
              {deleting.build ? <> (Build <span className="ltr">{deleting.build}</span>)</> : null} and its IPA file will be permanently
              deleted from storage, and old download links for it will stop working. Past download records remain in analytics.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Delete version"
        danger
        busy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
