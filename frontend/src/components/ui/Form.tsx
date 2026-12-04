import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useT } from '@/i18n/I18nContext';
import { cn } from '@/lib/utils';
import { translateMessage } from '@/lib/validation';

const fieldBase =
  'block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500';

function Field({ id, label, error, hint, children }: { id: string; label?: string; error?: string; hint?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1 text-xs text-rose-600" role="alert">
          {translateMessage(t, error)}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, className, id, ...rest }, ref) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field id={fieldId} label={label} error={error} hint={hint}>
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={Boolean(error)}
        className={cn(fieldBase, error && 'ring-rose-400 focus:ring-rose-500', className)}
        {...rest}
      />
    </Field>
  );
});

type PasswordInputProps = Omit<InputProps, 'type'>;

/**
 * Password field with a Show/Hide (eye) button inside its right edge. Only the input's `type`
 * changes, so the value, validation, autocomplete and form submission behave exactly as before.
 * The extra right padding keeps typed text clear of the icon without changing the field's size.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { label, error, hint, className, id, disabled, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const t = useT();
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? t('Hide password') : t('Show password');
  return (
    <Field id={fieldId} label={label} error={error} hint={hint}>
      <div className="relative">
        <input
          ref={ref}
          id={fieldId}
          type={visible ? 'text' : 'password'}
          aria-invalid={Boolean(error)}
          disabled={disabled}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={cn(fieldBase, 'pr-10', error && 'ring-rose-400 focus:ring-rose-500', className)}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          // keep focus (and the mobile keyboard) on the input while toggling
          onMouseDown={(e) => e.preventDefault()}
          disabled={disabled}
          aria-label={toggleLabel}
          aria-pressed={visible}
          aria-controls={fieldId}
          title={toggleLabel}
          className="absolute inset-y-0 right-0 flex w-10 touch-manipulation items-center justify-center rounded-r-lg text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    </Field>
  );
});

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, options, placeholder, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const t = useT();
  return (
    <Field id={fieldId} label={label} error={error}>
      <select ref={ref} id={fieldId} aria-invalid={Boolean(error)} className={cn(fieldBase, 'pr-8', className)} {...rest}>
        {placeholder !== undefined && <option value="">{t(placeholder)}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field id={fieldId} label={label} error={error} hint={hint}>
      <textarea ref={ref} id={fieldId} aria-invalid={Boolean(error)} className={cn(fieldBase, className)} {...rest} />
    </Field>
  );
});
