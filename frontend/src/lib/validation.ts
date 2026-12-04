/**
 * Shared validation rules for the public forms (Request a Demo, Create Account).
 * The backend (app/schemas.py) enforces exactly the same rules, so nobody can
 * bypass them by calling the API directly.
 */

export const LIMITS = {
  name: { max: 60 },
  company: { max: 100 },
  password: { min: 8, max: 128 },
  message: { max: 2000 },
} as const;

export const MESSAGES = {
  words: 'Enter at least 4 letters. Use only letters and single spaces.',
  email: 'Enter a valid email address ending in .com.',
  passwordEmpty: 'Enter a password.',
  confirmEmpty: 'Confirm your password.',
  confirmMismatch: 'Passwords do not match.',
  docTitle: 'Title must contain at least 2 characters.',
  dateRequired: 'Effective date is required.',
  dateInvalid: 'Enter a valid date.',
} as const;

/** Letters (any language) in words separated by exactly one space; no leading/trailing spaces. */
const WORDS_RE = /^\p{L}+(?: \p{L}+)*$/u;
const letterCount = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/** name@domain.com: no spaces, one "@", dot-separated parts, must end in ".com". */
const EMAIL_RE = /^[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+com$/i;

/** Full name, company name and job role all use this rule. */
export function validateWords(value: string, max: number): string | undefined {
  if (!WORDS_RE.test(value) || letterCount(value) < 4) return MESSAGES.words;
  if (value.length > max) return `Use at most ${max} characters.`;
  return undefined;
}

export const validateName = (v: string) => validateWords(v, LIMITS.name.max);
export const validateCompany = (v: string) => validateWords(v, LIMITS.company.max);

export function validateEmail(value: string): string | undefined {
  return EMAIL_RE.test(value) ? undefined : MESSAGES.email;
}

/** Lists exactly which password requirements are missing. Never includes the password itself. */
export function validatePassword(value: string): string | undefined {
  if (!value) return MESSAGES.passwordEmpty;
  if (value.length > LIMITS.password.max) return `Password must be at most ${LIMITS.password.max} characters.`;
  const missing: string[] = [];
  if (value.length < LIMITS.password.min) missing.push(`at least ${LIMITS.password.min} characters`);
  if (!/\p{Lu}/u.test(value)) missing.push('one uppercase letter');
  if (!/\p{N}/u.test(value)) missing.push('one number');
  if (!/[^\p{L}\p{N}\s]/u.test(value)) missing.push('one special character');
  if (!missing.length) return undefined;
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`;
  return `Password must contain ${list}.`;
}

export function validateConfirm(password: string, confirm: string): string | undefined {
  if (!confirm) return MESSAGES.confirmEmpty;
  return confirm === password ? undefined : MESSAGES.confirmMismatch;
}

/** Document title (upload + pasted text + edit): trimmed, 2-300 characters. Same rule as the backend. */
export function validateDocTitle(value: string): string | undefined {
  const v = value.trim();
  if (v.length < 2) return MESSAGES.docTitle;
  if (v.length > 300) return 'Use at most 300 characters.';
  return undefined;
}

/** Effective date (YYYY-MM-DD from <input type="date">) is mandatory: OBKDS compares dates to find outdated knowledge. */
export function validateRequiredDate(value: string): string | undefined {
  if (!value) return MESSAGES.dateRequired;
  const d = new Date(`${value}T00:00:00`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(d.getTime()) ? undefined : MESSAGES.dateInvalid;
}

/**
 * Translates a validation / server message for display. Most messages are fixed sentences
 * (looked up directly); a few are built from parts and are translated part by part.
 */
export function translateMessage(t: (text: string, vars?: Record<string, string | number>) => string, message: string): string {
  const atMost = /^Use at most (\d+) characters\.$/.exec(message);
  if (atMost) return t('Use at most {max} characters.', { max: atMost[1] });
  const pw = /^Password must contain (.+)\.$/.exec(message);
  if (pw) {
    const parts = pw[1].split(/, | and /).map((p) => t(p.replace(/\d+/, '{min}'), { min: LIMITS.password.min }));
    const list = parts.length === 1 ? parts[0] : t('{items} and {last}', { items: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] });
    return t('Password must contain {list}.', { list });
  }
  return t(message);
}
