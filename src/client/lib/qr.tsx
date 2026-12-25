import { useMemo } from 'react';
import qrcode from '../vendor/qrcode-generator.mjs';

export interface QrMatrix {
  count: number;
  path: string;
  total: number;
}

/** يبني مسار SVG لرمز QR مع هامش أبيض ثابت (وحدات) ليبقى قابلًا للمسح. */
export function buildQrMatrix(text: string, quietZone = 4, errorCorrection: 'L' | 'M' | 'Q' | 'H' = 'M'): QrMatrix {
  const value = String(text ?? '');
  if (!value) throw new Error('Cannot generate a QR code for empty text.');
  const qr = qrcode(0, errorCorrection);
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  let path = '';
  for (let row = 0; row < count; row += 1) {
    let col = 0;
    while (col < count) {
      if (!qr.isDark(row, col)) {
        col += 1;
        continue;
      }
      let run = 1;
      while (col + run < count && qr.isDark(row, col + run)) run += 1;
      path += `M${col + quietZone} ${row + quietZone}h${run}v1h-${run}z`;
      col += run;
    }
  }
  return { count, path, total: count + quietZone * 2 };
}

export interface QrSvgProps {
  value: string;
  label: string;
  className?: string;
}

/** رمز QR عالي التباين (أبيض/كحلي) يعمل في الوضعين الداكن والفاتح. */
export function QrSvg({ value, label, className }: QrSvgProps) {
  const matrix = useMemo(() => {
    try {
      return buildQrMatrix(value);
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${matrix.total} ${matrix.total}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <title>{label}</title>
      <rect width={matrix.total} height={matrix.total} fill="#ffffff" />
      <path d={matrix.path} fill="#0b1220" />
    </svg>
  );
}
