import type { FormErrors } from '@/lib/useFormValidation';
import { validateConfirm, validateEmail, validateName, validatePassword } from '@/lib/validation';

export type RegisterForm = { full_name: string; email: string; department: string; password: string; confirm: string };

/** Same rules as the backend (RegisterIn in app/schemas.py). Department is optional. */
export function validateRegister(v: RegisterForm): FormErrors<RegisterForm> {
  const errors: FormErrors<RegisterForm> = {
    full_name: validateName(v.full_name),
    email: validateEmail(v.email),
    password: validatePassword(v.password),
    confirm: validateConfirm(v.password, v.confirm),
  };
  for (const key of Object.keys(errors) as (keyof RegisterForm)[]) if (!errors[key]) delete errors[key];
  return errors;
}
