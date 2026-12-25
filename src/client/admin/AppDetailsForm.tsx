import { useEffect, useState, type FormEvent } from 'react';
import type { AdminAppDetail, CategoryDto } from '../../shared/types';
import { categoryLabel } from '../../shared/categories';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { Spinner } from '../components/ui';
import { errorMessage, useToast } from '../state';

export interface AppFormValues {
  name: string;
  nameEn: string;
  slug: string;
  bundleId: string;
  developerName: string;
  subtitle: string;
  description: string;
  tintColor: string;
  categoryId: string;
  featured: boolean;
  featuredRank: string;
  sourceUrl: string;
  licenseNote: string;
}

export const EMPTY_APP_FORM: AppFormValues = {
  name: '',
  nameEn: '',
  slug: '',
  bundleId: '',
  developerName: '',
  subtitle: '',
  description: '',
  tintColor: '#F5B942',
  categoryId: '',
  featured: false,
  featuredRank: '0',
  sourceUrl: '',
  licenseNote: '',
};

export function appToForm(app: AdminAppDetail): AppFormValues {
  return {
    name: app.name,
    nameEn: app.nameEn ?? '',
    slug: app.slug,
    bundleId: app.bundleId,
    developerName: app.developerName,
    subtitle: app.subtitle ?? '',
    description: app.description ?? '',
    tintColor: app.tintColor || '#F5B942',
    categoryId: app.categoryId ?? '',
    featured: Boolean(app.featured),
    featuredRank: String(app.featuredRank ?? 0),
    sourceUrl: app.sourceUrl ?? '',
    licenseNote: app.licenseNote ?? '',
  };
}

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function formToPayload(form: AppFormValues): Record<string, unknown> {
  const rankRaw = Number(form.featuredRank);
  const featuredRank = Number.isFinite(rankRaw) ? Math.max(0, Math.min(9999, Math.trunc(rankRaw))) : 0;
  return {
    name: form.name.trim(),
    nameEn: form.nameEn.trim(),
    slug: form.slug.trim(),
    bundleId: form.bundleId.trim(),
    developerName: form.developerName.trim(),
    subtitle: form.subtitle.trim(),
    description: form.description.trim(),
    tintColor: form.tintColor.trim(),
    categoryId: form.categoryId.trim() ? form.categoryId.trim() : null,
    featured: form.featured,
    featuredRank,
    sourceUrl: form.sourceUrl.trim(),
    licenseNote: form.licenseNote.trim(),
  };
}

