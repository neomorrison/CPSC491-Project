-- Store the user's recurring workout label for each weekday.
alter table public.profiles
  add column weekly_workout_labels jsonb not null default '{}'::jsonb
  check (jsonb_typeof(weekly_workout_labels) = 'object');

-- Let signed-in users update this field on their own profile.
grant update (weekly_workout_labels) on public.profiles to authenticated;