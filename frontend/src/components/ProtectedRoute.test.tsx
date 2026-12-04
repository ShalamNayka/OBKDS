import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { setToken } from '@/lib/api';
import { mockFetch, renderWithProviders, testUser } from '@/test/utils';
import { ProtectedRoute } from './ProtectedRoute';

describe('ProtectedRoute', () => {
  it('redirects to /login when there is no token', async () => {
    mockFetch({});
    renderWithProviders(
      <ProtectedRoute>
        <p>Secret dashboard</p>
      </ProtectedRoute>,
      { route: '/app/dashboard', path: '/app/dashboard' },
    );
    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
  });

  it('renders children for a logged-in user', async () => {
    setToken('valid');
    mockFetch({ '/api/auth/me': testUser });
    renderWithProviders(
      <ProtectedRoute>
        <p>Secret dashboard</p>
      </ProtectedRoute>,
      { route: '/app/dashboard', path: '/app/dashboard' },
    );
    expect(await screen.findByText('Secret dashboard')).toBeInTheDocument();
  });

  it('blocks users whose role is too low', async () => {
    setToken('valid');
    mockFetch({ '/api/auth/me': { ...testUser, role: 'viewer' } });
    renderWithProviders(
      <ProtectedRoute minRole="admin">
        <p>User management</p>
      </ProtectedRoute>,
      { route: '/app/users', path: '/app/users' },
    );
    expect(await screen.findByText('Access restricted')).toBeInTheDocument();
    expect(screen.queryByText('User management')).not.toBeInTheDocument();
  });
});
