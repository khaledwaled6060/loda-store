import { useRef, useState, type FormEvent } from 'react';
import type { AdminAppDetail, AdminScreenshotDto } from '../../shared/types';
import { api } from '../api';
import { AppIcon } from '../components/AppIcon';
import { Icon } from '../components/Icons';
import { ConfirmModal, Spinner } from '../components/ui';
import { formatDateTime } from '../../shared/format';
import { useToast } from '../state';

const MAX_ICON_BYTES = 3 * 1024 * 1024;
const MAX_SHOT_BYTES = 10 * 1024 * 1024;
const MAX_SHOTS = 8;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function readImageSize(file: File): Promise<{ width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth || null, height: image.naturalHeight || null });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: null, height: null });
    };
    image.src = url;
  });
}

type PendingDelete = { kind: 'icon' } | { kind: 'screenshot'; shot: AdminScreenshotDto } | null;

export function AppAssetsPanel({
  app,
  onAppChange,
}: {
  app: AdminAppDetail;
  onAppChange: (app: AdminAppDetail) => void;
}) {
  const toast = useToast();
  const iconInputRef = useRef<HTMLInputElement>(null);
  const shotInputRef = useRef<HTMLInputElement>(null);

  const [iconBusy, setIconBusy] = useState(false);
  const [shotFile, setShotFile] = useState<File | null>(null);
  const [shotCaption, setShotCaption] = useState('');
  const [shotBusy, setShotBusy] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [pending, setPending] = useState<PendingDelete>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const pickIcon = async (file: File | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.error('Unsupported icon format. Use PNG, JPEG, or WebP.');
      return;
    }
    if (file.size > MAX_ICON_BYTES) {
      toast.error('Icon exceeds 3 MB. Choose a smaller file.');
      return;
    }
    setIconBusy(true);
    try {
      const response = await api.uploadIcon(app.id, file);
      onAppChange(response.app);
      toast.success(app.iconUrl ? 'App icon replaced.' : 'App icon uploaded.');
    } catch (err) {
      toast.error(err);
    } finally {
      setIconBusy(false);
      if (iconInputRef.current) iconInputRef.current.value = '';
    }
  };

  const addScreenshot = async (event: FormEvent) => {
    event.preventDefault();
    if (!shotFile) {
      toast.error('Choose an image file first.');
      return;
    }
    if (!IMAGE_TYPES.includes(shotFile.type)) {
      toast.error('Unsupported image format. Use PNG, JPEG, or WebP.');
      return;
    }
    if (shotFile.size <= 0 || shotFile.size > MAX_SHOT_BYTES) {
      toast.error('Image must be 10 MB or smaller.');
      return;
    }
    setShotBusy(true);
    try {
      const dims = await readImageSize(shotFile);
      const response = await api.uploadScreenshot(app.id, shotFile, shotCaption.trim(), dims.width, dims.height);
      onAppChange(response.app);
      toast.success('Screenshot added.');
      setShotFile(null);
      setShotCaption('');
      if (shotInputRef.current) shotInputRef.current.value = '';
    } catch (err) {
      toast.error(err);
    } finally {
      setShotBusy(false);
    }
  };

  const moveScreenshot = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    const shots = app.screenshots;
    if (target < 0 || target >= shots.length) return;
    const ids = shots.map((shot) => shot.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setOrderBusy(true);
    try {
      const response = await api.reorderScreenshots(app.id, ids);
      onAppChange(response.app);
      toast.success('Screenshot order updated.');
    } catch (err) {
      toast.error(err);
    } finally {
      setOrderBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!pending) return;
    setDeleteBusy(true);
    try {
      if (pending.kind === 'icon') {
        const response = await api.deleteIcon(app.id);
        onAppChange(response.app);
        toast.success('Icon deleted.');
      } else {
        await api.deleteScreenshot(pending.shot.id);
        const refreshed = await api.adminApp(app.id);
        onAppChange(refreshed.app);
        toast.success('Screenshot deleted.');
      }
      setPending(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setDeleteBusy(false);
    }
  };

  const shotsLeft = Math.max(0, MAX_SHOTS - app.screenshots.length);

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>
            <Icon name="image" size={18} />
            Icon & screenshots
          </h3>
          <p>Assets are stored in Cloudflare R2 and served via store paths.</p>
        </div>
        <span className="badge badge-muted">{app.screenshots.length} / {MAX_SHOTS} screenshots</span>
      </div>
      <div className="panel-body stack" style={{ gap: 22 }}>
        <div>
          <div className="editor-section-title">
            <Icon name="star" size={17} />
            App icon
          </div>
          <div className="icon-editor">
            <AppIcon name={app.name} iconUrl={app.iconUrl} tintColor={app.tintColor} size={96} />
            <div className="icon-editor-actions">
              <div className="row">
                <input
                  ref={iconInputRef}
                  id="icon-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={iconBusy}
                  onChange={(event) => void pickIcon(event.target.files?.[0])}
                />
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  disabled={iconBusy}
                  onClick={() => iconInputRef.current?.click()}
                >
                  {iconBusy ? <Spinner size="sm" /> : <Icon name="upload" size={15} />}
                  {iconBusy ? 'Uploading…' : app.iconUrl ? 'Replace icon' : 'Upload icon'}
                </button>
                {app.iconUrl ? (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={iconBusy}
                    onClick={() => setPending({ kind: 'icon' })}
                  >
                    <Icon name="trash" size={15} />
                    Delete
                  </button>
                ) : null}
              </div>
              <span className="field-hint">
                PNG, JPEG, or WebP, up to 3 MB. A 1024×1024 square is recommended. An icon is required to publish the app.
              </span>
            </div>
          </div>
        </div>

        <hr className="divider" />

        <div className="stack" style={{ gap: 14 }}>
          <div className="editor-section-title" style={{ marginBottom: 0 }}>
            <Icon name="image" size={17} />
            Screenshots
          </div>

          <form className="form-grid" onSubmit={addScreenshot} style={{ alignItems: 'end' }}>
            <div className="field">
              <label className="field-label" htmlFor="shot-file">Image file</label>
              <input
                ref={shotInputRef}
                id="shot-file"
                type="file"
                className="input"
                accept="image/png,image/jpeg,image/webp"
                disabled={shotBusy || shotsLeft <= 0}
                onChange={(event) => setShotFile(event.target.files?.[0] ?? null)}
                style={{ paddingTop: 8, paddingBottom: 8, height: 46 }}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="shot-caption">
                Caption <span className="optional">Optional</span>
              </label>
              <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <input
                  id="shot-caption"
                  className="input"
                  value={shotCaption}
                  onChange={(event) => setShotCaption(event.target.value)}
                  placeholder="e.g. Home screen"
                  maxLength={200}
                  disabled={shotBusy || shotsLeft <= 0}
                />
                <button type="submit" className="btn btn-primary" disabled={shotBusy || !shotFile || shotsLeft <= 0}>
                  {shotBusy ? <Spinner size="sm" /> : <Icon name="plus" size={16} />}
                  {shotBusy ? 'Uploading…' : 'Add'}
                </button>
              </div>
            </div>
            <span className="field-hint span-2">
              {shotsLeft > 0
                ? `You can add ${shotsLeft} more image(s). Supported formats: PNG, JPEG, WebP, up to 10 MB each.`
                : 'Maximum reached (8 images). Delete one to add another.'}
            </span>
          </form>

          {app.screenshots.length === 0 ? (
            <p className="field-hint" style={{ padding: '14px 16px', border: '1px dashed var(--border-strong)', borderRadius: 14 }}>
              No screenshots yet. Add images from the app itself to display on its public page.
            </p>
          ) : (
            <div className="shot-grid">
              {app.screenshots.map((shot, index) => (
                <figure key={shot.id} className="shot-card" style={{ margin: 0 }}>
                  <img src={shot.url} alt={shot.caption || `Screenshot ${index + 1}`} loading="lazy" decoding="async" />
                  <figcaption className="shot-card-body">
                    <span title={shot.caption}>{shot.caption || `Screenshot ${index + 1}`}</span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--faint)' }}>
                      {shot.width && shot.height ? `${shot.width}×${shot.height}` : formatDateTime(new Date().toISOString())}
                    </span>
                    <div className="shot-card-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={orderBusy || index === 0}
                        onClick={() => void moveScreenshot(index, -1)}
                        aria-label="Move image earlier"
                        title="Move earlier"
                      >
                        <Icon name="chevronRight" size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={orderBusy || index === app.screenshots.length - 1}
                        onClick={() => void moveScreenshot(index, 1)}
                        aria-label="Move image later"
                        title="Move later"
                      >
                        <Icon name="chevronLeft" size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setPending({ kind: 'screenshot', shot })}
                        aria-label="Delete image"
                        title="Delete"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={pending !== null}
        title={pending?.kind === 'icon' ? 'Delete app icon?' : 'Delete screenshot?'}
        message={
          pending?.kind === 'icon'
            ? 'The icon file will be deleted from storage. The app will not display correctly in store cards, and you cannot republish it without uploading a new icon.'
            : 'The image will be permanently deleted from storage and the app page. You can upload another in its place.'
        }
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) setPending(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  );
}
