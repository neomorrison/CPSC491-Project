// The local version of the MCP server (stdio), for development and tests.
// The tools themselves are registered by the shared code in the backend, so this server
// and the hosted one (backend/supabase/functions/mcp) always offer the same tools.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FitnessData } from "./data.ts";
import { registerFitness, SERVER_INFO } from "../../backend/supabase/functions/_shared/mcp/register.ts";

export function createServer(data: FitnessData): McpServer {
  const server = new McpServer(SERVER_INFO);
  registerFitness(server, z, data);
  return server;
}
