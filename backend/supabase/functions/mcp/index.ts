// mcp: the hosted MCP server. An AI assistant (Claude, ChatGPT...) connects to
//   https://<project-ref>.supabase.co/functions/v1/mcp
// and the user approves it on the consent screen in our app. No password is shared.
//
// How a request gets in:
// 1. withOAuthProtectedResource tells a new assistant where to sign the user in. A request
//    with no token gets a 401 that points at the project's OAuth server.
// 2. withSupabase checks the user's token and gives us a database client that acts as that
//    user, so the database security rules (RLS) apply to everything the tools read.
// 3. The tools are the shared ones in ../_shared/mcp, the same as the local server.
//
// verify_jwt is off for this function in config.toml, because step 1 has to answer
// requests that have no token yet. The token is checked here in step 2 instead.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createMcpHandler, McpServer } from "npm:@modelcontextprotocol/server@^2.0.0";
import { pipeline } from "npm:@supabase/middleware@1";
import { withOAuthProtectedResource, withSupabase } from "npm:@supabase/server@1";
import { z } from "npm:zod@^4.3.6";

import type { SavePlanAnswer } from "../_shared/mcp/data.ts";
import { fitnessHandler } from "../_shared/mcp/hosted.ts";
import { supabaseData } from "../_shared/mcp/supabase-data.ts";
import { savePlanDeps } from "../save-plan/deps.ts";
import { handleSavePlan } from "../save-plan/handler.ts";

// Runs the save-plan checks in this process, with the user's own token.
// It is the same code the save-plan function runs, so a plan gets the same permission
// check, safety checks and weekly limit whichever way it arrives.
async function savePlan(authHeader: string, body: unknown): Promise<SavePlanAnswer> {
  const response = await handleSavePlan(
    new Request("http://mcp.internal/save-plan", {
      method: "POST",
      headers: { Authorization: authHeader, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    savePlanDeps,
  );
  let parsed = null;
  try {
    parsed = await response.json();
  } catch (_err) {
    parsed = null;
  }
  return { status: response.status, body: parsed };
}

Deno.serve(
  pipeline(
    [withOAuthProtectedResource(), withSupabase({ auth: "user" })],
    (req, { supabase, userClaims }) => {
      // withSupabase only lets signed-in users through, so this is a safety net
      if (!userClaims) return new Response("Unauthorized", { status: 401 });

      const authHeader = req.headers.get("Authorization") ?? "";
      const data = supabaseData(supabase, userClaims.id, (body) => savePlan(authHeader, body));
      return fitnessHandler({ createMcpHandler, McpServer }, z, data).fetch(req);
    },
  ),
);
