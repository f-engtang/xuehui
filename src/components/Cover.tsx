import type { CSSProperties } from 'react';
import type { Course } from '../types';
import { paletteFor } from '../lib/palette';

interface CoverProps {
  course: Course;
  variant?: 'card' | 'hero' | 'thumb';
  showTitle?: boolean;
  className?: string;
}

export function Cover({ course, variant = 'card', showTitle = false, className = '' }: CoverProps) {
  const p = paletteFor(course.subjectId);
  const style = {
    '--cover-from': p.from,
    '--cover-to': p.to,
    '--cover-accent': p.accent,
  } as CSSProperties;

  return (
    <div className={`cover cover-${variant} ${className}`} style={style} aria-hidden="true">
      <svg className="cover-art" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id={`glow-${course.id}`} cx="80%" cy="10%" r="70%">
            <stop offset="0%" stopColor={p.accent} stopOpacity=".42" />
            <stop offset="100%" stopColor={p.accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="240" fill={`url(#glow-${course.id})`} />
        <circle cx="352" cy="36" r="86" fill="none" stroke={p.accent} strokeOpacity=".38" strokeWidth="1.5" />
        <circle cx="352" cy="36" r="56" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="1.2" />
        <circle cx="44" cy="212" r="70" fill={p.accent} fillOpacity=".14" />
        <g fill="#fff" fillOpacity=".28">
          {Array.from({ length: 7 }).map((_, row) =>
            Array.from({ length: 8 }).map((__, col) => (
              <circle key={`${row}-${col}`} cx={248 + col * 17} cy={132 + row * 17} r="1.6" />
            )),
          )}
        </g>
        <path d="M0 196 C 90 150, 180 214, 270 178 S 370 150, 400 170 L400 240 L0 240 Z" fill="#000" fillOpacity=".16" />
      </svg>
      <span className="cover-glyph">{course.subjectGlyph}</span>
      <span className="cover-subject">{course.subjectName}</span>
      {showTitle && (
        <div className="cover-title-wrap">
          <span className="cover-kicker">
            {course.stageName} · {course.gradeName}
          </span>
          <strong>{course.title}</strong>
          <span>{course.subtitle}</span>
        </div>
      )}
    </div>
  );
}
