import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { setToken } from '@/lib/api';
import { mockFetch, renderWithProviders, testUser } from '@/test/utils';
import type { DashboardStats } from '@/types';
import DashboardPage, { HealthGauge } from './DashboardPage';

const stats: DashboardStats = {
  total_documents: 12,
  processed_documents: 11,
  outdated_count: 5,
  conflict_count: 3,
  open_actions: 4,
  high_risk_documents: 2,
  knowledge_health_score: 78,
  documents_by_department: [{ department: 'Finance', count: 4 }],
  findings_trend: [{ date: '2026-11-24', outdated: 2, conflicts: 1 }],
  risk_distribution: [
    { level: 'low', count: 6 },
    { level: 'high', count: 2 },
  ],
  top_risk_documents: [{ id: 3, title: 'Travel Policy 2022', department: 'HR', risk_score: 81, risk_level: 'critical' }],
  recent_activity: [{ id: 1, user_name: 'Ada Admin', action: 'upload', entity_type: 'document', entity_id: 3, details: {}, created_at: '2026-11-25T08:00:00Z' }],
};

describe('DashboardPage', () => {
  it('renders KPIs and lists from the stats endpoint', async () => {
    setToken('t');
    mockFetch({ '/api/auth/me': testUser, '/api/dashboard/stats': stats });
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('Travel Policy 2022')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('11 analysed')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /knowledge health 78/i })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /run full analysis/i })).toBeInTheDocument();
  });

  it('shows an error state when the API fails', async () => {
    setToken('t');
    mockFetch({ '/api/auth/me': testUser, '/api/dashboard/stats': () => new Response(JSON.stringify({ detail: 'Database unavailable' }), { status: 500 }) });
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
  });
});

describe('HealthGauge', () => {
  it('labels the score band', () => {
    const { rerender } = render(<HealthGauge score={90} />);
    expect(screen.getByText('Healthy')).toBeInTheDocument();
    rerender(<HealthGauge score={30} />);
    expect(screen.getByText('At risk')).toBeInTheDocument();
  });
});
