// The hosted MCP server (supabase/functions/mcp), run here without Supabase or a network:
// the same handler the function builds, given a fake database, and called with real
// MCP requests the way an assistant app sends them.

import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { FitnessData, SavePlanAnswer } from "../supabase/functions/_shared/mcp/data.ts";
import { fitnessHandler } from "../supabase/functions/_shared/mcp/hosted.ts";

const PLAN_ID = "11111111-2222-4333-8444-555555555555";

function fakeData(changes: Partial<FitnessData> = {}) {
  const saved: unknown[] = [];
  const data: FitnessData = {
    getProfile: async () => ({
      display_name: "Sam",
      goal: "get_stronger",
      planned_days: ["mon", "wed", "fri"],
      preferred_time: "evening",
      session_minutes: 45,
      experience: "beginner",
      time_zone: "America/Los_Angeles",
      ai_can_read: true,
      ai_can_create_plans: true,
    }),
    getWorkouts: async () => [
      { workout_date: "2026-11-02", title: "Leg day", type: "strength", minutes: 40, started_at: null, effort: "moderate", notes: null, earned_xp: true, workout_exercises: [] },
    ],
    getProgress: async () => ({ total_xp: 320, level: 3 }),
    getStreak: async () => ({ current_streak: 4, best_streak: 9, freezes_left: 1, at_risk: false }),
    getBadges: async () => [],
    getGoalProgress: async () => [],
    getPlans: async () => [],
    savePlan: async (body): Promise<SavePlanAnswer> => {
      saved.push(body);
      return { status: 200, body: { planId: PLAN_ID, status: "suggested" } };
    },
    ...changes,
  };
  return { data, saved };
}

