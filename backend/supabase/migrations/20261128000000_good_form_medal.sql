-- Good Form medal for the squat form check.
-- The app sends goodFormReps (full depth reps from the video) with the workout and the
-- engine checks it right then, so there's no new column. Rule kind is in achievements.ts.

insert into public.achievements (id, name, description, category, rule, xp_reward) values
  ('good_form', 'Good Form', 'Hit 5 full depth squats in one set (form check)', 'medal', '{"kind":"good_form","reps":5}', 50)
on conflict (id) do update set
  name = excluded.name, description = excluded.description, category = excluded.category,
  rule = excluded.rule, xp_reward = excluded.xp_reward;
