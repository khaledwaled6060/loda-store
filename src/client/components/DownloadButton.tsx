import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './Icons';

type Phase = 'idle' | 'checking' | 'started' | 'error';

export function DownloadButton({
  path,
  fileName,
  label = 'تنزيل',
  icon = 'download',
  variant = 'primary',
  size = 'lg',
  note,
}: {
  path: string;
  fileName?: string;
  label?: string;
  icon?: IconName;
  variant?: 'primary' | 'ghost' | 'soft';
  size?: 'md' | 'lg' | 'sm';
  note?: string;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const resetTimer = useRef<number | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    };
  }, []);

  const scheduleReset = (delay: number) => {
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => {
      if (alive.current) {
        setPhase('idle');
        setMessage('');
      }
    }, delay);
  };

  const start = async () => {
    if (!path || phase === 'checking') return;
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    setPhase('checking');
    setMessage('جارٍ التحقق من توفر الملف على الخادم…');
    try {
      const response = await fetch(path, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store' });
      if (!alive.current) return;
      if (!response.ok) {
        setPhase('error');
        setMessage(
          response.status === 404
            ? 'الملف غير متاح حاليًا على الخادم. حاول لاحقًا أو أبلغ الإدارة.'
            : `تعذّر تجهيز التنزيل (رمز ${response.status}). حاول مرة أخرى.`,
        );
        scheduleReset(6000);
        return;
      }

      const anchor = document.createElement('a');
      anchor.href = path;
      if (fileName) anchor.download = fileName;
      anchor.rel = 'noopener';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setPhase('started');
      setMessage('بدأ التنزيل. تابع التقدم من مدير التنزيلات في متصفحك.');
      scheduleReset(9000);
    } catch {
      if (!alive.current) return;
      setPhase('error');
      setMessage('تعذّر الاتصال بالخادم. تحقق من اتصالك ثم أعد المحاولة.');
      scheduleReset(6000);
    }
  };

  const busy = phase === 'checking';
  const buttonClass = `btn btn-${variant}${size === 'lg' ? ' btn-lg' : size === 'sm' ? ' btn-sm' : ''}`;

  return (
    <div className="stack" style={{ gap: 8, minWidth: 'min(100%, 240px)' }}>
      <button
        type="button"
        className={buttonClass}
        onClick={() => void start()}
        disabled={!path || busy}
        aria-busy={busy}
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name={phase === 'started' ? 'check' : icon} size={19} />}
        <span>{busy ? 'جارٍ تجهيز التنزيل…' : phase === 'started' ? 'بدأ التنزيل' : label}</span>
      </button>

      {phase === 'checking' || phase === 'started' ? (
        <div
          className={`progress${phase === 'checking' ? ' progress-indeterminate' : ''}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="حالة تجهيز التنزيل"
        >
          <div className="progress-bar" style={{ width: phase === 'started' ? '100%' : undefined }} />
        </div>
      ) : null}

      {phase !== 'idle' && message ? (
        <span
          className={`field-hint${phase === 'error' ? ' field-error' : ''}`}
          role={phase === 'error' ? 'alert' : 'status'}
          style={phase === 'error' ? undefined : { color: phase === 'started' ? 'var(--success)' : undefined }}
        >
          {message}
        </span>
      ) : null}
      {phase === 'idle' && note ? <span className="field-hint">{note}</span> : null}
    </div>
  );
}
