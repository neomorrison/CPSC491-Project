// save-plan: saves a workout plan suggested by the user's AI assistant.
// The MCP server calls this with the user's own login token:
//   supabase.functions.invoke("save-plan", { body: { weekStart, note, items, planId? } })
// The checks and responses are in handler.ts, the database calls in deps.ts.
// This file only starts the function.

import { savePlanDeps } from "./deps.ts";
import { handleSavePlan } from "./handler.ts";

Deno.serve((req) => handleSavePlan(req, savePlanDeps));