// sends one MCP request and gives back the answer, the way an assistant app would
async function ask(data: FitnessData, method: string, params: unknown = {}) {
  const handler = fitnessHandler({ createMcpHandler, McpServer }, z, data);
  const response = await handler.fetch(
    new Request("https://example.supabase.co/functions/v1/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const text = await response.text();
  // the answer comes as one server-sent event: a "data: {...}" line
  const line = text.split("\n").find((l) => l.startsWith("data: "));
  const message = JSON.parse(line ? line.slice(6) : text);
  return { status: response.status, result: message.result, error: message.error };
}

const call = (data: FitnessData, name: string, args: unknown = {}) => ask(data, "tools/call", { name, arguments: args });
const textOf = (answer: { result: { content: { text: string }[] } }) => answer.result.content[0].text;

describe("hosted MCP server", () => {
  it("answers the opening handshake with its name and instructions", async () => {
    const answer = await ask(fakeData().data, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    expect(answer.status).toBe(200);
    expect(answer.result.serverInfo.name).toBe("fitness-monitor");
    expect(answer.result.instructions).toMatch(/never medical advice/);
  });

  it("offers the same seven tools as the local server", async () => {
    const answer = await ask(fakeData().data, "tools/list");
    const names = answer.result.tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual([
      "create_workout_plan",
      "get_goals",
      "get_plan",
      "get_progress",
      "get_weekly_summary",
      "get_workouts",
      "update_workout_plan",
    ]);
  });

  it("marks the read tools read-only and describes the plan inputs", async () => {
    const tools: { name: string; annotations: { readOnlyHint: boolean }; inputSchema: any }[] = (
      await ask(fakeData().data, "tools/list")
    ).result.tools;
    for (const tool of tools) {
      expect(tool.annotations.readOnlyHint).toBe(tool.name.startsWith("get_"));
    }
    const create = tools.find((t) => t.name === "create_workout_plan")!;
    expect(create.inputSchema.required).toEqual(["weekStart", "items"]);
    expect(create.inputSchema.properties.items.items.properties.workoutType.enum).toContain("hiking");
  });

  it("has no tool that logs workouts, gives XP, changes streaks or deletes", async () => {
    const tools: { name: string }[] = (await ask(fakeData().data, "tools/list")).result.tools;
    for (const tool of tools) expect(tool.name).not.toMatch(/log|delete|remove|xp|streak/);
  });

  it("reads workouts for the signed-in user", async () => {
    const answer = await call(fakeData().data, "get_workouts", {});
    expect(answer.result.isError).toBeFalsy();
    expect(JSON.parse(textOf(answer)).workouts[0].title).toBe("Leg day");
  });

  it("refuses to read while the user's read switch is off", async () => {
    const { data } = fakeData();
    const profile = await data.getProfile();
    const off = fakeData({ getProfile: async () => ({ ...profile!, ai_can_read: false }) }).data;
    for (const name of ["get_workouts", "get_goals", "get_progress", "get_weekly_summary", "get_plan"]) {
      const answer = await call(off, name, {});
      expect(answer.result.isError).toBe(true);
      expect(textOf(answer)).toMatch(/has not allowed AI assistants to read/);
    }
  });

  it("answers get_weekly_summary", async () => {
    const answer = await call(fakeData().data, "get_weekly_summary", {});
    expect(answer.result.isError).toBeFalsy();
    expect(JSON.parse(textOf(answer)).streak.current).toBe(4);
  });

  it("sends a new plan to save-plan and reports it saved as a suggestion", async () => {
    const { data, saved } = fakeData();
    const plan = { weekStart: "2026-11-09", items: [{ day: "sat", workoutType: "hiking", minutes: 60 }] };
    const answer = await call(data, "create_workout_plan", plan);
    expect(answer.result.isError).toBeFalsy();
    expect(saved).toEqual([plan]);
    expect(JSON.parse(textOf(answer)).planId).toBe(PLAN_ID);
  });

  it("passes back why save-plan refused a plan", async () => {
    const refused = fakeData({
      savePlan: async () => ({ status: 422, body: { error: "This plan isn't safe to save.", details: ["too many sessions for a beginner"] } }),
    }).data;
    const answer = await call(refused, "create_workout_plan", {
      weekStart: "2026-11-09",
      items: [{ day: "mon", workoutType: "cardio", minutes: 30 }],
    });
    expect(answer.result.isError).toBe(true);
    expect(textOf(answer)).toMatch(/too many sessions for a beginner/);
  });

  it("rejects a badly shaped plan before it reaches save-plan", async () => {
    const { data, saved } = fakeData();
    const answer = await call(data, "create_workout_plan", {
      weekStart: "next monday",
      items: [{ day: "mon", workoutType: "skydiving", minutes: 30 }],
    });
    expect(answer.result.isError).toBe(true);
    expect(saved).toEqual([]);
  });

  it("needs a real plan id to update a plan", async () => {
    const { data, saved } = fakeData();
    const items = [{ day: "mon", workoutType: "cardio", minutes: 30 }];
    const bad = await call(data, "update_workout_plan", { planId: "abc", weekStart: "2026-11-09", items });
    expect(bad.result.isError).toBe(true);

    const good = await call(data, "update_workout_plan", { planId: PLAN_ID, weekStart: "2026-11-09", items });
    expect(good.result.isError).toBeFalsy();
    expect(saved).toEqual([{ planId: PLAN_ID, weekStart: "2026-11-09", items }]);
  });

  it("turns a database failure into a plain tool error without leaking details", async () => {
    const broken = fakeData({
      getWorkouts: async () => {
        throw new Error("connection refused: secret-host-name");
      },
    }).data;
    const answer = await call(broken, "get_workouts", {});
    expect(answer.result.isError).toBe(true);
    expect(textOf(answer)).not.toMatch(/secret-host-name/);
  });

  it("offers the weekly review prompt", async () => {
    const list = await ask(fakeData().data, "prompts/list");
    expect(list.result.prompts.map((p: { name: string }) => p.name)).toEqual(["weekly_review"]);
    const prompt = await ask(fakeData().data, "prompts/get", { name: "weekly_review" });
    expect(prompt.result.messages[0].content.text).toMatch(/No medical advice/);
  });
});
