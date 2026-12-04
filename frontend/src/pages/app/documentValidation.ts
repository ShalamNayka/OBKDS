import type { FormErrors } from '@/lib/useFormValidation';
import { validateDocTitle, validateRequiredDate } from '@/lib/validation';

/**
 * Shared by the Upload, Paste text and Edit document forms, so all three apply exactly the
 * same rules (and the backend enforces them again): a title of 2+ characters after trimming,
 * and a mandatory effective date.
 */
export function validateDocMeta<T extends { title: string; effective_date: string }>(values: T): FormErrors<T> {
  const errors: FormErrors<T> = {};
  const title = validateDocTitle(values.title);
  const date = validateRequiredDate(values.effective_date);
  if (title) errors.title = title as FormErrors<T>['title'];
  if (date) errors.effective_date = date as FormErrors<T>['effective_date'];
  return errors;
}

/** "refund_policy-2025.pdf" -> "refund policy-2025": used to prefill the upload title. */
export function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
}
