import type { CSSProperties } from 'react';

export function AppIcon({
  name,
  iconUrl,
  tintColor,
  size = 60,
  className = '',
  style,
}: {
  name: string;
  iconUrl?: string | null;
  tintColor?: string | null;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const tint = tintColor || '#f5b942';
  const initial = Array.from(name.trim())[0] ?? 'L';
  const merged: CSSProperties = {
    width: size,
    height: size,
    fontSize: Math.round(size * 0.42),
    background: iconUrl ? undefined : `linear-gradient(145deg, ${tint} 0%, color-mix(in srgb, ${tint} 55%, #0b1220) 100%)`,
    ...style,
  };
  return (
    <span className={`app-icon ${className}`.trim()} style={merged} aria-hidden="true">
      {iconUrl ? <img src={iconUrl} alt="" loading="lazy" decoding="async" /> : initial}
    </span>
  );
}
