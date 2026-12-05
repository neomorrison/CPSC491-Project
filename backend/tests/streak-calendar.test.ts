import { describe, expect, it } from "vitest";
import {
  handleStreakCalendar,
  type StreakCalendarDeps,
  type StreakCalendarUser,
} from "../supabase/functions/streak-calendar/handler.ts";

// 2026-11-02 is a Monday
function user(changes: Partial<StreakCalendarUser> = {}): StreakCalendarUser {
  return {
    timeZone: "America/Los_Angeles",
    plannedDays: ["mon", "wed", "fri"],
    workoutDates: ["2026-11-02", "2026-11-06"],
    ...changes,
  };
}

function makeDeps(changes: Partial<StreakCalendarDeps> = {}): StreakCalendarDeps {
  return {
    getUserId: async () => "user-1",
    loadUser: async () => user(),
    now: () => new Date("2026-11-06T20:00:00Z"), // Friday Nov 6, noon in Los Angeles
    ...changes,
  };
}

function post(body: unknown = {}, token: string | null = "Bearer abc") {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = token;
  return new Request("http://localhost/streak-calendar", { method: "POST", headers, body: JSON.stringify(body) });
}

describe("streak-calendar", () => {
  it("needs a login", async () => {
    expect((await handleStreakCalendar(post({}, null), makeDeps())).status).toBe(401);
    const badToken = makeDeps({ getUserId: async () => null });
    expect((await handleStreakCalendar(post(), badToken)).status).toBe(401);
  });

  it("only answers POST", async () => {
    const req = new Request("http://localhost/streak-calendar", { method: "GET" });
    expect((await handleStreakCalendar(req, makeDeps())).status).toBe(405);
  });

  it("gives the streak and what happened each day", async () => {
    const res = await handleStreakCalendar(post(), makeDeps());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.today).toBe("2026-11-06");
    expect(body).toMatchObject({ current: 2, freezesLeft: 0, atRisk: false, pendingMissedDay: null });
    // Mon worked out, Wed missed and saved by the freeze on Thu, Fri worked out
    expect(body.days).toEqual([
      { date: "2026-11-02", status: "workout" },
      { date: "2026-11-03", status: "rest" },
      { date: "2026-11-04", status: "frozen" },
      { date: "2026-11-05", status: "rest" },
      { date: "2026-11-06", status: "workout" },
    ]);
  });

  it("only sends back the number of days asked for", async () => {
    const body = await (await handleStreakCalendar(post({ days: 2 }), makeDeps())).json();
    expect(body.days.map((d: { date: string }) => d.date)).toEqual(["2026-11-05", "2026-11-06"]);
  });

  it("uses the user's time zone for today", async () => {
    // 03:00 UTC Saturday is still Friday evening in Los Angeles
    const deps = makeDeps({ now: () => new Date("2026-11-07T03:00:00Z") });
    expect((await (await handleStreakCalendar(post(), deps)).json()).today).toBe("2026-11-06");
  });

  it("works for a user with no workouts yet", async () => {
    const deps = makeDeps({ loadUser: async () => user({ workoutDates: [] }) });
    const body = await (await handleStreakCalendar(post(), deps)).json();
    expect(body).toMatchObject({ current: 0, best: 0, days: [] });
  });

  it("says so when the data can't be loaded", async () => {
    const deps = makeDeps({ loadUser: async () => null });
    expect((await handleStreakCalendar(post(), deps)).status).toBe(500);
  });
});
