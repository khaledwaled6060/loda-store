import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { SiteSettings } from '../../shared/types';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { ErrorBlock, LoadingBlock, Spinner } from '../components/ui';
import { formatDateTime } from '../../shared/format';
import { errorMessage, useAsync, useMeta, useTitle, useToast } from '../state';

interface FieldDef {
  key: keyof SiteSettings;
  label: string;
  hint: string;
  max: number;
  multiline?: boolean;
  rows?: number;
  ltr?: boolean;
  dir?: 'rtl' | 'ltr';
}

const HERO_FIELDS: FieldDef[] = [
  { key: 'siteName', label: 'Store name (Arabic) *', hint: 'Shown in the header, page title, and feed metadata.', max: 120 },
  { key: 'siteNameEn', label: 'Store name (English)', hint: 'Optional — used in feed metadata and Master JSON.', max: 120, ltr: true },
  { key: 'tagline', label: 'Tagline', hint: 'Keep it short and catchy. Split on the Arabic comma to highlight the second part in an accent color.', max: 240 },
  { key: 'heroEyebrow', label: 'Eyebrow text', hint: 'A short line shown above the main headline on the home page.', max: 160 },
];

const TEXT_FIELDS: FieldDef[] = [
  {
    key: 'description',
    label: 'Store description',
    hint: 'Shown on the home page, in feed descriptions, and in SEO metadata.',
    max: 4000,
    multiline: true,
    rows: 3,
  },
  {
    key: 'legalNotice',
    label: 'Short legal notice',
    hint: 'Shown on the home page and page footer. State clearly that only authorized content is hosted.',
    max: 6000,
    multiline: true,
    rows: 3,
  },
  {
    key: 'sourcePolicy',
    label: 'Source & content policy',
    hint: 'Shown on the policy page and app pages. State clearly that the store does not host pirated or modified apps without permission.',
    max: 4000,
    multiline: true,
    rows: 4,
  },
  {
    key: 'compatibilityNotice',
    label: 'Compatibility & installation notice',
    hint: 'Shown on app pages and feeds to explain that compatibility depends on the device OS, installation tool, and signing certificate.',
    max: 4000,
    multiline: true,
    rows: 4,
  },
];

function toDraft(settings: SiteSettings): SiteSettings {
  return { ...settings };
}

