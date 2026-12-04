import { Moon, Sun } from 'lucide-react';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { useT } from '@/i18n/I18nContext';
import { cn } from '@/lib/utils';

/** Small icon button: switches between light and dark. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const t = useT();
  const label = theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme');
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn('rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700', className)}
      aria-label={label}
      title={label}
    >
      {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

/**
 * Two-option "Light | Dark" picker. The same control is used on the login/register pages,
 * the public website header and the app's top bar; all of them share one saved theme.
 */
export function ThemeSelector({ className, iconOnly = false }: { className?: string; iconOnly?: boolean }) {
  const { theme, setTheme } = useTheme();
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t('Theme')} className={cn('inline-flex shrink-0 rounded-lg bg-slate-100 p-1 ring-1 ring-inset ring-slate-200', className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={t(label)}
            title={t(label)}
            onClick={() => setTheme(value)}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
              iconOnly && 'px-2',
              active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden /> {!iconOnly && t(label)}
          </button>
        );
      })}
    </div>
  );
}
