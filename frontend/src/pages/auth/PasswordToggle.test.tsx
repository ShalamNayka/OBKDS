import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { setToken } from '@/lib/api';
import { mockFetch, renderWithProviders } from '@/test/utils';
import LoginPage from './LoginPage';
import RegisterPage from './RegisterPage';

function expectToggle(field: HTMLElement) {
  const wrapper = field.parentElement as HTMLElement;
  const button = within(wrapper).getByRole('button', { name: 'Show password' });
  expect(field).toHaveAttribute('type', 'password');
  expect(button).toHaveAttribute('type', 'button'); // never submits the form
  expect(button).toHaveAttribute('aria-pressed', 'false');

  fireEvent.click(button);
  expect(field).toHaveAttribute('type', 'text');
  expect(button).toHaveAccessibleName('Hide password');
  expect(button).toHaveAttribute('aria-pressed', 'true');

  fireEvent.click(button);
  expect(field).toHaveAttribute('type', 'password');
  expect(button).toHaveAccessibleName('Show password');
}

describe('Show / hide password', () => {
  it('toggles the Login password field and keeps the typed value', () => {
    setToken(null);
    mockFetch({});
    renderWithProviders(<LoginPage />);
    const field = screen.getByLabelText('Password');
    fireEvent.change(field, { target: { value: 'Secret@123' } });
    expectToggle(field);
    expect(field).toHaveValue('Secret@123');
  });

  it('toggles Password and Confirm password independently on Registration', () => {
    setToken(null);
    mockFetch({});
    renderWithProviders(<RegisterPage />);
    const pw = screen.getByLabelText('Password');
    const confirm = screen.getByLabelText('Confirm password');
    expectToggle(pw);
    expectToggle(confirm);

    fireEvent.click(within(pw.parentElement as HTMLElement).getByRole('button', { name: 'Show password' }));
    expect(pw).toHaveAttribute('type', 'text');
    expect(confirm).toHaveAttribute('type', 'password');
  });
});
