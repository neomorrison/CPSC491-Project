// Checks a deployed (or locally served) hosted MCP server without an assistant app or a login.
// It only tests the part every assistant hits first: being told where to sign in.
//
//   node scripts/mcp-check.mjs https://<project-ref>.supabase.co/functions/v1/mcp
//
// The signed-in part (the tools) needs a real assistant app, because signing in goes through
// the consent screen in a browser.

const url = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!url) {
  console.log("Usage: node scripts/mcp-check.mjs <address of the mcp function>");
  process.exit(2);
}

let passed = 0;
let failed = 0;
function check(name, ok, extra) {
  if (ok) {
    passed++;
    console.log("PASS  " + name);
  } else {
    failed++;
    console.log("FAIL  " + name + (extra === undefined ? "" : "  -> " + JSON.stringify(extra)));
  }
}

const hello = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "mcp-check", version: "0" } },
};

try {
  // 1. no token: must be refused, with a pointer to the sign-in details
  let res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify(hello),
  });
  const challenge = res.headers.get("www-authenticate") ?? "";
  check("no token: answers 401", res.status === 401, res.status);
  check("no token: says where the sign-in details are", challenge.includes("resource_metadata="), challenge);

  // 2. the sign-in details
  res = await fetch(url + "/oauth-protected-resource");
  let meta = null;
  try {
    meta = await res.json();
  } catch (_err) {
    meta = null;
  }
  check("sign-in details: answers 200 with JSON", res.status === 200 && meta !== null, res.status);
  check("sign-in details: names this server", meta?.resource === url, meta?.resource);
  const authServer = meta?.authorization_servers?.[0] ?? "";
  check("sign-in details: points at the project's auth server", authServer.endsWith("/auth/v1"), authServer);

  // 3. the auth server must have OAuth turned on
  if (authServer) {
    const origin = new URL(authServer).origin;
    res = await fetch(origin + "/.well-known/oauth-authorization-server/auth/v1");
    let oauth = null;
    try {
      oauth = await res.json();
    } catch (_err) {
      oauth = null;
    }
    check("auth server: OAuth is turned on", res.status === 200 && !!oauth?.authorization_endpoint, res.status);
    check("auth server: assistants can register themselves", !!oauth?.registration_endpoint, oauth?.registration_endpoint ?? null);
  }

  // 4. a made-up token must be refused
  res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: "Bearer not-a-real-token" },
    body: JSON.stringify(hello),
  });
  check("made-up token: answers 401", res.status === 401, res.status);
} catch (err) {
  failed++;
  console.log("FAIL  could not reach " + url + "  -> " + (err?.message ?? err));
}

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
