import { describe, expect, it } from 'vitest';
import { hasRole, isValidEmail, percent, riskLevelFromScore, timeAgo, titleCase, truncate } from './utils';

describe('utils', () => {
  it('maps risk scores to levels', () => {
    expect(riskLevelFromScore(10)).toBe('low');
    expect(riskLevelFromScore(25)).toBe('medium');
    expect(riskLevelFromScore(60)).toBe('high');
    expect(riskLevelFromScore(90)).toBe('critical');
  });

  it('compares roles by rank', () => {
    expect(hasRole('admin', 'manager')).toBe(true);
    expect(hasRole('analyst', 'analyst')).toBe(true);
    expect(hasRole('viewer', 'analyst')).toBe(false);
    expect(hasRole(undefined, 'viewer')).toBe(false);
  });

  it('formats relative time', () => {
    const now = new Date('2026-11-25T12:00:00Z');
    expect(timeAgo('2026-11-25T11:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-11-25T11:30:00Z', now)).toBe('30 min ago');
    expect(timeAgo('2026-11-25T09:00:00Z', now)).toBe('3 h ago');
    expect(timeAgo('2026-11-20T12:00:00Z', now)).toBe('5 d ago');
  });

  it('validates emails', () => {
    expect(isValidEmail('jane@company.com')).toBe(true);
    expect(isValidEmail('jane@company')).toBe(false);
    expect(isValidEmail('not an email')).toBe(false);
  });

  it('formats text helpers', () => {
    expect(titleCase('numeric_change')).toBe('Numeric Change');
    expect(percent(0.876)).toBe('88%');
    expect(truncate('abcdefghij', 5)).toBe('abcd…');
  });
});
