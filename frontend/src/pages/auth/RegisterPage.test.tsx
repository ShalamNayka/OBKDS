import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { mockFetch, renderWithProviders, testUser } from '@/test/utils';
import RegisterPage from './RegisterPage';
import { validateRegister } from './registerValidation';

const valid = { full_name: 'John Smith', email: 'john@example.com', department: '', password: 'Secure@123', confirm: 'Secure@123' };

describe('validateRegister', () => {
  it('accepts a valid account (department optional)', () => {
    expect(validateRegister(valid)).toEqual({});
  });

  it('applies the full name and .com email rules', () => {
    expect(validateRegister({ ...valid, full_name: 'John1' }).full_name).toBe('Enter at least 4 letters. Use only letters and single spaces.');
    expect(validateRegister({ ...valid, email: 'john@example.in' }).email).toBe('Enter a valid email address ending in .com.');
  });

  it('lists exactly which password requirements are missing', () => {
    const pw = (p: string) => validateRegister({ ...valid, password: p, confirm: p }).password;
    expect(pw('')).toBe('Enter a password.');
    expect(pw('Sec@1')).toBe('Password must contain at least 8 characters.');
    expect(pw('secure@123')).toBe('Password must contain one uppercase letter.');
    expect(pw('Secure@abc')).toBe('Password must contain one number.');
    expect(pw('Secure1234')).toBe('Password must contain one special character.');
    expect(pw('password')).toBe('Password must contain one uppercase letter, one number and one special character.');
  });

  it('requires the confirmation to match exactly', () => {
    expect(validateRegister({ ...valid, confirm: '' }).confirm).toBe('Confirm your password.');
    expect(validateRegister({ ...valid, confirm: 'Secure@124' }).confirm).toBe('Passwords do not match.');
  });
});

describe('RegisterPage', () => {
  it('shows no errors or helper text before interaction', () => {
    renderWithProviders(<RegisterPage />);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(screen.queryByText(/characters\. Letters/)).not.toBeInTheDocument();
  });

  it('does not submit until every field is valid, and never shows the password in errors', async () => {
    const fetchMock = mockFetch({});
    renderWithProviders(<RegisterPage />);
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'weakpass' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText('Password must contain one uppercase letter, one number and one special character.')).toBeInTheDocument();
    expect(screen.getByText('Confirm your password.')).toBeInTheDocument();
    expect(screen.queryByText(/weakpass/)).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('updates the password error while the user fixes it', () => {
    renderWithProviders(<RegisterPage />);
    const pw = screen.getByLabelText('Password');
    fireEvent.change(pw, { target: { value: 'secure' } });
    fireEvent.blur(pw);
    expect(
      screen.getByText('Password must contain at least 8 characters, one uppercase letter, one number and one special character.'),
    ).toBeInTheDocument();
    fireEvent.change(pw, { target: { value: 'Secure@1' } });
    expect(screen.queryByText(/Password must contain/)).not.toBeInTheDocument();
  });

  it('submits a valid form to the API', async () => {
    const fetchMock = mockFetch({ '/api/auth/register': { access_token: 't', token_type: 'bearer', user: testUser } });
    renderWithProviders(<RegisterPage />);
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: valid.full_name } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: valid.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: valid.password } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: valid.confirm } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/register');
    expect(JSON.parse(init.body as string)).toMatchObject({ full_name: 'John Smith', email: 'john@example.com' });
  });
});
