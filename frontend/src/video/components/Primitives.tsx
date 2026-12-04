import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { LogoMark } from '@/components/Logo';
import { accent, alpha, brand, glass, heroGradient, slate } from '../theme';

/** Frosted glass card (echoes the dashboard cards). */
export function GlassCard({ children, style, dark = false }: { children: ReactNode; style?: CSSProperties; dark?: boolean }) {
  return <div style={{ borderRadius: 24, ...(dark ? glass.dark : glass.light), ...style }}>{children}</div>;
}

/** The OBKDS shield logo inside a rounded "squircle" badge with a soft indigo-teal glow. */
export function LogoBadge({ size = 220, glow = 1, style }: { size?: number; glow?: number; style?: CSSProperties }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: 'rgba(255,255,255,0.92)',
        border: '1px solid rgba(255,255,255,0.9)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `0 0 ${size * 0.35 * glow}px ${alpha(brand[500], 0.55 * glow)}, 0 0 ${size * 0.8 * glow}px ${alpha(accent[400], 0.45 * glow)}, inset 0 1px 0 rgba(255,255,255,1)`,
        ...style,
      }}
    >
      <div style={{ width: size * 0.62, height: size * 0.62 }}>
        <LogoMark className="!h-full !w-full" />
      </div>
    </div>
  );
}

/** Rounded icon tile with the brand gradient (like the feature icons on the website). */
export function IconTile({ icon: Icon, size = 64, variant = 'gradient' }: { icon: LucideIcon; size?: number; variant?: 'gradient' | 'soft' }) {
  const gradient = variant === 'gradient';
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: gradient ? heroGradient(135) : brand[50],
        color: gradient ? '#ffffff' : brand[600],
        boxShadow: gradient ? `0 10px 24px -10px ${alpha(brand[600], 0.7)}` : 'none',
      }}
    >
      <Icon size={size * 0.5} strokeWidth={2} />
    </div>
  );
}

/** Text filled with the hero gradient. */
export function GradientText({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <span style={{ backgroundImage: heroGradient(), WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', ...style }}>
      {children}
    </span>
  );
}

export const text = {
  darkHeadline: { color: '#ffffff', fontWeight: 800, letterSpacing: '-0.03em' } as CSSProperties,
  lightHeadline: { color: slate(900), fontWeight: 800, letterSpacing: '-0.03em' } as CSSProperties,
  muted: { color: slate(500) } as CSSProperties,
};
