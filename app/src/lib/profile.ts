import { supabase } from './supabase';
import type { AiSettings } from './ai';

export type ProfileChanges = {
  displayName: string;
  experience: string;
  plannedDays: string[];
};

export type ProfileData = ProfileChanges & {
  theme: string;
  onboarded: boolean; // finished setup, or saved their profile once
};

type ProfileRow = {
  display_name: string;
  experience: string | null;
  planned_days: string[];
  theme: string;
  onboarded_at: string | null;
  time_zone: string;
};

const PROFILE_COLUMNS = 'display_name, experience, planned_days, theme, onboarded_at, time_zone';

function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';
}

function toScreenProfile(row: ProfileRow): ProfileData {
  const experience =
    row.experience === 'beginner' ? 'Beginner' :
    row.experience === 'some' ? 'Intermediate' :
    row.experience === 'experienced' ? 'Advanced' :
    '';

  return {
    displayName: row.display_name,
    experience,
    plannedDays: row.planned_days,
    theme: row.theme,
    onboarded: row.onboarded_at !== null,
 };
}

export async function signedInUserId() {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!data.user) throw new Error('Please sign in again.');

  return data.user.id;
}

export async function fetchProfile(): Promise<ProfileData> {
  const userId = await signedInUserId();

  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .single();

  if (error) throw error;

  // The backend decides what "today" is from this, so keep it the same as the phone's, even for
  // someone who skipped setup. The profile still loads if this can't be saved.
  const timeZone = deviceTimeZone();
  if (data.time_zone !== timeZone) {
    const { error: zoneError } = await supabase
      .from('profiles')
      .update({ time_zone: timeZone })
      .eq('id', userId);

    if (zoneError) console.warn('Could not save the time zone', zoneError);
  }

  return toScreenProfile(data);
}

// Used to keep the first time setup away from accounts that were already in use.
// If it can't be checked, it counts as yes: skipping the setup is the safe side.
export async function hasWorkouts(): Promise<boolean> {
  const userId = await signedInUserId();

  const { data, error } = await supabase
    .from('workouts')
    .select('id')
    .eq('user_id', userId)
    .limit(1);

  if (error) {
    console.warn('Could not check for workouts', error);
    return true;
  }

  return data.length > 0;
}

export async function updateProfile(
  changes: ProfileChanges
): Promise<ProfileData> {
  const userId = await signedInUserId();
  const name = changes.displayName.trim();

  if (!name || name.length > 60) {
    throw new Error('Display name must contain 1–60 characters.');
  }

  const experience =
    changes.experience === 'Beginner' ? 'beginner' :
    changes.experience === 'Intermediate' ? 'some' :
    changes.experience === 'Advanced' ? 'experienced' :
    null;

  if (!experience) {
    throw new Error('Choose an experience level.');
  }

  const answers = {
    display_name: name,
    experience,
    planned_days: [...new Set(changes.plannedDays)],
  };

  // The first time someone saves their profile counts as finishing onboarding: the database
  // gives the 25 XP onboarding bonus once. It's one update, so it can't be saved halfway.
  const first = await supabase
    .from('profiles')
    .update({
      ...answers,
      onboarded_at: new Date().toISOString(),
      time_zone: deviceTimeZone(),
    })
    .eq('id', userId)
    .is('onboarded_at', null)
    .select(PROFILE_COLUMNS)
    .maybeSingle();

  if (first.error) throw first.error;
  if (first.data) return toScreenProfile(first.data);

  // nothing matched, so they finished onboarding before
  const { data, error } = await supabase
    .from('profiles')
    .update(answers)
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single();

  if (error) throw error;

  return toScreenProfile(data);
}

// The subtitle of the AI connections row. Supabase can list the assistants the user approved,
// but that misses ones run locally with a password and keeps ones already removed on the
// assistant's side. What the user allows is always right, so the row shows that.
export function aiAccessLabel({ canRead, canMakePlans }: AiSettings): string {
  if (canRead && canMakePlans) return 'Can read your data and suggest plans';
  if (canRead) return 'Can read your data';
  if (canMakePlans) return 'Can suggest plans';
  return 'Off';
}
