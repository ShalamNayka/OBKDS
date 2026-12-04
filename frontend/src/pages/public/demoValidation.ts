import type { DemoRequestInput } from '@/api';
import { LIMITS, validateCompany, validateEmail, validateName } from '@/lib/validation';

export type DemoErrors = Partial<Record<keyof DemoRequestInput, string>>;

const FREE_MAIL = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
export const COMPANY_SIZES = ['1-50', '51-200', '201-1000', '1001-5000', '5000+'];
/** Job domain options (sent as `job_role`). Keep in sync with JobDomain in backend/app/schemas.py. */
export const JOB_DOMAINS = [
  'Human Resources (HR)',
  'Management',
  'Administration',
  'Data & Analytics',
  'IT & Engineering',
  'Finance & Accounting',
  'Operations',
  'Sales',
  'Marketing',
  'Legal & Compliance',
  'Customer Support',
  'Quality Assurance',
  'Other',
];

/** Client-side validation. The backend validates again: never trust the browser alone. */
export function validateDemo(values: DemoRequestInput): DemoErrors {
  const errors: DemoErrors = {
    full_name: validateName(values.full_name),
    email: validateEmail(values.email),
    company: validateCompany(values.company),
  };
  if (!errors.email && FREE_MAIL.includes(values.email.split('@')[1]?.toLowerCase() ?? ''))
    errors.email = 'Please use your business email.';
  if (!JOB_DOMAINS.includes(values.job_role)) errors.job_role = 'Please select a job domain.';
  if (!COMPANY_SIZES.includes(values.company_size)) errors.company_size = 'Please select a company size.';
  if ((values.message ?? '').length > LIMITS.message.max)
    errors.message = `Message must be at most ${LIMITS.message.max} characters.`;
  // drop empty entries so `{}` means "valid"
  for (const key of Object.keys(errors) as (keyof DemoErrors)[]) if (!errors[key]) delete errors[key];
  return errors;
}
