import { useState } from 'react';
import type { BackupEntry } from '../../shared/types';
import { api } from '../api';
import { Icon } from '../components/Icons';
import { ConfirmModal, EmptyState, ErrorBlock, LoadingBlock, Spinner } from '../components/ui';
import { formatBytes, formatDateTime, formatNumber } from '../../shared/format';
import { useAsync, useTitle, useToast } from '../state';

export function AdminBackupsPage() {
  useTitle('النسخ الاحتياطي | لوحة إدارة لودا');
  const toast = useToast();
  const result = useAsync(() => api.backups(), []);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<BackupEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const backups = result.data?.items ?? [];

  const createBackup = async () => {
    setCreating(true);
    try {
      const response = await api.createBackup();
      result.setData((current) => ({ items: [response.backup, ...(current?.items ?? [])] }));
      toast.success(`أُنشئت نسخة احتياطية (${formatBytes(response.backup.size)}).`);
    } catch (err) {
      toast.error(err);
    } finally {
      setCreating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteBackup(deleting.filename);
      result.setData((current) =>
        current ? { items: current.items.filter((item) => item.filename !== deleting.filename) } : current,
      );
      toast.success('حُذفت النسخة الاحتياطية من التخزين.');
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
          <h2>النسخ الاحتياطي</h2>
          <p>
            لقطات JSON كاملة من قاعدة بيانات D1 (التطبيقات، الإصدارات، الإعدادات، التصنيفات، السجل) تُخزَّن في حاوية R2
            تحت المسار <span className="mono ltr">backups/</span>. تُحفظ آخر 30 نسخة كحد أقصى.
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={result.reload} disabled={creating}>
            <Icon name="refresh" size={15} />
            تحديث
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void createBackup()} disabled={creating}>
            {creating ? <Spinner size="sm" /> : <Icon name="archive" size={16} />}
            {creating ? 'جارٍ إنشاء النسخة…' : 'إنشاء نسخة احتياطية الآن'}
          </button>
        </div>
      </div>

      <div className="notice-box" style={{ marginBottom: 20 }}>
        <Icon name="info" size={18} />
        <div>
          <strong>تنبيه:</strong> النسخة الاحتياطية تحتوي بيانات الإدارة والإعدادات وسجل التدقيق بصيغة JSON غير مشفّرة داخل
          تخزين R2 الخاص. نزّلها فقط إلى جهاز موثوق واحفظها في مكان آمن، ولا تشاركها علنًا. استعادة النسخة تتم عبر D1 أو
          أدوات Cloudflare يدويًا.
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Icon name="archive" size={18} />
              النسخ المحفوظة
            </h3>
            <p>مرتبة من الأحدث إلى الأقدم</p>
          </div>
          <span className="badge badge-muted">{formatNumber(backups.length)} / 30 نسخة</span>
        </div>
        <div className="panel-body flush">
          {result.loading && !result.data ? (
            <LoadingBlock label="جارٍ تحميل النسخ الاحتياطية…" />
          ) : result.error && !result.data ? (
            <div style={{ padding: 20 }}>
              <ErrorBlock message={result.error} onRetry={result.reload} />
            </div>
          ) : backups.length === 0 ? (
            <div style={{ padding: 20 }}>
              <EmptyState
                icon="archive"
                title="لا توجد نسخ احتياطية بعد"
                description="أنشئ أول نسخة احتياطية الآن لتوثيق حالة الكتالوج والإعدادات. يُنصح بإنشاء نسخة قبل أي تغيير كبير وبعد نشر تطبيق جديد."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => void createBackup()} disabled={creating}>
                    {creating ? <Spinner size="sm" /> : <Icon name="archive" size={17} />}
                    إنشاء نسخة احتياطية
                  </button>
                }
              />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>الملف</th>
                    <th>الحجم</th>
                    <th>تاريخ الإنشاء (UTC)</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {backups.map((backup) => (
                    <tr key={backup.key}>
                      <td>
                        <div className="cell-main">
                          <strong className="mono ltr break">{backup.filename}</strong>
                          <span className="mono ltr" style={{ fontSize: '0.72rem' }}>
                            {backup.key}
                          </span>
                        </div>
                      </td>
                      <td className="nowrap">{formatBytes(backup.size)}</td>
                      <td className="nowrap">{formatDateTime(backup.uploadedAt)}</td>
                      <td>
                        <div className="actions">
                          <a
                            href={api.backupDownloadUrl(backup.filename)}
                            className="btn btn-soft btn-sm"
                            download={backup.filename}
                          >
                            <Icon name="download" size={15} />
                            تنزيل
                          </a>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => setDeleting(backup)}
                          >
                            <Icon name="trash" size={15} />
                            حذف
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

      <div className="two-col" style={{ marginTop: 20 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="shieldCheck" size={18} />
                ما تحتويه النسخة؟
              </h3>
            </div>
          </div>
          <div className="panel-body">
            <ul className="prose" style={{ paddingInlineStart: 18, margin: 0 }}>
              <li>التصنيفات وإعدادات الموقع النصية.</li>
              <li>بيانات التطبيقات وإصداراتها (بما فيها البصمات وأحجام الملفات ومسارات التخزين).</li>
              <li>لقطات الشاشة ومراجع الأيقونات.</li>
              <li>حسابات المشرفين (دون كلمات المرور) وسجل التدقيق.</li>
            </ul>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Icon name="cloud" size={18} />
                استعادة النسخة
              </h3>
            </div>
          </div>
          <div className="panel-body">
            <p className="prose" style={{ margin: 0 }}>
              ملفات IPA والأيقونات ولقطات الشاشة لا تُضمَّن داخل النسخة الاحتياطية JSON؛ فهي تبقى في حاوية R2. عند الحاجة
              إلى استعادة كاملة، نزّل النسخة واحتفظ بنسخة من الحاوية عبر أدوات Cloudflare (rclone أو Wrangler) ثم استورد
              البيانات إلى D1 وفق التوثيق في ملف README.
            </p>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={deleting !== null}
        title="حذف النسخة الاحتياطية؟"
        message={
          deleting ? (
            <>
              سيُحذف الملف <span className="mono ltr">{deleting.filename}</span> نهائيًا من التخزين ولا يمكن استرجاعه.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="حذف النسخة"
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
