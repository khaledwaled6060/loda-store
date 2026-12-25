import { useEffect, useState, type FormEvent } from 'react';
import type { AdminAppDetail, CategoryDto } from '../../shared/types';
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
      setError('الحقول المطلوبة: الاسم، المعرّف القصير، معرّف الحزمة، واسم المطوّر.');
      return;
    }
    if (!colorValid) {
      setError('لون التطبيق يجب أن يكون بصيغة #RRGGBB (مثال: #F5B942).');
      return;
    }
    setBusy(true);
    try {
      const payload = formToPayload(form);
      if (app) {
        const response = await api.updateApp(app.id, payload);
        setForm(appToForm(response.app));
        toast.success('تم حفظ بيانات التطبيق.');
        onSaved(response.app, false);
      } else {
        const response = await api.createApp(payload);
        setForm(appToForm(response.app));
        toast.success('أُنشئ التطبيق كمسودة. ارفع الأيقونة وملف IPA ثم انشره.');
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
            {app ? 'بيانات التطبيق' : 'بيانات التطبيق الجديد'}
          </h3>
          <p>تظهر هذه البيانات في صفحة التطبيق داخل المتجر ومغذيات التثبيت.</p>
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
            <label className="field-label" htmlFor="app-name">اسم التطبيق (بالعربية) *</label>
            <input
              id="app-name"
              className="input"
              value={form.name}
              onChange={(event) => set('name', event.target.value)}
              placeholder="مثال: مفكّرة لودا"
              maxLength={120}
              required
              disabled={busy}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-name-en">
              الاسم بالإنجليزية <span className="optional">اختياري</span>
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
            <label className="field-label" htmlFor="app-slug">المعرّف القصير (Slug) *</label>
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
            <span className="field-hint">أحرف لاتينية صغيرة وأرقام وشرطات فقط. يُستخدم في رابط الصفحة وروابط التنزيل.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-bundle">معرّف الحزمة (Bundle ID) *</label>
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
            <span className="field-hint">يجب أن يطابق CFBundleIdentifier داخل ملف IPA المرفوع.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-developer">اسم المطوّر أو الجهة الناشرة *</label>
            <input
              id="app-developer"
              className="input"
              value={form.developerName}
              onChange={(event) => set('developerName', event.target.value)}
              placeholder="فريق لودا"
              maxLength={120}
              required
              disabled={busy}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-category">التصنيف</label>
            <select
              id="app-category"
              className="select"
              value={form.categoryId}
              onChange={(event) => set('categoryId', event.target.value)}
              disabled={busy}
            >
              <option value="">بدون تصنيف</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nameAr}
                </option>
              ))}
            </select>
          </div>
          <div className="field span-2">
            <label className="field-label" htmlFor="app-subtitle">
              الوصف المختصر <span className="optional">اختياري</span>
            </label>
            <input
              id="app-subtitle"
              className="input"
              value={form.subtitle}
              onChange={(event) => set('subtitle', event.target.value)}
              placeholder="سطر واحد يوضّح فائدة التطبيق"
              maxLength={220}
              disabled={busy}
            />
          </div>
          <div className="field span-2">
            <label className="field-label" htmlFor="app-description">
              الوصف الكامل <span className="optional">اختياري</span>
            </label>
            <textarea
              id="app-description"
              className="textarea"
              rows={6}
              value={form.description}
              onChange={(event) => set('description', event.target.value)}
              placeholder="اشرح مزايا التطبيق وما يميّزه، دون مبالغات أو وعود غير حقيقية."
              maxLength={12000}
              disabled={busy}
            />
            <span className="field-hint">حتى 12000 حرف. يُعرض كما هو مع الحفاظ على فواصل الأسطر.</span>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="app-color">لون الهوية</label>
            <div className="row" style={{ gap: 8 }}>
              <input
                id="app-color"
                type="color"
                aria-label="اختيار لون الهوية"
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
                aria-label="قيمة لون الهوية"
                disabled={busy}
              />
            </div>
            <span className="field-hint">يُستخدم في تدرّج بطاقة التطبيق عند غياب الأيقونة.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="app-rank">ترتيب التمييز</label>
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
            <span className="field-hint">أصغر رقم يظهر أولًا بين التطبيقات المميّزة.</span>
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
                <strong>تطبيق مميّز</strong> — يظهر في قسم «تطبيقات مميّزة» بالصفحة الرئيسية.
              </span>
            </label>
          </div>

          <div className="field span-2">
            <label className="field-label" htmlFor="app-source">
              رابط المصدر الرسمي <span className="optional">اختياري</span>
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
            <span className="field-hint">رابط HTTPS لموقع المطوّر أو صفحة التطبيق الرسمية (ليس رابط ملف IPA).</span>
          </div>

          <div className="field span-2">
            <label className="field-label" htmlFor="app-license">
              الترخيص وإذن التوزيع <span className="optional">موصى به</span>
            </label>
            <textarea
              id="app-license"
              className="textarea"
              rows={3}
              value={form.licenseNote}
              onChange={(event) => set('licenseNote', event.target.value)}
              placeholder="مثال: تطبيق مفتوح المصدر برخصة MIT — النشر بإذن المطوّر."
              maxLength={2000}
              disabled={busy}
            />
            <span className="field-hint">
              يظهر للزوّار في صفحة التطبيق. لا تنشر أي تطبيق لا تملك ترخيص إعادة توزيعه أو إذنًا صريحًا من صاحب الحقوق.
            </span>
          </div>
        </div>
      </div>

      <div className="panel-foot">
        <span className="field-hint">
          {app ? 'تُسجَّل التعديلات في سجل التدقيق الإداري.' : 'يُنشأ التطبيق كمسودة ولا يظهر في المتجر حتى النشر.'}
        </span>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <Spinner size="sm" /> : <Icon name="check" size={17} />}
          {busy ? 'جارٍ الحفظ…' : app ? 'حفظ التعديلات' : 'إنشاء التطبيق'}
        </button>
      </div>
    </form>
  );
}
