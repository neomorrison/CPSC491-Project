import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for the Supabase client. It records every update the code sends to
// workout_plans (the new values and the filters) and answers with whatever the test queued.
const fake = vi.hoisted(() => {
  type Call = { values: Record<string, unknown>; filters: string[] };
  type Answer = { data: unknown; error: { message: string } | null };

  const state = { calls: [] as Call[], answers: [] as Answer[] };

  function update(values: Record<string, unknown>) {
    const call: Call = { values, filters: [] };
    state.calls.push(call);
    const answer = state.answers.shift() ?? { data: [], error: null };
    const query = {
      eq(column: string, value: unknown) {
        call.filters.push(column + '=' + String(value));
        return query;
      },
      neq(column: string, value: unknown) {
        call.filters.push(column + '!=' + String(value));
        return query;
      },
      select() {
        return query;
      },
      // awaiting the query gives the answer, like the real client
      then(resolve: (answer: Answer) => unknown) {
        return Promise.resolve(answer).then(resolve);
      },
    };
    return query;
  }

  const supabase = {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from: (_table: string) => ({ update }),
  };

  return { state, supabase };
});

vi.mock('../src/lib/supabase', () => ({ supabase: fake.supabase }));

import { acceptPlan, dismissPlan } from '../src/lib/ai';

beforeEach(() => {
  fake.state.calls = [];
  fake.state.answers = [];
});

describe('acceptPlan', () => {
  it('makes the plan active, then archives any other active plan for that week', async () => {
    fake.state.answers = [
      { data: [{ id: 'plan-new', week_start: '2026-12-07' }], error: null },
      { data: null, error: null },
    ];

    await acceptPlan('plan-new');

    expect(fake.state.calls).toHaveLength(2);

    const [accept, archive] = fake.state.calls;
    expect(accept.values.status).toBe('active');
    expect(accept.filters).toEqual(['id=plan-new', 'user_id=user-1', 'created_by=assistant', 'status=suggested']);

    expect(archive.values.status).toBe('archived');
    // only this user's other active plans for the same week, never the one just accepted
    expect(archive.filters).toEqual(['user_id=user-1', 'week_start=2026-12-07', 'status=active', 'id!=plan-new']);
  });

  it('archives nothing when the plan was already accepted or dismissed', async () => {
    fake.state.answers = [{ data: [], error: null }];

    await expect(acceptPlan('plan-old')).rejects.toThrow('already accepted or dismissed');
    expect(fake.state.calls).toHaveLength(1);
  });

  it('still counts as accepted when archiving the older plan fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fake.state.answers = [
      { data: [{ id: 'plan-new', week_start: '2026-12-07' }], error: null },
      { data: null, error: { message: 'network down' } },
    ];

    await expect(acceptPlan('plan-new')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe('dismissPlan', () => {
  it('dismisses the suggestion and leaves other plans alone', async () => {
    fake.state.answers = [{ data: [{ id: 'plan-x', week_start: '2026-12-07' }], error: null }];

    await dismissPlan('plan-x');

    expect(fake.state.calls).toHaveLength(1);
    expect(fake.state.calls[0].values.status).toBe('dismissed');
  });
});
