// Local login for development and tests: signs in to Supabase as one user and reads their data.
// Real users connect to the hosted server with OAuth instead (backend/supabase/functions/mcp),
// and never put a password in a file.
//
// Here the server signs in with an app email and password from the .env file. That means:
// - every query runs as that user, so the database security rules (RLS) still apply
// - there is no service role key anywhere in this project
// - the assistant never sees the password, only what the tools return

import { createClient, FunctionsHttpError } from "@supabase/supabase-js";
import type { FitnessData, SavePlanAnswer } from "./data.ts";
import { supabaseData } from "../../backend/supabase/functions/_shared/mcp/supabase-data.ts";

export interface Settings {
  url: string;
  anonKey: string;
  email: string;
  password: string;
}

// reads the settings, or throws an error that says exactly what is missing
export function readSettings(env: Record<string, string | undefined>): Settings {
  const missing: string[] = [];
  for (const name of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "FITNESS_EMAIL", "FITNESS_PASSWORD"]) {
    if (!env[name]) missing.push(name);
  }
  if (missing.length > 0) {
    throw new Error("Missing settings: " + missing.join(", ") + ". Copy .env.example to .env and fill it in.");
  }
  return {
    url: env.SUPABASE_URL!,
    anonKey: env.SUPABASE_ANON_KEY!,
    email: env.FITNESS_EMAIL!,
    password: env.FITNESS_PASSWORD!,
  };
}

// signs in and returns a FitnessData for that user
export async function connect(settings: Settings): Promise<FitnessData> {
  const db = createClient(settings.url, settings.anonKey, {
    // keep the session in memory only. supabase-js refreshes the token by itself.
    auth: { persistSession: false, autoRefreshToken: true },
  });

  const { data, error } = await db.auth.signInWithPassword({ email: settings.email, password: settings.password });
  if (error || !data.user) {
    throw new Error("Could not sign in to the fitness app: " + (error?.message ?? "no user returned"));
  }
  return supabaseData(db, data.user.id, async (body): Promise<SavePlanAnswer> => {
    const { data: saved, error: failed } = await db.functions.invoke("save-plan", { body: body as Record<string, unknown> });
    if (!failed) return { status: 200, body: saved };

    // a 4xx or 5xx answer comes back as FunctionsHttpError with the real response inside
    if (failed instanceof FunctionsHttpError) {
      const response = failed.context as Response;
      let parsed = null;
      try {
        parsed = await response.json();
      } catch (_err) {
        parsed = null;
      }
      return { status: response.status, body: parsed };
    }
    throw failed;
  });
}
