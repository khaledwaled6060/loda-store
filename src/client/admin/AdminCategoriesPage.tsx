import { useMemo, useState, type FormEvent } from 'react';
import type { CategoryDto } from '../../shared/types';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { ConfirmModal, EmptyState, ErrorBlock, LoadingBlock, Spinner } from '../components/ui';
import { formatNumber } from '../../shared/format';
import { errorMessage, useAsync, useTitle, useToast } from '../state';

interface CategoryForm {
  slug: string;
  nameAr: string;
  nameEn: string;
  sortOrder: string;
}

const EMPTY_FORM: CategoryForm = { slug: '', nameAr: '', nameEn: '', sortOrder: '0' };
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function AdminCategoriesPage() {
  useTitle('Categories | Loda Store Admin');
  const toast = useToast();
  const result = useAsync(() => api.adminCategories(), []);
  const [form, setForm] = useState<CategoryForm>(EMPTY_FORM);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<CategoryDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const categories = useMemo(
    () => [...(result.data?.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.nameAr.localeCompare(b.nameAr, 'ar')),
    [result.data],
  );

  const set = <K extends keyof CategoryForm>(key: K, value: CategoryForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditing(null);
    setError('');
    setDetails([]);
  };

  const startEdit = (category: CategoryDto) => {
    setEditing(category);
    setForm({
      slug: category.slug,
      nameAr: category.nameAr,
      nameEn: category.nameEn ?? '',
      sortOrder: String(category.sortOrder ?? 0),
    });
    setError('');
    setDetails([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setDetails([]);
    const slug = form.slug.trim().toLowerCase();
    const nameAr = form.nameAr.trim();
    if (!SLUG_RE.test(slug)) {
      setError('Slug must contain only lowercase letters, numbers, and hyphens (e.g. productivity).');
      return;
    }
    if (!nameAr) {
      setError('Arabic category name is required.');
      return;
    }
    const orderRaw = Number(form.sortOrder);
    const sortOrder = Number.isFinite(orderRaw) ? Math.max(0, Math.min(9999, Math.trunc(orderRaw))) : 0;
    setBusy(true);
    try {
      const payload = { slug, nameAr, nameEn: form.nameEn.trim(), sortOrder };
      if (editing) {
        const response = await api.updateCategory(editing.id, payload);
        result.setData((current) =>
          current
            ? { items: current.items.map((item) => (item.id === response.category.id ? { ...item, ...response.category } : item)) }
            : current,
        );
        toast.success('Category updated.');
      } else {
        const response = await api.createCategory(payload);
        result.setData((current) => (current ? { items: [...current.items, { ...response.category, appCount: 0 }] } : current));
        toast.success('Category added.');
      }
      resetForm();
    } catch (err) {
      setError(errorMessage(err));
      setDetails(err instanceof ApiError && err.details ? err.details : []);
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteCategory(deleting.id);
      result.setData((current) =>
        current ? { items: current.items.filter((item) => item.id !== deleting.id) } : current,
      );
      if (editing?.id === deleting.id) resetForm();
      toast.success(`Category "${deleting.nameAr}" deleted.`);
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
          <h2>Categories</h2>
          <p>Organize apps into categories shown as cards on the home page and as filters on the Apps page.</p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
        </div>
      </div>

      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name={editing ? 'edit' : 'plus'} size={18} />
                {editing ? `Edit category: ${editing.nameAr}` : 'Add a new category'}
              </h3>
              <p>
                {editing
                  ? 'Edit the category name or sort order. Changing the slug affects existing filter links.'
                  : 'Add a new category to organize the catalog. You can add custom categories beyond the defaults.'}
              </p>
            </div>
          </div>
          <form onSubmit={submit} noValidate>
            <div className="panel-body stack" style={{ gap: 14 }}>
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
              <div className="form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="cat-name-ar">Name (Arabic) *</label>
                  <input
                    id="cat-name-ar"
                    className="input"
                    value={form.nameAr}
                    onChange={(event) => set('nameAr', event.target.value)}
                    placeholder="e.g. Productivity"
                    maxLength={60}
                    required
                    disabled={busy}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="cat-name-en">
                    Name (English) <span className="optional">Optional</span>
                  </label>
                  <input
                    id="cat-name-en"
                    className="input input-ltr"
                    value={form.nameEn}
                    onChange={(event) => set('nameEn', event.target.value)}
                    placeholder="Productivity"
                    maxLength={60}
                    disabled={busy}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="cat-slug">Slug *</label>
                  <input
                    id="cat-slug"
                    className="input input-ltr mono"
                    value={form.slug}
                    onChange={(event) => set('slug', event.target.value.toLowerCase())}
                    placeholder="productivity"
                    maxLength={40}
                    required
                    disabled={busy}
                  />
                  <span className="field-hint">Lowercase letters, numbers, and hyphens only.</span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="cat-order">Display order</label>
                  <input
                    id="cat-order"
                    className="input input-ltr"
                    type="number"
                    min={0}
                    max={9999}
                    step={1}
                    value={form.sortOrder}
                    onChange={(event) => set('sortOrder', event.target.value)}
                    disabled={busy}
                  />
                  <span className="field-hint">Lower numbers appear first.</span>
                </div>
              </div>
            </div>
            <div className="panel-foot">
              <span className="field-hint">
                {editing ? 'Changes are recorded in the audit log.' : 'The category appears in filters automatically once it has published apps.'}
              </span>
              <div className="row">
                {editing ? (
                  <button type="button" className="btn btn-ghost" onClick={resetForm} disabled={busy}>
                    Cancel editing
                  </button>
                ) : null}
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? <Spinner size="sm" /> : <Icon name={editing ? 'check' : 'plus'} size={17} />}
                  {busy ? 'Saving…' : editing ? 'Save changes' : 'Add category'}
                </button>
              </div>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="folder" size={18} />
                Existing categories
              </h3>
              <p>Number of apps linked to each category (published and drafts).</p>
            </div>
            <span className="badge badge-muted">{formatNumber(categories.length)} categories</span>
          </div>
          <div className="panel-body flush">
            {result.loading && !result.data ? (
              <LoadingBlock label="Loading categories…" />
            ) : result.error && !result.data ? (
              <div style={{ padding: 20 }}>
                <ErrorBlock message={result.error} onRetry={result.reload} />
              </div>
            ) : categories.length === 0 ? (
              <div style={{ padding: 20 }}>
                <EmptyState
                  icon="folder"
                  title="No categories yet"
                  description="Add your first category using the form on the left to organize the store catalog."
                />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Slug</th>
                      <th>Order</th>
                      <th>Apps</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr key={category.id} className={editing?.id === category.id ? 'is-selected' : undefined}>
                        <td>
                          <div className="cell-main">
                            <strong>{category.nameAr}</strong>
                            {category.nameEn ? <span className="ltr">{category.nameEn}</span> : null}
                          </div>
                        </td>
                        <td>
                          <span className="mono ltr">{category.slug}</span>
                        </td>
                        <td>{formatNumber(category.sortOrder)}</td>
                        <td>
                          <span className="badge badge-muted">{formatNumber(category.appCount ?? 0)}</span>
                        </td>
                        <td>
                          <div className="actions">
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(category)}>
                              <Icon name="edit" size={15} />
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setDeleting(category)}
                              title={
                                (category.appCount ?? 0) > 0
                                  ? 'Cannot delete a category with linked apps until they are moved'
                                  : 'Delete category'
                              }
                            >
                              <Icon name="trash" size={15} />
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
      </div>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="info" size={18} />
              How are categories used in feeds?
            </h3>
            <p>
              Each category is mapped to the closest standard AltStore category by slug (such as games, utilities, or
              photo-video), while the Arabic name appears as-is in the store UI.
            </p>
          </div>
        </div>
      </section>

      <ConfirmModal
        open={deleting !== null}
        title="Delete category?"
        message={
          deleting ? (
            (deleting.appCount ?? 0) > 0 ? (
              <>
                Category "{deleting.nameAr}" is linked to {formatNumber(deleting.appCount ?? 0)} apps. The server will not allow
                deleting it until the apps are moved to another category or unassigned.
              </>
            ) : (
              <>
                Category "{deleting.nameAr}" (<span className="mono ltr">{deleting.slug}</span>) will be permanently deleted. No
                apps are currently linked to it.
              </>
            )
          ) : (
            ''
          )
        }
        confirmLabel="Delete category"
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
