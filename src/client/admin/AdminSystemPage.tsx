import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { Icon } from '../components/Icons';
import { CopyButton, ErrorBlock, LoadingBlock, PasswordInput, Spinner } from '../components/ui';
import { errorMessage, useAsync, useTitle, useToast } from '../state';

interface SystemData {
  system: Awaited<ReturnType<typeof api.system>>;
  health: Awaited<ReturnType<typeof api.health>>;
}

function CheckRow({ label, ok, okText, badText, hint }: { label: string; ok: boolean; okText: string; badText: string; hint?: string }) {
  return (
    <div className="kv">
      <span>
        {label}
        {hint ? <span className="field-hint" style={{ display: 'block', marginTop: 2 }}>{hint}</span> : null}
      </span>
      <strong className={ok ? 'ok' : undefined} style={ok ? { color: 'var(--success)' } : { color: 'var(--danger)' }}>
        <Icon name={ok ? 'checkCircle' : 'alertCircle'} size={16} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} />
        {ok ? okText : badText}
      </strong>
    </div>
  );
}

export function AdminSystemPage() {
  useTitle('حالة النظام | لوحة إدارة لودا');
  const toast = useToast();
  const result = useAsync<SystemData>(async () => {
    const [system, health] = await Promise.all([api.system(), api.health()]);
    return { system, health };
  }, []);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwDetails, setPwDetails] = useState<string[]>([]);

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPwError('');
    setPwDetails([]);
    if (newPassword.length < 12) {
      setPwError('كلمة المرور الجديدة يجب أن تتكون من 12 حرفًا على الأقل وتحتوي على حرف ورقم.');
      return;
    }
    if (!/[A-Za-z\u0600-\u06FF]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwError('كلمة المرور الجديدة يجب أن تحتوي على حرف ورقم على الأقل.');
      return;
    }
    if (newPassword !== confirm) {
      setPwError('تأكيد كلمة المرور لا يطابق كلمة المرور الجديدة.');
      return;
    }
    if (newPassword === currentPassword) {
      setPwError('اختر كلمة مرور جديدة مختلفة عن الحالية.');
      return;
    }
    setPwBusy(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
      toast.success('تم تغيير كلمة المرور. استخدم الكلمة الجديدة في تسجيل الدخول القادم.');
    } catch (err) {
      setPwError(errorMessage(err));
      setPwDetails(err instanceof ApiError && err.details ? err.details : []);
      toast.error(err);
    } finally {
      setPwBusy(false);
    }
  };

  if (result.loading && !result.data) return <LoadingBlock label="جارٍ فحص حالة النظام…" />;
  if (result.error && !result.data) return <ErrorBlock message={result.error} onRetry={result.reload} />;
  if (!result.data) return null;

  const { system, health } = result.data;
  const allOk = system.checks.database && system.checks.storage && health.ok;

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h2>حالة النظام</h2>
          <p>معلومات مباشرة عن Worker وقاعدة البيانات D1 وتخزين R2 والمغذيات، مع إمكانية تغيير كلمة مرور المشرف.</p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload}>
            <Icon name="refresh" size={15} />
            إعادة الفحص
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className={`stat-icon ${allOk ? 'success' : ''}`}>
            <Icon name={allOk ? 'shieldCheck' : 'alertTriangle'} size={21} />
          </span>
          <div className="stat-body">
            <span>الحالة العامة</span>
            <strong>{allOk ? 'سليم' : 'يحتاج انتباه'}</strong>
            <small>{allOk ? 'كل الفحوصات ناجحة' : 'راجع الفحوصات أدناه'}</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon mint">
            <Icon name="activity" size={21} />
          </span>
          <div className="stat-body">
            <span>البيئة</span>
            <strong style={{ fontSize: '1.25rem' }}>{system.environment}</strong>
            <small>إصدار Worker: <span className="ltr">v{system.workerVersion}</span></small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="clock" size={21} />
          </span>
          <div className="stat-body">
            <span>جدولة النسخ الاحتياطي</span>
            <strong style={{ fontSize: '1.15rem' }}>{system.backupSchedule}</strong>
            <small>عبر Cron Trigger في Worker</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon">
            <Icon name="key" size={21} />
          </span>
          <div className="stat-body">
            <span>إعداد المشرف</span>
            <strong style={{ fontSize: '1.25rem' }}>{system.setupComplete ? 'مكتمل' : 'غير مكتمل'}</strong>
            <small>{system.setupComplete ? 'رمز الإعداد لم يعد مستخدمًا' : 'أنشئ حساب المشرف الأول'}</small>
          </div>
        </div>
      </div>

      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="shieldCheck" size={18} />
                فحوصات الخدمات
              </h3>
              <p>تُنفَّذ لحظيًا عند فتح الصفحة</p>
            </div>
            <span className={`badge ${allOk ? 'badge-success' : 'badge-danger'}`}>{allOk ? 'جاهز' : 'تحقق'}</span>
          </div>
          <div className="panel-body stack" style={{ gap: 14 }}>
            <CheckRow label="قاعدة بيانات D1" ok={system.checks.database} okText="متصلة وتستجيب" badText="غير متصلة" hint="تُستخدم لتخزين الكتالوج والإعدادات والتحليلات." />
            <CheckRow label="تخزين R2" ok={system.checks.storage} okText="متاح ويستجيب" badText="غير متاح" hint="يُستخدم لتخزين ملفات IPA والأصول والنسخ الاحتياطية." />
            <CheckRow label="نقطة فحص الصحة /api/health" ok={health.ok} okText="تعمل" badText="استجابة غير سليمة" hint="يمكن استخدامها لمراقبة توفر الخدمة." />
            <hr className="divider" />
            <div className="kv">
              <span>نطاق المتجر العام</span>
              <strong className="ltr mono" style={{ fontSize: '0.8rem' }}>{system.publicUrl}</strong>
            </div>
            <div className="kv">
              <span>مزوّد قاعدة البيانات</span>
              <strong>{system.database.provider} · <span className="ltr">{system.database.name}</span></strong>
            </div>
            <div className="kv">
              <span>مزوّد التخزين</span>
              <strong>{system.storage.provider} · <span className="ltr">{system.storage.bucket}</span></strong>
            </div>
            <div className="kv">
              <span>نطاق CDN المخصّص</span>
              <strong className="ltr mono" style={{ fontSize: '0.8rem' }}>{system.storage.cdnDomain || 'غير مفعّل — الروابط تخدم مباشرة من Worker'}</strong>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="rss" size={18} />
                روابط المغذيات الديناميكية
              </h3>
              <p>تُولَّد من قاعدة البيانات مباشرة وتتحدّث مع كل تغيير في الكتالوج</p>
            </div>
          </div>
          <div className="panel-body stack" style={{ gap: 12 }}>
            {[
              { label: 'AltStore / SideStore', url: `${system.publicUrl}/feeds/altstore.json` },
              { label: 'Feather / ESign', url: `${system.publicUrl}/feeds/feather-esign.json` },
              { label: 'Master JSON الموحّد', url: `${system.publicUrl}/feeds/master.json` },
              { label: 'فحص الصحة', url: `${system.publicUrl}/api/health` },
            ].map((item) => (
              <div key={item.url} className="stack" style={{ gap: 6 }}>
                <strong style={{ fontSize: '0.85rem' }}>{item.label}</strong>
                <div className="url-box" style={{ margin: 0 }}>
                  <code title={item.url}>{item.url}</code>
                  <CopyButton value={item.url} className="btn btn-soft btn-sm" label="نسخ" />
                </div>
              </div>
            ))}
            <p className="field-hint">
              لاختبار سريع: افتح رابط AltStore في متصفح سطح المكتب وتأكد من ظهور <span className="mono ltr">"identifier"</span>{' '}
              و<span className="mono ltr">"apps"</span>. الغلاف الفارغ يعني أن الكتالوج العام لا يحتوي تطبيقات منشورة بعد.
            </p>
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="lock" size={18} />
              تغيير كلمة مرور المشرف
            </h3>
            <p>يُفضّل تغيير كلمة المرور الأولية بعد أول تسجيل دخول واستخدام عبارة مرور طويلة وفريدة.</p>
          </div>
        </div>
        <form onSubmit={changePassword} noValidate>
          <div className="panel-body stack" style={{ gap: 14 }}>
            {pwError ? (
              <div className="alert alert-error" role="alert">
                <Icon name="alertCircle" size={18} />
                <div>
                  {pwError}
                  {pwDetails.length ? (
                    <ul>
                      {pwDetails.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div className="form-grid">
              <div className="field span-2" style={{ maxWidth: 460 }}>
                <label className="field-label" htmlFor="pw-current">كلمة المرور الحالية *</label>
                <PasswordInput
                  id="pw-current"
                  value={currentPassword}
                  onChange={setCurrentPassword}
                  placeholder="أدخل كلمة المرور الحالية"
                  autoComplete="current-password"
                  disabled={pwBusy}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="pw-new">كلمة المرور الجديدة *</label>
                <PasswordInput
                  id="pw-new"
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder="12 حرفًا على الأقل مع حرف ورقم"
                  autoComplete="new-password"
                  disabled={pwBusy}
                />
                <span className="field-hint">تُخزَّن مُجزَّأة بـ PBKDF2 مع ملح فريد لكل حساب.</span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="pw-confirm">تأكيد كلمة المرور الجديدة *</label>
                <PasswordInput
                  id="pw-confirm"
                  value={confirm}
                  onChange={setConfirm}
                  placeholder="أعد كتابة كلمة المرور الجديدة"
                  autoComplete="new-password"
                  disabled={pwBusy}
                />
              </div>
            </div>
          </div>
          <div className="panel-foot">
            <span className="field-hint">تغيير كلمة المرور لا ينهي جلستك الحالية، ويُسجَّل الإجراء في سجل التدقيق.</span>
            <button type="submit" className="btn btn-primary" disabled={pwBusy || !currentPassword || !newPassword || !confirm}>
              {pwBusy ? <Spinner size="sm" /> : <Icon name="key" size={17} />}
              {pwBusy ? 'جارٍ التغيير…' : 'تغيير كلمة المرور'}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
