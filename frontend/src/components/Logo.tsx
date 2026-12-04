import { useId } from 'react';
import { cn } from '@/lib/utils';

/** Original OBKDS mark: a shield (protection) holding a clock (time / staleness). */
export function LogoMark({ className }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={cn('h-8 w-8', className)} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      <path d="M20 2 L35 8 V19 C35 28.5 28.5 35.5 20 38 C11.5 35.5 5 28.5 5 19 V8 Z" fill={`url(#${gid})`} />
      <circle cx="20" cy="19" r="9" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path d="M20 14 V19 L23.5 21.5" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="28" cy="27" r="3.2" fill="#fff" />
      <path d="M26.6 27 L27.6 28 L29.5 26" fill="none" stroke="#0d9488" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <LogoMark />
      <span className={cn('text-lg font-extrabold tracking-tight', light ? 'text-white' : 'text-slate-900')}>
        OBKDS
      </span>
    </span>
  );
}
