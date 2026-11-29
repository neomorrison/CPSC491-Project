import { supabase } from './supabase';
import { GOAL_TYPES } from './goals';
import type { GoalType } from './goals';
export type ArchivedGoal = { id: string; type: GoalType; name: string | null; target: number; label: string };
// Archived goals are read from the base table; do not invent historical progress.
export async function fetchArchivedGoals(): Promise<ArchivedGoal[]> {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error('Please sign in again.');
  const { data, error } = await supabase.from('goals').select('id, type, name, target').eq('user_id', auth.user.id).eq('status', 'archived');
  if (error) throw error;
  return (data ?? []).map(row => ({ ...row, type: row.type as GoalType, label: GOAL_TYPES.find(item => item.type === row.type)?.label ?? row.type }));
}
