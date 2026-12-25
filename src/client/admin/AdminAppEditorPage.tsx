import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { AdminAppDetail, AppStatus, CategoryDto } from '../../shared/types';
import { api } from '../api';
import { AppAssetsPanel } from './AppAssetsPanel';
import { AppDetailsForm } from './AppDetailsForm';
import { AppVersionsPanel } from './AppVersionsPanel';
import { Icon } from '../components/Icons';
import { ConfirmModal, ErrorBlock, LoadingBlock, StatusBadge } from '../components/ui';
import { formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle, useToast } from '../state';

interface EditorData {
  app: AdminAppDetail | null;
  categories: CategoryDto[];
}

function statusToast(status: AppStatus): string {
  if (status === 'published') return 'App published and now visible in the store and feeds.';
  if (status === 'archived') return 'App archived and hidden from the store and feeds.';
  return 'App moved back to drafts and hidden from the store.';
}

export function AdminAppEditorPage() {
  const { id } = useParams();
  const isCreate = !id;
  const navigate = useNavigate();
  const toast = useToast();
  useTitle(isCreate ? 'Add App | Loda Store Admin' : 'Edit App | Loda Store Admin');

  const result = useAsync<EditorData>(async () => {
    const categories = (await api.adminCategories()).items;
    if (!id) return { app: null, categories };
    const response = await api.adminApp(id);
    return { app: response.app, categories };
  }, [id]);

  const [statusPending, setStatusPending] = useState<AppStatus | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const setApp = useCallback(
    (updated: AdminAppDetail) => {
      result.setData((current) => (current ? { ...current, app: updated } : current));
    },
    [result.setData],
  );

  if (result.loading && !result.data) {
    return <LoadingBlock label="Loading app…" />;
  }

  if (result.error && !result.data) {
    return (
      <div className="stack" style={{ gap: 14 }}>
        <Link to="/admin/apps" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }}>
          <Icon name="arrowRight" size={16} />
          Back to Apps
        </Link>
        <ErrorBlock message={result.error} onRetry={result.reload} />
      </div>
    );
  }

  if (!result.data) return null;
  const { app, categories } = result.data;

  if (isCreate || !app) {
    if (!isCreate && !result.loading) {
      return (
        <div className="stack" style={{ gap: 14 }}>
          <Link to="/admin/apps" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }}>
            <Icon name="arrowRight" size={16} />
            Back to Apps
          </Link>
          <div className="empty">
            <span className="empty-icon">
              <Icon name="package" size={28} />
            </span>
            <h3>App not found</h3>
            <p>The app may have been deleted or the link is invalid.</p>
            <Link to="/admin/apps" className="btn btn-primary">
              <Icon name="grid" size={17} />
              Apps list
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="stack" style={{ gap: 18 }}>
        <div className="row-between">
          <div>
            <Link to="/admin/apps" className="btn btn-ghost btn-sm">
              <Icon name="arrowRight" size={16} />
              Back to Apps
            </Link>
            <h2 style={{ marginTop: 12, fontSize: '1.45rem' }}>Add a new app</h2>
            <p className="muted" style={{ fontSize: '0.9rem', marginTop: 4 }}>
              Enter the app details first. Once created, you can upload the icon, screenshots, and IPA file, then publish it.
            </p>
          </div>
        </div>
        <section className="panel">
          <AppDetailsForm
            app={null}
            categories={categories}
            onSaved={(created, wasCreated) => {
              if (wasCreated) navigate(`/admin/apps/${created.id}`, { replace: true });
            }}
          />
        </section>
      </div>
    );
  }

  const hasIcon = Boolean(app.iconKey);
  const hasPublishedVersion = app.publishedVersionCount > 0;
  const published = app.status === 'published';

  const runStatus = async (status: AppStatus) => {
    setStatusBusy(true);
    try {
      const response = await api.setAppStatus(app.id, status);
      setApp(response.app);
      toast.success(statusToast(status));
      setStatusPending(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setStatusBusy(false);
    }
  };

  const runDelete = async () => {
    setDeleteBusy(true);
    try {
      await api.deleteApp(app.id);
      toast.success(`"${app.name}" and all its files were permanently deleted.`);
      setDeleteOpen(false);
      navigate('/admin/apps', { replace: true });
    } catch (err) {
      toast.error(err);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="admin-page-head">
        <div>
          <Link to="/admin/apps" className="btn btn-ghost btn-sm">
            <Icon name="arrowRight" size={16} />
            Back to Apps
          </Link>
          <div className="row" style={{ marginTop: 12, alignItems: 'center' }}>
            <h2>{app.name}</h2>
            <StatusBadge status={app.status} />
            {app.featured ? (
              <span className="badge badge-gold">
                <Icon name="star" size={12} />
                Featured
              </span>
            ) : null}
          </div>
          <p>
            <span className="mono ltr">{app.slug}</span> · Created {formatDateTime(app.createdAt)} ·{' '}
            {formatNumber(app.downloadCount)} downloads
          </p>
        </div>
        <div className="row">
          {published ? (
            <Link to={`/apps/${app.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <Icon name="external" size={16} />
              View in Store
            </Link>
          ) : null}
          <Link to="/admin/apps" className="btn btn-ghost">
            <Icon name="list" size={16} />
            All Apps
          </Link>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="shield" size={18} />
              Publishing status
            </h3>
            <p>The app appears in the store and feeds only when its status is Published and at least one version is published.</p>
          </div>
          <div className="row">
            {published ? (
              <>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatusPending('draft')}>
                  <Icon name="edit" size={15} />
                  Move to Draft
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatusPending('archived')}>
                  <Icon name="archive" size={15} />
                  Archive & Hide
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setStatusPending('published')}>
                <Icon name="checkCircle" size={15} />
                Publish App
              </button>
            )}
          </div>
        </div>
        <div className="panel-body stack" style={{ gap: 14 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className={`badge ${hasIcon ? 'badge-success' : 'badge-danger'}`}>
              <Icon name={hasIcon ? 'checkCircle' : 'alertCircle'} size={13} />
              Icon {hasIcon ? 'uploaded' : 'missing'}
            </span>
            <span className={`badge ${hasPublishedVersion ? 'badge-success' : 'badge-danger'}`}>
              <Icon name={hasPublishedVersion ? 'checkCircle' : 'alertCircle'} size={13} />
              {hasPublishedVersion ? `${app.publishedVersionCount} published version(s)` : 'No published version'}
            </span>
            <span className="badge badge-muted">{app.versionCount} versions total</span>
            {app.publishedAt ? (
              <span className="badge badge-muted">First published: {formatDateTime(app.publishedAt)}</span>
            ) : null}
          </div>

          {!published && !(hasIcon && hasPublishedVersion) ? (
            <div className="alert alert-warn">
              <Icon name="alertTriangle" size={18} />
              <div>
                The server will not allow publishing until these requirements are met:
                {!hasIcon ? <span> Upload an app icon in the Assets section below.</span> : null}
                {!hasPublishedVersion ? <span> Upload a published version (or publish an existing one) in the Versions section.</span> : null}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="panel">
        <AppDetailsForm app={app} categories={categories} onSaved={(updated) => setApp(updated)} />
      </section>

      <AppAssetsPanel app={app} onAppChange={setApp} />

      <AppVersionsPanel app={app} onAppChange={setApp} />

      <section className="panel danger-zone">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="alertTriangle" size={18} />
              Danger zone
            </h3>
            <p>Deleting an app is permanent and cannot be undone.</p>
          </div>
        </div>
        <div className="panel-body row-between">
          <p className="field-hint" style={{ maxWidth: 620 }}>
            Deleting the app removes its page and data, all its versions, screenshots, icon, and IPA files stored in R2. Download
            links and feeds pointing to it will stop working after deletion.
          </p>
          <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
            <Icon name="trash" size={17} />
            Delete app permanently
          </button>
        </div>
      </section>

      <ConfirmModal
        open={statusPending !== null}
        title="Change app publishing status"
        message={
          statusPending === 'published' ? (
            <>
              "{app.name}" will appear in the public store and the AltStore, SideStore, Feather, and ESign feeds. Make sure you
              have distribution rights and that its details, assets, and published version are correct.
            </>
          ) : statusPending === 'archived' ? (
            <>
              The "{app.name}" page will be hidden and its versions removed from feeds immediately. Its data and files remain
              saved so it can be republished later.
            </>
          ) : (
            <>
              "{app.name}" will return to Draft status and disappear from the store and feeds, with versions and assets left intact.
            </>
          )
        }
        confirmLabel={
          statusPending === 'published' ? 'Publish App' : statusPending === 'archived' ? 'Archive App' : 'Move to Draft'
        }
        busy={statusBusy}
        onCancel={() => {
          if (!statusBusy) setStatusPending(null);
        }}
        onConfirm={() => {
          if (statusPending) void runStatus(statusPending);
        }}
      />

      <ConfirmModal
        open={deleteOpen}
        title="Delete app permanently?"
        message={
          <>
            "{app.name}" will be deleted permanently along with all versions ({app.versionCount}), screenshots, icon, and stored
            IPA files. This cannot be undone.
          </>
        }
        confirmLabel="Delete permanently"
        danger
        busy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) setDeleteOpen(false);
        }}
        onConfirm={() => void runDelete()}
      />
    </div>
  );
}
