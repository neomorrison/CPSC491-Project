// The real FitnessData: reads the signed-in user's data from Supabase.
// It only reads. Saving a plan goes through the save-plan function, which does the checks.

import type { FitnessData, SavePlanAnswer } from "./data.ts";

// throws on a database error, otherwise gives back the rows
// deno-lint-ignore no-explicit-any
function check(result: { data: any; error: { message: string } | null }): any {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

// the one part of a Supabase client this file uses
// deno-lint-ignore no-explicit-any
export type Db = { from(table: string): any };

// db must be a client that acts as the user, so the database security rules (RLS) apply.
// savePlan sends a plan to the save-plan function. The two servers do that differently.
export function supabaseData(
  db: Db,
  userId: string,
  savePlan: (body: unknown) => Promise<SavePlanAnswer>,
): FitnessData {
  return {
    async getProfile() {
      return check(
        await db
          .from("profiles")
          .select(
            "display_name, goal, planned_days, preferred_time, session_minutes, experience, time_zone, ai_can_read, ai_can_create_plans",
          )
          .eq("id", userId)
          .maybeSingle(),
      );
    },

    async getWorkouts(from, to) {
      return (
        check(
          await db
            .from("workouts")
            .select(
              "workout_date, title, type, minutes, started_at, effort, notes, earned_xp, workout_exercises (name, sets, reps, seconds, weight_lb)",
            )
            .eq("user_id", userId)
            .gte("workout_date", from)
            .lte("workout_date", to)
            .order("workout_date", { ascending: false })
            .limit(500),
        ) ?? []
      );
    },

    async getProgress() {
      return check(await db.from("user_progress").select("total_xp, level").eq("user_id", userId).maybeSingle());
    },

    async getStreak() {
      return check(
        await db
          .from("streaks")
          .select("current_streak, best_streak, freezes_left, at_risk")
          .eq("user_id", userId)
          .maybeSingle(),
      );
    },

    async getBadges() {
      const rows =
        check(
          await db
            .from("user_achievements")
            .select("achievement_id, unlocked_at, achievements (name)")
            .eq("user_id", userId)
            .order("unlocked_at", { ascending: true }),
        ) ?? [];
      // deno-lint-ignore no-explicit-any
      return rows.map((r: any) => {
        // the joined row can come back as an object or a one item list
        const a = Array.isArray(r.achievements) ? r.achievements[0] : r.achievements;
        return { achievement_id: r.achievement_id, name: a?.name ?? r.achievement_id, unlocked_at: r.unlocked_at };
      });
    },

    async getGoalProgress() {
      return (
        check(
          await db
            .from("goal_progress")
            .select("goal_id, type, name, target, progress, done_this_week")
            .eq("user_id", userId)
            .eq("status", "active")
            .order("start_date"),
        ) ?? []
      );
    },

    async getPlans(weekStart) {
      let query = db
        .from("workout_plans")
        .select("id, week_start, status, created_by, note, plan_items (day, workout_type, minutes, details)")
        .eq("user_id", userId);
      if (weekStart) query = query.eq("week_start", weekStart);
      return check(await query.order("week_start", { ascending: false }).order("updated_at", { ascending: false }).limit(5)) ?? [];
    },

    savePlan,
  };
}
