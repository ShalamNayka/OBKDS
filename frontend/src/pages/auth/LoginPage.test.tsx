import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useAuth } from '@/context/AuthContext';
import { getToken, REMEMBERED_EMAIL_KEY, SESSION_HINT_KEY, TOKEN_KEY } from '@/lib/api';
import { mockFetch, renderWithProviders, testUser } from '@/test/utils';
import LoginPage from './LoginPage';

const SESSION = { access_token: 'jwt-123', token_type: 'bearer', user: testUser };
const LABEL = 'Keep me signed in on this device';

function loginBody(fetchMock: ReturnType<typeof mockFetch>) {
  const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/auth/login'));
  return JSON.parse((call![1] as RequestInit).body as string);
}

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@obkds.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Admin@123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('Keep me signed in on this device', () => {
  it('is an unticked checkbox between the password and the Log in button', () => {
    mockFetch({});
    renderWithProviders(<LoginPage />);
    const box = screen.getByRole('checkbox', { name: LABEL });
    expect(box).not.toBeChecked();
    const password = screen.getByLabelText('Password');
    const button = screen.getByRole('button', { name: 'Log in' });
    expect(password.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(box);
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(box).not.toBeChecked();
  });

  it('unticked: sends remember_me = false (normal session)', async () => {
    const fetchMock = mockFetch({ '/api/auth/login': SESSION });
    renderWithProviders(<LoginPage />);
    fillAndSubmit();
    await waitFor(() => expect(getToken()).toBe('jwt-123'));
    expect(loginBody(fetchMock)).toEqual({ email: 'admin@obkds.com', password: 'Admin@123', remember_me: false });
    // nothing is saved in the browser for later: the session lives only in this tab
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
    expect(localStorage.getItem(REMEMBERED_EMAIL_KEY)).toBeNull();
    expect(sessionStorage.getItem(SESSION_HINT_KEY)).toBe('1');
  });

  it('unticked: a new tab / window (no tab session) shows the login form instead of signing in', () => {
    const fetchMock = mockFetch({});
    renderWithProviders(<LoginPage />);
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled(); // the browser cookie is not used to sign in again
  });

  it('ticked: sends remember_me = true and keeps tokens and passwords out of localStorage', async () => {
    const fetchMock = mockFetch({ '/api/auth/login': SESSION });
    renderWithProviders(<LoginPage />);
    fireEvent.click(screen.getByRole('checkbox', { name: LABEL }));
    fillAndSubmit();
    await waitFor(() => expect(getToken()).toBe('jwt-123'));
    expect(loginBody(fetchMock).remember_me).toBe(true);
    const stored = Object.values({ ...localStorage }).join(' ');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(stored).not.toContain('jwt-123');
    expect(stored).not.toContain('Admin@123');
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('1'); // a flag only, not a token
    expect(localStorage.getItem(REMEMBERED_EMAIL_KEY)).toBe('admin@obkds.com');
  });

  it('ticked last time: the email is prefilled and the box starts ticked (password never saved)', () => {
    localStorage.setItem(REMEMBERED_EMAIL_KEY, 'admin@obkds.com');
    mockFetch({});
    renderWithProviders(<LoginPage />);
    expect(screen.getByLabelText('Email')).toHaveValue('admin@obkds.com');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: LABEL })).toBeChecked();
  });

  it('unticking it next time forgets the saved email', async () => {
    localStorage.setItem(REMEMBERED_EMAIL_KEY, 'admin@obkds.com');
    mockFetch({ '/api/auth/login': SESSION });
    renderWithProviders(<LoginPage />);
    fireEvent.click(screen.getByRole('checkbox', { name: LABEL }));
    fillAndSubmit();
    await waitFor(() => expect(getToken()).toBe('jwt-123'));
    expect(localStorage.getItem(REMEMBERED_EMAIL_KEY)).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it('still shows the error for wrong credentials', async () => {
    mockFetch({ '/api/auth/login': () => new Response(JSON.stringify({ detail: 'Incorrect email or password' }), { status: 401 }) });
    renderWithProviders(<LoginPage />);
    fillAndSubmit();
    expect(await screen.findByText('Incorrect email or password')).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });
});

function WhoAmI() {
  const { user, loading } = useAuth();
  return <p>{loading ? 'checking' : (user?.full_name ?? 'signed out')}</p>;
}

describe('Restoring the session after a page refresh / browser restart', () => {
  it('uses the refresh cookie when there is no token in memory', async () => {
    localStorage.setItem(SESSION_HINT_KEY, '1');
    const fetchMock = mockFetch({ '/api/auth/refresh': SESSION });
    renderWithProviders(<WhoAmI />);
    expect(await screen.findByText('Ada Admin')).toBeInTheDocument();
    expect(getToken()).toBe('jwt-123');
    expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/auth/refresh')).toBe(true);
  });

  it('shows the login form when the session has ended (cookie expired or browser closed)', async () => {
    localStorage.setItem(SESSION_HINT_KEY, '1');
    mockFetch({ '/api/auth/refresh': () => new Response(JSON.stringify({ detail: 'Session expired. Please log in again.' }), { status: 401 }) });
    renderWithProviders(<WhoAmI />);
    expect(await screen.findByText('signed out')).toBeInTheDocument();
    expect(getToken()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it('does not call the server for visitors who never signed in', () => {
    const fetchMock = mockFetch({});
    renderWithProviders(<LoginPage />);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
