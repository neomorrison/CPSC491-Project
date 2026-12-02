import { describe, expect, it, vi } from 'vitest';

// the real file talks to Supabase through React Native storage, which doesn't exist in a test
vi.mock('../src/lib/supabase', () => ({ supabase: {} }));

import { currentEnrollment, localToday } from '../src/lib/challenges';
import type { Enrollment } from '../src/lib/challenges';

function row(changes: Partial<Enrollment>): Enrollment {
  return {
    challenge_id: 'go_getter',
    period_start: '2026-11-30',
    progress: 0,
    status: 'active',
    start_date: '2026-11-30',
    end_date: '2026-12-06',
    joined_at: '2026-11-30T10:00:00Z',
    completed_at: null,
    ...changes,
  };
}

describe('currentEnrollment', () => {
  it('finds the row for this week', () => {
    const rows = [row({})];
    expect(currentEnrollment(rows, 'go_getter', '2026-12-02')).toBe(rows[0]);
  });

  it('ignores a challenge finished last week so it can be joined again', () => {
    const rows = [row({ status: 'completed', end_date: '2026-11-29', completed_at: '2026-11-27T10:00:00Z' })];
    expect(currentEnrollment(rows, 'go_getter', '2026-12-02')).toBeUndefined();
  });

  it('still shows a challenge finished this week as completed', () => {
    const rows = [row({ status: 'completed', completed_at: '2026-12-01T10:00:00Z' })];
    expect(currentEnrollment(rows, 'go_getter', '2026-12-02')?.status).toBe('completed');
  });

  it('ignores a challenge the user left', () => {
    expect(currentEnrollment([row({ status: 'abandoned' })], 'go_getter', '2026-12-02')).toBeUndefined();
  });

  it('a daily challenge only counts on its own day', () => {
    const rows = [row({ period_start: '2026-12-01', start_date: '2026-12-01', end_date: '2026-12-01' })];
    expect(currentEnrollment(rows, 'go_getter', '2026-12-01')).toBe(rows[0]);
    expect(currentEnrollment(rows, 'go_getter', '2026-12-02')).toBeUndefined();
  });

  it('only matches the same challenge', () => {
    expect(currentEnrollment([row({})], 'breezy', '2026-12-02')).toBeUndefined();
  });
});

describe('localToday', () => {
  it('pads the month and day', () => {
    expect(localToday(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
