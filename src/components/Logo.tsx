import { useId } from 'react';

export function Logo({ size = 40, showText = true, light = false }: { size?: number; showText?: boolean; light?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <span className={`logo ${light ? 'logo-light' : ''}`}>
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id={`lg-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1D5C63" />
            <stop offset="100%" stopColor="#0F2A3F" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" rx="14" fill={`url(#lg-${id})`} />
        <path d="M10.5 16.5c4.8-2 9.2-1.5 13.5 1.6 4.3-3.1 8.7-3.6 13.5-1.6v17.2c-4.8-2-9.2-1.5-13.5 1.6-4.3-3.1-8.7-3.6-13.5-1.6V16.5Z" fill="#FFF8EA" />
        <path d="M24 18.1v17.2" stroke="#1D5C63" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M14.2 21.6c2.6-.7 4.8-.4 6.8.8M14.2 25.6c2.6-.7 4.8-.4 6.8.8M27 22.4c2-.8 4.2-1 6.8-.8M27 26.4c2-.8 4.2-1 6.8-.8" stroke="#1D5C63" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
        <circle cx="37" cy="11.5" r="4.2" fill="#F2A65A" />
        <path d="M37 9.2v4.6M34.7 11.5h4.6" stroke="#0F2A3F" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      {showText && (
        <span className="logo-text">
          <strong>学汇</strong>
          <em>XUEHUI</em>
        </span>
      )}
    </span>
  );
}
