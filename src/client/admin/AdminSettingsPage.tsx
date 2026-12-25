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
  { key: 'siteName', label: 'اسم المتجر (بالعربية) *', hint: 'يظهر في الترويسة والعنوان وبيانات المغذيات.', max: 120 },
  { key: 'siteNameEn', label: 'اسم المتجر (بالإنجليزية)', hint: 'اختياري — يُستخدم في بيانات المغذيات والـ Master JSON.', max: 120, ltr: true },
  { key: 'tagline', label: 'الشعار الرئيسي', hint: 'يبقى قصيرًا وجذّابًا. يُقسَّم عند الفاصلة العربية «،» ليُبرز الجزء الثاني بلون مميّز.', max: 240 },
  { key: 'heroEyebrow', label: 'نص تمهيدي فوق العنوان', hint: 'سطر صغير يظهر فوق العنوان الرئيسي في الصفحة الرئيسية.', max: 160 },
];

const TEXT_FIELDS: FieldDef[] = [
  {
    key: 'description',
    label: 'وصف المتجر',
    hint: 'يظهر في الصفحة الرئيسية وفي وصف المغذيات وبيانات SEO.',
    max: 4000,
    multiline: true,
    rows: 3,
  },
  {
    key: 'legalNotice',
    label: 'الإشعار القانوني المختصر',
    hint: 'يظهر في الصفحة الرئيسية وتذييل الصفحات. وضّح سياسة المحتوى المصرّح به فقط.',
    max: 6000,
    multiline: true,
    rows: 3,
  },
  {
    key: 'sourcePolicy',
    label: 'سياسة المصادر والمحتوى',
    hint: 'تظهر في صفحة السياسة وصفحة التطبيق. اذكر بوضوح أن المتجر لا يستضيف نسخًا مقرصنة أو معدّلة دون تصريح.',
    max: 4000,
    multiline: true,
    rows: 4,
  },
  {
    key: 'compatibilityNotice',
    label: 'ملاحظة التوافق والتثبيت',
    hint: 'تظهر في صفحة التطبيق والمغذيات لشرح اعتماد التوافق على نظام الجهاز وأداة التثبيت وشهادة التوقيع.',
    max: 4000,
    multiline: true,
    rows: 4,
  },
];

function toDraft(settings: SiteSettings): SiteSettings {
  return { ...settings };
}

export function AdminSettingsPage() {
  useTitle('إعدادات الموقع | لوحة إدارة لودا');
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
      setError('اسم المتجر مطلوب.');
      return;
    }
    if (form.contactUrl.trim()) {
      try {
        const url = new URL(form.contactUrl.trim());
        if (url.protocol !== 'https:') throw new Error('protocol');
      } catch {
        setError('رابط التواصل يجب أن يكون عنوان HTTPS صالحًا (أو اتركه فارغًا).');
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
      toast.success('حُفظت إعدادات الموقع وظهرت التغييرات في الواجهة والمغذيات.');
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

  if (result.loading && !result.data) return <LoadingBlock label="جارٍ تحميل إعدادات الموقع…" />;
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
          {field.hint} — {value.length} / {field.max} حرف
        </span>
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="admin-page-head">
        <div>
          <h2>إعدادات الموقع</h2>
          <p>
            تحكّم في نصوص الواجهة العامة والإشعارات القانونية. تُطبَّق التغييرات فورًا على المتجر والمغذيات دون إعادة نشر.
          </p>
        </div>
        <div className="row">
          <Link to="/" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            <Icon name="eye" size={15} />
            معاينة المتجر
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
              الهوية والعنوان الرئيسي
            </h3>
            <p>النصوص التي تظهر في أعلى الصفحة الرئيسية والمغذيات.</p>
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
              النصوص التعريفية والسياسات
            </h3>
            <p>تظهر في الصفحة الرئيسية وصفحات التطبيقات وصفحة السياسة والمغذيات.</p>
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
              التواصل
            </h3>
            <p>قناة التواصل المعتمدة لطلبات النشر والإبلاغ عن المحتوى.</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="field">
            <label className="field-label" htmlFor="setting-contactUrl">
              رابط التواصل <span className="optional">اختياري</span>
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
              يجب أن يبدأ بـ https://. يمكن أن يكون قناة تيليجرام أو نموذج تواصل أو صفحة «اتصل بنا». اتركه فارغًا لإخفاء زر
              التواصل من الواجهة.
            </span>
          </div>
        </div>
        <div className="panel-foot">
          <span className="field-hint">
            {updatedAt ? `آخر تحديث للإعدادات: ${formatDateTime(updatedAt)}` : 'لم تُحدَّث الإعدادات بعد — القيم الحالية هي الافتراضية.'}
          </span>
          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={busy || !dirty}>
              <Icon name="refresh" size={16} />
              استعادة القيم المحفوظة
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
              {busy ? <Spinner size="sm" /> : <Icon name="check" size={17} />}
              {busy ? 'جارٍ الحفظ…' : 'حفظ الإعدادات'}
            </button>
          </div>
        </div>
      </section>

      <div className="notice-box" style={{ marginTop: 20 }}>
        <Icon name="info" size={18} />
        <div>
          <strong>ملاحظات:</strong> الإعدادات تُخزَّن في جدول <span className="mono ltr">settings</span> داخل D1 وتُسجَّل في
          سجل التدقيق. روابط المغذيات تُبنى تلقائيًا من نطاق المتجر ولا تحتاج إلى إعداد يدوي. لتحديد نطاق عام مختلف أو نطاق
          CDN مخصّص، استخدم متغيّرات البيئة <span className="mono ltr">LODA_PUBLIC_URL</span> و{' '}
          <span className="mono ltr">LODA_CDN_DOMAIN</span> في إعدادات Worker.
        </div>
      </div>
    </form>
  );
}
