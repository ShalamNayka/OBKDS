/**
 * Brand look of the video - read from the app's own design system, nothing new:
 *  - brand (indigo) and accent (teal) colours + shadows come from tailwind.config.js
 *  - neutrals are the slate CSS variables defined in src/index.css (--slate-50 ... --slate-950)
 *  - font is Inter (same as the app), loaded so the rendered MP4 uses it too
 */
import { loadFont } from '@remotion/google-fonts/Inter';
import twColors from 'tailwindcss/colors';
import tailwindConfig from '../../tailwind.config.js';

const { colors, boxShadow } = tailwindConfig.theme.extend;

export const brand = colors.brand;
export const accent = colors.accent;
export const shadows = boxShadow;
/** Tailwind's rose palette - the colour the app uses for OUTDATED / critical badges. */
export const rose = twColors.rose;
/** Tailwind's orange palette - the app's HIGH severity colour. */
export const orange = twColors.orange;

export const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700', '800'], subsets: ['latin'] });

type SlateShade = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;

/** A slate neutral from the CSS variables in index.css, e.g. slate(950) or slate(900, 0.6). */
export const slate = (shade: SlateShade, alpha = 1): string => `rgb(var(--slate-${shade}) / ${alpha})`;

/** '#4f46e5' + 0.4 -> 'rgba(79, 70, 229, 0.4)' */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** The hero headline gradient from the landing page (brand-600 -> accent-500). */
export const heroGradient = (angle = 90): string => `linear-gradient(${angle}deg, ${brand[600]}, ${brand[400]} 45%, ${accent[500]})`;

/** Frosted "glassmorphism" card that echoes the dashboard cards. */
export const glass = {
  light: {
    background: 'rgba(255, 255, 255, 0.62)',
    border: '1px solid rgba(255, 255, 255, 0.85)',
    backdropFilter: 'blur(18px)',
    boxShadow: shadows.lift,
  },
  dark: {
    background: slate(900, 0.55),
    border: `1px solid ${alpha('#ffffff', 0.1)}`,
    backdropFilter: 'blur(14px)',
    boxShadow: `0 20px 50px -20px ${alpha(brand[950], 0.9)}`,
  },
} as const;
