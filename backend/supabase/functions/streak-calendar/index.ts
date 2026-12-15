// streak-calendar: what happened on each day of the user's streak, for the Progress calendar.
// Read only. The logic is in handler.ts; this file only connects it to the database.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { loadProfile } from "../_shared/data.ts";
import { XP } from "../_shared/gamification/xp.ts";
import { userClient, userIdFromToken } from "../_shared/supabase.ts";
import { handleStreakCalendar, type StreakCalendarDeps } from "./handler.ts";

const deps: StreakCalendarDeps = {
  getUserId: userIdFromToken,

  async loadUser(authHeader, userId) {
    // the user's own token, so the database rules (RLS) only give back their rows
    const db = userClient(authHeader);
    try {
      const profile = await loadProfile(db, userId);
      // only workouts long enough to earn XP count for the streak, the same as daily-streaks
      const { data, error } = await db
        .from("workouts")
        .select("workout_date")
        .eq("user_id", userId)
        .gte("minutes", XP.minMinutesForXp)
        .order("workout_date", { ascending: false })
        .limit(1000);
      if (error) throw new Error(error.message);
      return {
        timeZone: profile.time_zone,
        plannedDays: profile.planned_days ?? [],
        workoutDates: (data ?? []).map((row) => row.workout_date as string),
      };
    } catch (err) {
      console.error("streak-calendar could not load user: " + String(err));
      return null;
    }
  },
};

Deno.serve((req) => handleStreakCalendar(req, deps));
