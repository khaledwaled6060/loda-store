import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icons';
import { QrSvg } from '../lib/qr';
import { CopyButton, LoadingBlock } from '../components/ui';
import { useMeta, useTitle } from '../state';

interface ToolFeed {
  id: string;
  name: string;
  nameEn: string;
  icon: IconName;
  feedKind: 'altstore' | 'feather' | 'master';
  description: string;
  scheme?: (url: string) => string;
  schemeLabel?: string;
  note: string;
}

const TOOLS: ToolFeed[] = [
  {
    id: 'altstore',
    name: 'AltStore',
    nameEn: 'AltStore Classic',
    icon: 'shieldCheck',
    feedKind: 'altstore',
    description: 'أضف مصدر لودا إلى AltStore لتصفح التطبيقات المنشورة وتثبيتها على جهازك.',
    scheme: (url) => `altstore://source?url=${encodeURIComponent(url)}`,
    schemeLabel: 'إضافة إلى AltStore',
    note: 'افتح الرابط على جهاز iPhone أو iPad مثبّت عليه AltStore. تأكد من إعداد AltServer على الكمبيوتر.',
  },
  {
    id: 'sidestore',
    name: 'SideStore',
    nameEn: 'SideStore',
    icon: 'smartphone',
    feedKind: 'altstore',
    description: 'SideStore متوافق مع مغذى AltStore نفسه؛ استخدم الرابط ذاته لإضافة المصدر.',
    scheme: (url) => `sidestore://source?url=${encodeURIComponent(url)}`,
    schemeLabel: 'إضافة إلى SideStore',
    note: 'يفضّل فتح الرابط من داخل Safari على الجهاز المثبّت عليه SideStore.',
  },
  {
    id: 'feather',
    name: 'Feather',
    nameEn: 'Feather',
    icon: 'sparkles',
    feedKind: 'feather',
    description: 'مغذى Feather المتوافق مع ESign يعرض تطبيقات لودا وإصداراتها داخل Feather.',
    scheme: (url) => `feather://source/${url}`,
    schemeLabel: 'إضافة إلى Feather',
    note: 'يمكنك أيضًا نسخ الرابط وإضافته من تبويب المصادر داخل التطبيق، أو مسح رمز QR.',
  },
  {
    id: 'esign',
    name: 'ESign',
    nameEn: 'ESign',
    icon: 'package',
    feedKind: 'feather',
    description: 'استخدم مغذى Feather/ESign نفسه داخل ESign لإضافة متجر لودا.',
    note: 'لا يوجد مخطط روابط موثّق لـ ESign، لذا انسخ الرابط أو امسح رمز QR وأضفه من قائمة المصادر في التطبيق يدويًا.',
  },
];

const STEPS = [
  {
    title: 'اختر أداتك',
    text: 'AltStore وSideStore وFeather وESign كلها تدعم المصادر بصيغة JSON القياسية.',
  },
  {
    title: 'أضف رابط المصدر',
    text: 'اضغط زر الإضافة السريعة، أو انسخ الرابط، أو امسح رمز QR من داخل الأداة.',
  },
  {
    title: 'استعرض تطبيقات لودا',
    text: 'ستظهر التطبيقات المنشورة فقط، مع أحدث إصدار ومعلومات التوافق والحجم.',
  },
  {
    title: 'ثبّت التطبيق',
    text: 'اختر التطبيق من داخل الأداة ثم ابدأ التثبيت. تتم عملية التوقيع محليًا وفق إعدادات أداتك.',
  },
];

