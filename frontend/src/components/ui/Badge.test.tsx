import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SeverityBadge, StatusBadge } from './Badge';

describe('SeverityBadge', () => {
  it.each([
    ['low', 'Low', 'bg-emerald-50'],
    ['medium', 'Medium', 'bg-amber-50'],
    ['high', 'High', 'bg-orange-50'],
    ['critical', 'Critical', 'bg-rose-50'],
  ] as const)('renders %s with label and color', (severity, label, cls) => {
    render(<SeverityBadge severity={severity} />);
    const el = screen.getByText(label);
    expect(el).toBeInTheDocument();
    expect(el.className).toContain(cls);
  });

  it('renders status badges in title case', () => {
    render(<StatusBadge status="in_progress" />);
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });
});
