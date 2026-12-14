import type { HTMLAttributes, ReactNode } from 'react';

export interface HolographicCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  accent?: 'cyan' | 'orange' | 'neutral';
  interactive?: boolean;
}

const ACCENT_STYLES = {
  cyan: {
    border: 'border-[#00F0FF]/25 hover:border-[#00F0FF]/55',
    bracket: 'border-[#00F0FF]/70',
    glow: 'hover:shadow-[0_0_28px_-8px_rgba(0,240,255,0.45)]',
  },
  orange: {
    border: 'border-[#FF5E00]/25 hover:border-[#FF5E00]/55',
    bracket: 'border-[#FF5E00]/70',
    glow: 'hover:shadow-[0_0_28px_-8px_rgba(255,94,0,0.45)]',
  },
  neutral: {
    border: 'border-slate-700/60 hover:border-slate-500/70',
    bracket: 'border-slate-400/50',
    glow: 'hover:shadow-[0_0_24px_-10px_rgba(148,163,184,0.25)]',
  },
} as const;

export function HolographicCard({
  children,
  accent = 'cyan',
  interactive = false,
  className = '',
  ...rest
}: HolographicCardProps) {
  const styles = ACCENT_STYLES[accent];

  return (
    <div
      className={`relative rounded-xl border bg-[#0F1420]/80 p-5 backdrop-blur-md transition-all duration-200 ${styles.border} ${
        interactive ? `${styles.glow} hover:-translate-y-0.5` : ''
      } ${className}`}
      {...rest}
    >
      {/* Corner brackets */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 h-2.5 w-2.5 rounded-tl border-t-2 border-l-2 ${styles.bracket}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 right-0 h-2.5 w-2.5 rounded-tr border-t-2 border-r-2 ${styles.bracket}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 h-2.5 w-2.5 rounded-bl border-b-2 border-l-2 ${styles.bracket}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-0 bottom-0 h-2.5 w-2.5 rounded-br border-r-2 border-b-2 ${styles.bracket}`}
      />
      {children}
    </div>
  );
}
