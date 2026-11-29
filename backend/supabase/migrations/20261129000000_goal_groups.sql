-- One goal can have more than one target now, like "Get back in shape" with
-- 3 workouts a week AND 120 minutes a week. Each target is still its own row in goals
-- (so progress and XP work the same as before), and rows made together share a group_id.
-- Old goals have no group_id and the app shows them on their own.

alter table public.goals add column group_id uuid;
create index goals_group_idx on public.goals (group_id) where group_id is not null;

-- same view as before with group_id added at the end
create or replace view public.goal_progress with (security_invoker = true) as
with g as (
  select
    goal.*,
    date_trunc('week', (now() at time zone p.time_zone)::date)::date as this_week
  from public.goals goal
  join public.profiles p on p.id = goal.user_id
)
select
  g.id as goal_id,
  g.user_id,
  g.type,
  g.target,
  g.name,
  g.status,
  g.start_date,
  g.this_week as week_start,
  coalesce(case g.type
    when 'streak' then
      (select s.current_streak from public.streaks s where s.user_id = g.user_id)
    when 'total_workouts' then
      (select count(*) from public.workouts w
        where w.user_id = g.user_id and w.minutes >= 10 and w.workout_date >= g.start_date)
    when 'workouts_per_week' then
      (select count(*) from public.workouts w
        where w.user_id = g.user_id and w.minutes >= 10
          and w.workout_date >= greatest(g.start_date, g.this_week) and w.workout_date < g.this_week + 7)
    when 'minutes_per_week' then
      (select sum(w.minutes) from public.workouts w
        where w.user_id = g.user_id and w.minutes >= 10
          and w.workout_date >= greatest(g.start_date, g.this_week) and w.workout_date < g.this_week + 7)
    when 'active_days_per_week' then
      (select count(distinct w.workout_date) from public.workouts w
        where w.user_id = g.user_id and w.minutes >= 10
          and w.workout_date >= greatest(g.start_date, g.this_week) and w.workout_date < g.this_week + 7)
  end, 0)::int as progress,
  exists (select 1 from public.goal_completions c
           where c.user_id = g.user_id and c.goal_type = g.type and c.week_start = g.this_week) as done_this_week,
  g.group_id
from g;
