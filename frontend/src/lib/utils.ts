import type { Role, Severity } from '@/types';

export { clsx as cn } from 'clsx';

/** Locale for dates and "time ago" text; set by the language selector (I18nProvider). */
let dateLocale: string | undefined;
export function setDateLocale(lang: string) {
  dateLocale = lang === 'en' ? undefined : `${lang}-IN`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(dateLocale, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(dateLocale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** "5 minutes ago" style text. `now` is injectable to make it testable. */
export function timeAgo(value: string, now: Date = new Date()): string {
  const d = new Date(value);
  const seconds = Math.round((now.getTime() - d.getTime()) / 1000);
  if (Number.isNaN(seconds)) return value;
  if (dateLocale) return relativeTime(seconds, value);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(value);
}

/** Non-English: "5 ನಿಮಿಷಗಳ ಹಿಂದೆ" etc. via the browser's built-in translations. */
function relativeTime(seconds: number, value: string): string {
  const rtf = new Intl.RelativeTimeFormat(dateLocale, { numeric: 'auto', style: 'short' });
  if (seconds < 60) return rtf.format(0, 'second');
  if (seconds < 3600) return rtf.format(-Math.floor(seconds / 60), 'minute');
  if (seconds < 86400) return rtf.format(-Math.floor(seconds / 3600), 'hour');
  if (seconds < 86400 * 30) return rtf.format(-Math.floor(seconds / 86400), 'day');
  return formatDate(value);
}

export function percent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function titleCase(value: string): string {
  return value
    .replace(/_/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export const SEVERITY_ORDER: Severity[] = ['low', 'medium', 'high', 'critical'];

export const SEVERITY_COLORS: Record<Severity, string> = {
  low: '#10b981',
  medium: '#f59e0b',
  high: '#f97316',
  critical: '#e11d48',
};

/** Maps a 0-100 risk score to a level (same thresholds the backend uses). */
export function riskLevelFromScore(score: number): Severity {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

const ROLE_RANK: Record<Role, number> = { viewer: 0, analyst: 1, manager: 2, admin: 3 };

/** True when `role` is at least as powerful as `minimum`. */
export function hasRole(role: Role | undefined, minimum: Role): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
