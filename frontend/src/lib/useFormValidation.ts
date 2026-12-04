import { useCallback, useState } from 'react';

export type FormErrors<T> = Partial<Record<keyof T, string>>;

/**
 * Inline validation behaviour shared by the public forms:
 * - nothing is shown before the user interacts with a field;
 * - a field is checked when it loses focus (blur) and when the form is submitted;
 * - once a field shows an error, it is re-checked on every keystroke, so the message
 *   updates or disappears as soon as the value is corrected.
 */
export function useFormValidation<T extends object>(
  validate: (values: T) => FormErrors<T>,
  options: { submitOnly?: (keyof T)[] } = {},
) {
  const [errors, setErrors] = useState<FormErrors<T>>({});
  const submitOnly = options.submitOnly ?? [];

  /** Call after every change with the NEW values: re-checks only fields that already show an error. */
  const onChange = useCallback(
    (next: T) =>
      setErrors((prev) => {
        const shown = Object.keys(prev) as (keyof T)[];
        if (!shown.length) return prev;
        const all = validate(next);
        const updated: FormErrors<T> = {};
        for (const key of shown) if (all[key]) updated[key] = all[key];
        return updated;
      }),
    [validate],
  );

  /** Call when a field loses focus. */
  const onBlur = useCallback(
    (field: keyof T, values: T) => {
      if (submitOnly.includes(field)) return;
      const message = validate(values)[field];
      setErrors((prev) => {
        const updated = { ...prev };
        if (message) updated[field] = message;
        else delete updated[field];
        return updated;
      });
    },
    [validate, submitOnly],
  );

  /** Call on submit: shows every error and returns true when the form is valid. */
  const validateAll = useCallback(
    (values: T) => {
      const all = validate(values);
      const found: FormErrors<T> = {};
      for (const key of Object.keys(all) as (keyof T)[]) if (all[key]) found[key] = all[key];
      setErrors(found);
      return Object.keys(found).length === 0;
    },
    [validate],
  );

  const reset = useCallback(() => setErrors({}), []);

  return { errors, onChange, onBlur, validateAll, reset };
}