export function AdminSettingsPage() {
  useTitle('Settings | Loda Store Admin');
  const toast = useToast();
  const { refresh: refreshMeta } = useMeta();
  const result = useAsync(() => api.getSettings(), []);

  const [form, setForm] = useState<SiteSettings | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<string[]>([]);

  useEffect(() => {
    if (result.data) {
      setForm(toDraft(result.data.settings));
      setUpdatedAt(result.data.updatedAt);
    }
  }, [result.data]);

  const set = (key: keyof SiteSettings, value: string) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setError('');
    setDetails([]);
    if (!form.siteName.trim()) {
      setError('Store name is required.');
      return;
    }
    if (form.contactUrl.trim()) {
      try {
        const url = new URL(form.contactUrl.trim());
        if (url.protocol !== 'https:') throw new Error('protocol');
      } catch {
        setError('Contact link must be a valid HTTPS URL (or leave it blank).');
        return;
      }
    }
    setBusy(true);
    try {
      const payload: SiteSettings = {
        siteName: form.siteName.trim(),
        siteNameEn: form.siteNameEn.trim(),
        tagline: form.tagline.trim(),
        description: form.description.trim(),
        heroEyebrow: form.heroEyebrow.trim(),
        legalNotice: form.legalNotice.trim(),
        compatibilityNotice: form.compatibilityNotice.trim(),
        sourcePolicy: form.sourcePolicy.trim(),
        contactUrl: form.contactUrl.trim(),
      };
      const response = await api.updateSettings(payload);
      setForm(toDraft(response.settings));
      setUpdatedAt(response.updatedAt);
      refreshMeta();
      toast.success('Site settings saved. Changes are live in the store and feeds.');
    } catch (err) {
      setError(errorMessage(err));
      setDetails(err instanceof ApiError && err.details ? err.details : []);
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    if (!result.data) return;
    setForm(toDraft(result.data.settings));
    setError('');
    setDetails([]);
  };

  if (result.loading && !result.data) return <LoadingBlock label="Loading site settings…" />;
  if (result.error && !result.data) return <ErrorBlock message={result.error} onRetry={result.reload} />;
  if (!form) return null;

  const dirty = result.data ? JSON.stringify(form) !== JSON.stringify(result.data.settings) : false;

  const renderField = (field: FieldDef, span2 = true) => {
    const value = form[field.key];
    const id = `setting-${field.key}`;
    return (
      <div key={field.key} className={`field${span2 && field.multiline ? ' span-2' : ''}`}>
        <label className="field-label" htmlFor={id}>
          {field.label}
        </label>
        {field.multiline ? (
          <textarea
            id={id}
            className="textarea"
            rows={field.rows ?? 3}
            value={value}
            onChange={(event) => set(field.key, event.target.value)}
            maxLength={field.max}
            disabled={busy}
          />
        ) : (
          <input
            id={id}
            className={`input${field.ltr ? ' input-ltr' : ''}`}
            value={value}
            onChange={(event) => set(field.key, event.target.value)}
            maxLength={field.max}
            disabled={busy}
            {...(field.ltr ? { dir: 'ltr' as const } : {})}
          />
        )}
        <span className="field-hint">
          {field.hint} — {value.length} / {field.max} characters
        </span>
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="admin-page-head">
        <div>
          <h2>Settings</h2>
          <p>
            Control public-facing text and legal notices. Changes apply immediately to the store and feeds without redeploying.
          </p>
        </div>
        <div className="row">
          <Link to="/" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            <Icon name="eye" size={15} />
            Preview Store
          </Link>
        </div>
      </div>

      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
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

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="home" size={18} />
              Identity & headline
            </h3>
            <p>Text shown at the top of the home page and in feeds.</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="form-grid">{HERO_FIELDS.map((field) => renderField(field))}</div>
        </div>
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="fileText" size={18} />
              Descriptions & policies
            </h3>
            <p>Shown on the home page, app pages, policy page, and feeds.</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="form-grid">{TEXT_FIELDS.map((field) => renderField(field))}</div>
        </div>
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="mail" size={18} />
              Contact
            </h3>
            <p>Official contact channel for publishing requests and content reports.</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="field">
            <label className="field-label" htmlFor="setting-contactUrl">
              Contact link <span className="optional">Optional</span>
            </label>
            <input
              id="setting-contactUrl"
              className="input input-ltr"
              dir="ltr"
              type="url"
              value={form.contactUrl}
              onChange={(event) => set('contactUrl', event.target.value)}
              placeholder="https://t.me/your_channel"
              maxLength={2048}
              disabled={busy}
            />
            <span className="field-hint">
              Must start with https://. Can be a Telegram channel, contact form, or "Contact us" page. Leave blank to hide the
              contact button from the UI.
            </span>
          </div>
        </div>
        <div className="panel-foot">
          <span className="field-hint">
            {updatedAt ? `Last updated: ${formatDateTime(updatedAt)}` : 'Settings have not been updated yet — current values are the defaults.'}
          </span>
          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={busy || !dirty}>
              <Icon name="refresh" size={16} />
              Reset to saved values
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
              {busy ? <Spinner size="sm" /> : <Icon name="check" size={17} />}
              {busy ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </div>
      </section>

      <div className="notice-box" style={{ marginTop: 20 }}>
        <Icon name="info" size={18} />
        <div>
          <strong>Notes:</strong> Settings are stored in the <span className="mono ltr">settings</span> table in D1 and recorded
          in the audit log. Feed URLs are built automatically from the store domain and need no manual setup. To set a different
          public domain or a custom CDN domain, use the <span className="mono ltr">LODA_PUBLIC_URL</span> and{' '}
          <span className="mono ltr">LODA_CDN_DOMAIN</span> environment variables in your Worker settings.
        </div>
      </div>
    </form>
  );
}
