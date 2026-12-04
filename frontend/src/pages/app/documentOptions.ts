import type { TFunction } from '@/i18n/I18nContext';

export const DEPARTMENTS = ['Finance', 'HR', 'Operations', 'Customer Support', 'Sales', 'Legal', 'Compliance', 'IT', 'Marketing'];
export const CATEGORIES = ['Policy', 'Procedure', 'FAQ', 'Training', 'Guideline', 'Contract', 'Announcement', 'Other'];

export const toOptions = (values: string[]) => values.map((v) => ({ value: v, label: v }));
/** Same as toOptions, but with translated labels (the value stays English for the API). */
export const toTranslatedOptions = (values: string[], t: TFunction) => values.map((v) => ({ value: v, label: t(v) }));
