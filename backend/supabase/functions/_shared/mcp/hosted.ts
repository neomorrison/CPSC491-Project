// Builds the request handler for the hosted MCP server (supabase/functions/mcp).
// The MCP library and zod are passed in, so this file also runs in the Node tests.

import type { FitnessData } from "./data.ts";
import { registerFitness, SERVER_INFO } from "./register.ts";

export interface McpSdk {
  // deno-lint-ignore no-explicit-any
  createMcpHandler: (factory: () => any) => { fetch(req: Request): Promise<Response> };
  // deno-lint-ignore no-explicit-any
  McpServer: new (info: { name: string; version: string }, options?: any) => any;
}

const INSTRUCTIONS =
  "Fitness Monitor: read the signed-in user's workouts, goals, progress and plans, and suggest weekly " +
  "workout plans. Plans are saved as suggestions the user accepts or dismisses in the app. " +
  "General exercise guidance only, never medical advice. If the user mentions pain or an injury, read " +
  "the pain and injury rules in the create_workout_plan tool before you answer: they say when to give " +
  "no training guidance at all and send the user to a professional. If a tool says a permission is off, tell the " +
  "user which switch to turn on in the app (Profile > AI connections).";

// A new server for each request: edge functions keep nothing between requests.
// deno-lint-ignore no-explicit-any
export function fitnessHandler(sdk: McpSdk, z: any, data: FitnessData) {
  return sdk.createMcpHandler(() => {
    const server = new sdk.McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });
    registerFitness(server, z, data, (shape) => z.object(shape));
    return server;
  });
}
