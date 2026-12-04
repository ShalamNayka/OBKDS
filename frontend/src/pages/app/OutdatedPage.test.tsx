import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setToken } from '@/lib/api';
import { mockFetch, renderWithProviders, testUser } from '@/test/utils';
import type { OutdatedItem } from '@/types';
import OutdatedPage from './OutdatedPage';

const item: OutdatedItem = {
  id: 7,
  document_id: 2,
  document_title: 'Support FAQ 2023',
  department: 'Customer Support',
  statement: 'Customers can return products within 30 days.',
  current_statement: 'Returns are accepted within 14 days.',
  newer_document_id: 5,
  newer_document_title: 'Refund Policy v3',
  reason: 'Duration changed from 30 days to 14 days in a newer document.',
  detection_method: 'numeric_change',
  confidence: 0.91,
  severity: 'high',
  status: 'open',
  detected_at: '2026-11-20T10:00:00Z',
};

describe('OutdatedPage', () => {
  it('renders outdated vs current statements from the API', async () => {
    setToken('t');
    mockFetch({ '/api/auth/me': testUser, '/api/outdated': [item] });
    renderWithProviders(<OutdatedPage />);
    expect(await screen.findByText(item.statement)).toBeInTheDocument();
    expect(screen.getByText(item.current_statement as string)).toBeInTheDocument();
    expect(screen.getByText('Refund Policy v3')).toBeInTheDocument();
    // "High" also appears as a filter <option>, so look for the badge <span>.
    expect(screen.getAllByText('High').some((el) => el.tagName === 'SPAN')).toBe(true);
    expect(screen.getByText('Confidence 91%')).toBeInTheDocument();
  });

  it('resolves a finding with a PATCH request', async () => {
    setToken('t');
    const fetchMock = mockFetch({
      '/api/auth/me': testUser,
      '/api/outdated/7': { ...item, status: 'resolved' },
      '/api/outdated': [item],
    });
    renderWithProviders(<OutdatedPage />);
    await userEvent.click(await screen.findByRole('button', { name: /resolve/i }));
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'PATCH');
      expect(patch).toBeDefined();
      expect(String(patch?.[0])).toBe('/api/outdated/7');
      expect(JSON.parse((patch?.[1] as RequestInit).body as string)).toEqual({ status: 'resolved' });
    });
  });

  it('shows the empty state', async () => {
    setToken('t');
    mockFetch({ '/api/auth/me': testUser, '/api/outdated': [] });
    renderWithProviders(<OutdatedPage />);
    expect(await screen.findByText('No outdated information found')).toBeInTheDocument();
  });

  it('hides edit buttons for viewers', async () => {
    setToken('t');
    mockFetch({ '/api/auth/me': { ...testUser, role: 'viewer' }, '/api/outdated': [item] });
    renderWithProviders(<OutdatedPage />);
    await screen.findByText(item.statement);
    await waitFor(() => expect(screen.queryByRole('button', { name: /resolve/i })).not.toBeInTheDocument());
  });
});