export function AppDetailsForm({
  app,
  categories,
  onSaved,
}: {
  app: AdminAppDetail | null;
  categories: CategoryDto[];
  onSaved: (app: AdminAppDetail, created: boolean) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<AppFormValues>(() => (app ? appToForm(app) : EMPTY_APP_FORM));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<string[]>([]);

  // إعادة تحميل الحقول عند الانتقال إلى تطبيق آخر فقط، لا مع كل تحديث للإصدارات.
  useEffect(() => {
    if (app) setForm(appToForm(app));
    else setForm(EMPTY_APP_FORM);
    setError('');
    setDetails([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app?.id]);

  const set = <K extends keyof AppFormValues>(key: K, value: AppFormValues[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const colorValid = HEX_RE.test(form.tintColor.trim());

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setDetails([]);
    if (!form.name.trim() || !form.slug.trim() || !form.bundleId.trim() || !form.developerName.trim()) {
      setError('Required fields: name, slug, bundle ID, and developer name.');
      return;
    }
    if (!colorValid) {
      setError('App color must be in #RRGGBB format (e.g. #F5B942).');
      return;
    }
    setBusy(true);
    try {
      const payload = formToPayload(form);
      if (app) {
        const response = await api.updateApp(app.id, payload);
        setForm(appToForm(response.app));
        toast.success('App details saved.');
        onSaved(response.app, false);
      } else {
        const response = await api.createApp(payload);
        setForm(appToForm(response.app));
        toast.success('App created as a draft. Upload the icon and IPA file, then publish it.');
        onSaved(response.app, true);
      }
    } catch (err) {
      setError(errorMessage(err));
      setDetails(err instanceof ApiError && err.details ? err.details : []);
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="panel-head">
        <div>
          <h3>
            <Icon name="fileText" size={18} />
            {app ? 'App details' : 'New app details'}
          </h3>
          <p>These details appear on the app page in the store and in installation feeds.</p>
        </div>
      </div>

      <div className="panel-body stack" style={{ gap: 16 }}>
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
            <label className="field-label" htmlFor="app-name">App name (Arabic) *</label>
            <input
              id="app-name"
              className="input"
              value={form.name}
              onChange={(event) => set('name', event.target.value)}
              placeholder="e.g. Loda Notes"
              maxLength={120}
              required
              disabled={busy}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-name-en">
              Name (English) <span className="optional">Optional</span>
            </label>
            <input
              id="app-name-en"
              className="input input-ltr"
              value={form.nameEn}
              onChange={(event) => set('nameEn', event.target.value)}
              placeholder="Loda Notes"
              maxLength={120}
              disabled={busy}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-slug">Slug *</label>
            <input
              id="app-slug"
              className="input input-ltr mono"
              value={form.slug}
              onChange={(event) => set('slug', event.target.value.toLowerCase())}
              placeholder="loda-notes"
              maxLength={60}
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
              required
              disabled={busy}
            />
            <span className="field-hint">Lowercase letters, numbers, and hyphens only. Used in the app URL and download links.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-bundle">Bundle ID *</label>
            <input
              id="app-bundle"
              className="input input-ltr mono"
              value={form.bundleId}
              onChange={(event) => set('bundleId', event.target.value)}
              placeholder="com.example.notes"
              maxLength={160}
              required
              disabled={busy}
            />
            <span className="field-hint">Must match CFBundleIdentifier inside the uploaded IPA.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-developer">Developer or publisher name *</label>
            <input
              id="app-developer"
              className="input"
              value={form.developerName}
              onChange={(event) => set('developerName', event.target.value)}
              placeholder="Loda Team"
              maxLength={120}
              required
              disabled={busy}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-category">Category</label>
            <select
              id="app-category"
              className="select"
              value={form.categoryId}
              onChange={(event) => set('categoryId', event.target.value)}
              disabled={busy}
            >
              <option value="">No category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {categoryLabel(category.nameAr, category.nameEn)}
                </option>
              ))}
            </select>
          </div>
          <div className="field span-2">
            <label className="field-label" htmlFor="app-subtitle">
              Short description <span className="optional">Optional</span>
            </label>
            <input
              id="app-subtitle"
              className="input"
              value={form.subtitle}
              onChange={(event) => set('subtitle', event.target.value)}
              placeholder="A one-line summary of what the app does"
              maxLength={220}
              disabled={busy}
            />
          </div>
          <div className="field span-2">
            <label className="field-label" htmlFor="app-description">
              Full description <span className="optional">Optional</span>
            </label>
            <textarea
              id="app-description"
              className="textarea"
              rows={6}
              value={form.description}
              onChange={(event) => set('description', event.target.value)}
              placeholder="Describe the app's features and what makes it stand out, without exaggeration or false promises."
              maxLength={12000}
              disabled={busy}
            />
            <span className="field-hint">Up to 12,000 characters. Displayed as-is with line breaks preserved.</span>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="app-color">Accent color</label>
            <div className="row" style={{ gap: 8 }}>
              <input
                id="app-color"
                type="color"
                aria-label="Choose accent color"
                value={colorValid ? form.tintColor : '#F5B942'}
                onChange={(event) => set('tintColor', event.target.value.toUpperCase())}
                disabled={busy}
                style={{ width: 52, height: 46, padding: 4, borderRadius: 12, border: '1px solid var(--border-strong)', background: 'var(--input-bg)', cursor: 'pointer' }}
              />
              <input
                className="input input-ltr mono"
                value={form.tintColor}
                onChange={(event) => set('tintColor', event.target.value)}
                placeholder="#F5B942"
                maxLength={7}
                aria-label="Accent color value"
                disabled={busy}
              />
            </div>
            <span className="field-hint">Used for the app card gradient when no icon is uploaded.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-rank">Featured rank</label>
            <input
              id="app-rank"
              className="input input-ltr"
              type="number"
              min={0}
              max={9999}
              step={1}
              value={form.featuredRank}
              onChange={(event) => set('featuredRank', event.target.value)}
              disabled={busy}
            />
            <span className="field-hint">Lower numbers appear first among featured apps.</span>
          </div>

          <div className="field span-2">
            <label className="check">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(event) => set('featured', event.target.checked)}
                disabled={busy}
              />
              <span>
                <strong>Featured app</strong> — appears in the "Featured Apps" section on the home page.
              </span>
            </label>
          </div>

          <div className="field span-2">
            <label className="field-label" htmlFor="app-source">
              Official source URL <span className="optional">Optional</span>
            </label>
            <input
              id="app-source"
              className="input input-ltr"
              type="url"
              value={form.sourceUrl}
              onChange={(event) => set('sourceUrl', event.target.value)}
              placeholder="https://developer.example.com/app"
              maxLength={2048}
              disabled={busy}
            />
            <span className="field-hint">HTTPS link to the developer's site or the official app page (not an IPA download link).</span>
          </div>

          <div className="field span-2">
            <label className="field-label" htmlFor="app-license">
              License & distribution permission <span className="optional">Recommended</span>
            </label>
            <textarea
              id="app-license"
              className="textarea"
              rows={3}
              value={form.licenseNote}
              onChange={(event) => set('licenseNote', event.target.value)}
              placeholder="e.g. Open-source app under the MIT license — published with the developer's permission."
              maxLength={2000}
              disabled={busy}
            />
            <span className="field-hint">
              Shown to visitors on the app page. Do not publish any app without redistribution rights or explicit permission
              from the rights holder.
            </span>
          </div>
        </div>
      </div>

      <div className="panel-foot">
        <span className="field-hint">
          {app ? 'Changes are recorded in the admin audit log.' : 'The app is created as a draft and will not appear in the store until published.'}
        </span>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <Spinner size="sm" /> : <Icon name="check" size={17} />}
          {busy ? 'Saving…' : app ? 'Save changes' : 'Create app'}
        </button>
      </div>
    </form>
  );
}