export function FeedsPage() {
  const { meta, loading, error, refresh } = useMeta();
  useTitle(`المغذيات | ${meta?.siteName ?? 'متجر لودا'}`);

  const feeds = meta?.feeds;
  const feedUrl = (kind: ToolFeed['feedKind']) => (feeds ? feeds[kind] : '');
  const rawJson = (kind: ToolFeed['feedKind']) =>
    kind === 'master' ? feeds?.master ?? '' : kind === 'feather' ? feeds?.feather ?? '' : feeds?.altstore ?? '';

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">مصادر جاهزة للتثبيت الجانبي</span>
        <h1>مغذيات متجر لودا</h1>
        <p>
          تُولَّد مغذيات AltStore وSideStore وFeather وESign مباشرةً من كتالوج لودا المنشور، وتتحدّث تلقائيًا مع كل إصدار
          جديد تضيفه الإدارة. اختر أداتك وأضف المصدر بضغطة واحدة.
        </p>
      </div>

      {loading && !meta ? (
        <LoadingBlock label="جارٍ تحميل المغذيات…" />
      ) : error && !meta ? (
        <div className="empty" role="alert">
          <span className="empty-icon">
            <Icon name="alertTriangle" size={28} />
          </span>
          <h3>تعذّر تحميل المغذيات</h3>
          <p>{error}</p>
          <button type="button" className="btn btn-ghost" onClick={refresh}>
            <Icon name="refresh" size={16} />
            إعادة المحاولة
          </button>
        </div>
      ) : (
        <>
          <div className="notice-box" style={{ marginTop: 20 }}>
            <Icon name="shieldCheck" size={18} />
            <div>
              <strong>مصادر موثوقة ومتجددة:</strong> كل الروابط أدناه HTTPS وتُبنى من نطاق المتجر الحالي
              {meta?.publicUrl ? <span className="mono"> ({meta.publicUrl})</span> : null}. لا تحتاج إلى أي مفاتيح API
              أو إعدادات إضافية على جهازك.
            </div>
          </div>

          <div className="feed-grid" style={{ marginTop: 20 }}>
            {TOOLS.map((tool) => {
              const url = feedUrl(tool.feedKind);
              const scheme = tool.scheme && url ? tool.scheme(url) : '';
              return (
                <article key={tool.id} id={tool.id} className="card card-pad feed-card">
                  <div className="feed-card-head">
                    <span className="feed-pill-icon">
                      <Icon name={tool.icon} size={22} />
                    </span>
                    <div>
                      <h2>{tool.name}</h2>
                      <p className="ltr" style={{ textAlign: 'right' }}>{tool.nameEn}</p>
                    </div>
                  </div>
                  <p className="feed-desc">{tool.description}</p>

                  <div className="feed-layout">
                    <div className="feed-main">
                      <div className="url-box">
                        <code title={url}>{url || '—'}</code>
                        {url ? <CopyButton value={url} className="btn btn-soft btn-sm" label="نسخ الرابط" /> : null}
                      </div>
                      <div className="feed-actions">
                        {scheme ? (
                          <a href={scheme} className="btn btn-primary btn-sm">
                            <Icon name="plus" size={16} />
                            {tool.schemeLabel}
                          </a>
                        ) : null}
                        {url ? (
                          <a
                            href={rawJson(tool.feedKind)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-ghost btn-sm"
                          >
                            <Icon name="external" size={15} />
                            عرض JSON
                          </a>
                        ) : null}
                      </div>
                    </div>
                    {url ? (
                      <figure className="qr-box" style={{ margin: 0 }}>
                        <QrSvg value={url} label={`رمز QR لرابط ${tool.name}`} />
                        <figcaption>امسح الرمز لإضافة المصدر</figcaption>
                      </figure>
                    ) : null}
                  </div>
                  <p className="field-hint">{tool.note}</p>
                </article>
              );
            })}
          </div>

          <section className="card card-pad" style={{ marginTop: 20 }}>
            <div className="row-between" style={{ marginBottom: 8 }}>
              <div>
                <span className="eyebrow">للمطوّرين والأدوات</span>
                <h2 style={{ fontSize: '1.2rem', marginTop: 2 }}>الكتالوج الموحّد (Master JSON)</h2>
              </div>
              <div className="row">
                {feeds?.master ? (
                  <>
                    <CopyButton value={feeds.master} className="btn btn-soft btn-sm" label="نسخ رابط الكتالوج" />
                    <a href={feeds.master} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                      <Icon name="external" size={15} />
                      فتح الملف
                    </a>
                  </>
                ) : null}
              </div>
            </div>
            <p className="feed-desc" style={{ marginTop: 4 }}>
              ملف JSON واحد يجمع بيانات المتجر والتطبيقات والإصدارات وروابط التنزيل ومعلومات التراخيص، لاستخدامه في
              التكاملات المخصّصة أو التدقيق. الروابط المباشرة لملفات IPA تعمل عبر مسارات تنزيل المتجر وتُحتسب ضمن
              إحصاءات التنزيل.
            </p>
            {feeds?.master ? (
              <div className="url-box" style={{ marginTop: 12 }}>
                <code title={feeds.master}>{feeds.master}</code>
                <CopyButton value={feeds.master} className="btn btn-soft btn-sm" label="نسخ" />
              </div>
            ) : null}
          </section>

          <section className="card card-pad" style={{ marginTop: 20 }}>
            <div className="editor-section-title">
              <Icon name="list" size={18} />
              كيف تضيف المتجر إلى أداتك؟
            </div>
            <div className="steps">
              {STEPS.map((step) => (
                <div key={step.title} className="step">
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="notice-box" style={{ marginTop: 20, marginBottom: 12 }}>
            <Icon name="info" size={18} />
            <div>
              <strong>ملاحظة مهمة:</strong> متجر لودا يوزّع فقط التطبيقات المصرّح بها، ولا يوفّر شهادات توقيع ولا يتجاوز
              قيود Apple. عملية التثبيت الجانبي مسؤوليتك وعلى جهازك، وقد تتطلب إعادة التوقيع كل 7 أيام حسب أداتك.
              {meta?.compatibilityNotice ? ` ${meta.compatibilityNotice}` : ''}{' '}
              <Link to="/legal" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
                اطّلع على السياسة الكاملة
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
