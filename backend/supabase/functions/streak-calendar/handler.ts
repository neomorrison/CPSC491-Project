// The logic for streak-calendar, kept apart from the Deno setup in index.ts so the
// tests can run it with fake database calls.
//
// The app calls it with the user's login token:
//   supabase.functions.invoke("streak-calendar", { body: { days: 35 } })
// It doesn't save anything. It rebuilds the streak from the workout history with the same
// rules as log-workout and the daily check, and says what happened on each day.
//
// What it answers:
//   200 { today, current, best, freezesLeft, atRisk, pendingMissedDay, days: [{ date, status }] }
//       days covers the last `days` days (default 35, max 366), oldest first, and starts at the
//       first workout if that's later. status is one of the StreakDayStatus values in streaks.ts.
//   401 not signed in

import { addDays, todayIn, type Weekday } from "../_shared/gamification/dates.ts";
import { computeStreak, streakDays } from "../_shared/gamification/streaks.ts";
import { bearerToken, errorResponse, json, preflight, readJson } from "../_shared/http.ts";

export const DEFAULT_DAYS = 35;
export const MAX_DAYS = 366;

export interface StreakCalendarUser {
  timeZone: string;
  plannedDays: Weekday[];
  workoutDates: string[];
}

export interface StreakCalendarDeps {
  // the signed-in user's id, or null if the token is missing or bad
  getUserId(authHeader: string): Promise<string | null>;
  // reads the user's profile and workout dates with their own token, or null if that fails
  loadUser(authHeader: string, userId: string): Promise<StreakCalendarUser | null>;
  now?: () => Date;
}

export async function handleStreakCalendar(req: Request, deps: StreakCalendarDeps): Promise<Response> {
  const stop = preflight(req);
  if (stop) return stop;

  const authHeader = bearerToken(req);
  if (!authHeader) {
    return errorResponse(401, "not signed in");
  }
  const userId = await deps.getUserId(authHeader);
  if (!userId) {
    return errorResponse(401, "not signed in");
  }

  const user = await deps.loadUser(authHeader, userId);
  if (!user) {
    return errorResponse(500, "could not load your data");
  }

  const body = (await readJson(req)) as { days?: unknown } | null;
  let days = DEFAULT_DAYS;
  if (body && typeof body.days === "number" && Number.isInteger(body.days)) {
    days = Math.min(MAX_DAYS, Math.max(1, body.days));
  }

  const now = deps.now ? deps.now() : new Date();
  const today = todayIn(user.timeZone, now);
  const input = { workoutDates: user.workoutDates, plannedDays: user.plannedDays, today: today };
  const firstDay = addDays(today, -(days - 1));

  return json(200, {
    today: today,
    ...computeStreak(input),
    days: streakDays(input).filter((d) => d.date >= firstDay),
  });
}
