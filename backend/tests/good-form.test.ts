// Tests for the Good Form medal (squat form check)
import { describe, expect, it } from "vitest";
import { processWorkout, validateWorkout, type WorkoutContext } from "../supabase/functions/_shared/gamification/index.ts";

function ctx(overrides: Partial<WorkoutContext> = {}): WorkoutContext {
  return {
    profile: { timeZone: "America/Los_Angeles", plannedDays: [] },
    today: "2026-11-02",
    history: [],
    totalXp: 0,
    achievementDefs: [{ id: "good_form", name: "Good Form", rule: { kind: "good_form", reps: 5 }, xpReward: 50 }],
    unlockedAchievements: new Set(),
    challengeDefs: [],
    enrollments: [],
    goals: [],
    goalsDone: new Set(),
    ...overrides,
  };
}

describe("Good Form medal", () => {
  it("unlocks with 5 full depth reps", () => {
    const r = processWorkout({ type: "strength", date: "2026-11-02", minutes: 10, goodFormReps: 5 }, ctx());
    expect(r.newAchievements).toEqual(["good_form"]);
  });

  it("doesn't unlock with 4", () => {
    const r = processWorkout({ type: "strength", date: "2026-11-02", minutes: 10, goodFormReps: 4 }, ctx());
    expect(r.newAchievements).toEqual([]);
  });

  it("doesn't unlock for a normal workout without a form check", () => {
    const r = processWorkout({ type: "strength", date: "2026-11-02", minutes: 30 }, ctx());
    expect(r.newAchievements).toEqual([]);
  });
});

describe("goodFormReps validation", () => {
  const base = { type: "strength" as const, date: "2026-11-02", minutes: 10 };

  it("accepts a whole number from 0 to 200, or nothing", () => {
    expect(validateWorkout({ ...base, goodFormReps: 0 }, "2026-11-02")).toEqual([]);
    expect(validateWorkout({ ...base, goodFormReps: 12 }, "2026-11-02")).toEqual([]);
    expect(validateWorkout({ ...base, goodFormReps: null }, "2026-11-02")).toEqual([]);
    expect(validateWorkout(base, "2026-11-02")).toEqual([]);
  });

  it("refuses negative, too big or fractions", () => {
    for (const bad of [-1, 201, 2.5]) {
      expect(validateWorkout({ ...base, goodFormReps: bad }, "2026-11-02")).toContain(
        "goodFormReps must be a whole number from 0 to 200",
      );
    }
  });
});
