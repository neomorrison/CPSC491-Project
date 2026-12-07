# MCP Server

Connects a user's AI assistant (like Claude or ChatGPT) to the app through the Model Context
Protocol. The assistant can read the user's fitness data and suggest workout plans. Owner: Vats.

The app works fully without this. It is optional and the user has to turn it on.

## Tools

**Read tools** (need "let my assistant read my data", `profiles.ai_can_read`)

| Tool | What it returns |
|---|---|
| `get_workouts` | Logged workouts with their exercises. Optional `from` and `to` dates, otherwise the last 30 days |
| `get_goals` | Goal, planned days, preferred time, session length, experience level, today's date |
| `get_progress` | Level, total XP, current and best streak, freezes left, badges |
| `get_plan` | Workout plans with their items. Optional `weekStart`, otherwise the newest plans |
| `get_weekly_summary` | The numbers for weekly feedback: workouts, minutes and active days this week and last week, planned days done, missed and left, streak, level, goal progress, and how far along this week's plan is |

**Feedback.** `get_weekly_summary` only adds up what the user logged. The assistant writes the
feedback itself. The server also offers one prompt, `weekly_review`, that the user can pick in
their assistant app: it asks for feedback on the week first, then a suggested plan for next week,
and points to the pain and injury rules below.

**Plan tools** (need "Suggest workout plans", `profiles.ai_can_create_plans`)

| Tool | What it does |
|---|---|
| `create_workout_plan` | Saves a weekly plan as a **suggestion** |
| `update_workout_plan` | Replaces a plan it suggested before, while it is still a suggestion |

Both plan tools call the backend's `save-plan` function, which checks the permission and runs
the safety checks. The server turns its answers into messages the assistant can act on:

| save-plan answers | What the assistant is told |
|---|---|
| 200 | Saved as a suggestion. The user accepts or dismisses it in the app |
| 403 | The user hasn't turned on "Suggest workout plans". Ask them to enable it |
| 422 | Why the plan failed the safety checks, so it can fix the plan and try again |
| 404 | That plan was already accepted or dismissed. Create a new one instead |
| 429 | It suggested too many new plans this week. Update a suggested plan instead, or wait |
| 401 | The sign-in is wrong or expired |

## Pain and injuries

The plan tools carry a set of rules for when the user mentions pain or an injury
(`INJURY_RULES` and `STOP_SIGNS` in `backend/supabase/functions/_shared/mcp/register.ts`).
This is general exercise guidance and a referral to professionals. It is not medical advice.

What the assistant is told to do:

1. Ask for a fixed set of fields (where, muscle or joint, how it started, how long, pain 0 to 10,
   kind of discomfort, a pop or giving way, swelling, numbness, what they can still do, what they want).
2. Show the stop list. Any sign on it means no training guidance and a professional first. Some
   lines say emergency room or emergency services.
3. Sort the answers into one of four results:

| Result | What the user gets |
|---|---|
| A sign on the stop list | No training guidance, no plan. Urgent care, or what that sign's line says |
| Can't tell, or "not sure" on a stop sign | No training guidance, no plan. See a professional first |
| More than a sore muscle (pain 4 to 6, sharp, a little swelling, in a joint, 7 days or more, not improving after 2 days) | No weights or steps for that area. Don't load it, book an appointment. It may say which logged exercises to leave out |
| A sore muscle (pain 3 or less, no swelling, full movement, under 7 days) | A list of the user's own logged exercises with a lighter version of each, and how to get back to full |

It never says what the injury is or could be. Asked for more (healing time, medicines, taping,
stretches to fix it, scans), it says that is as far as it goes. Every reply about pain ends by
saying it is not medical advice, that it can't examine the user, that it can get this wrong
(including treating a serious injury as a minor one), and that these rules have not been reviewed
by a medical professional.

### Limits

- **The app can't enforce any of this.** The server never sees the chat. The rules are
  instructions to the user's assistant, and a different assistant may follow them differently
  or skip parts. The only thing the app checks is the text of a saved plan.
- **No medical professional has reviewed the rules.** The pain bands (0 to 3, 4 to 6, 7 and up)
  are the traffic light scale NHS physiotherapy leaflets use, and the emergency lines in the stop
  list follow the NHS pages for chest pain, back pain and head injuries. "About half" for a sore
  muscle is only an example of lighter. No source gives a number.
- **The worst case is a serious injury sorted as a sore muscle.** The rules lean toward "see a
  professional" to make that less likely. They can't rule it out.
- **The conversation is not ours.** It happens in the user's assistant, which another company
  runs under its own terms. Ascend stores nothing about the injury. The consent screen says this
  before the user allows the connection.
- **Adults only.** The consent screen asks users to connect an assistant only if they are 18 or
  older. The app does not check age.

## Rules

- There is no tool that logs workouts, gives XP, changes streaks, or deletes anything.
- Reading and creating plans are separate permissions. Each one is off until the user turns it on.
- Every query runs as the signed-in user, so the database security rules still apply.
- The read permission is checked by this server before every read tool. The plan permission
  is checked by `save-plan`.

## Two ways it runs

The tools are written once, in `backend/supabase/functions/_shared/mcp/`, and used by both.

| | Hosted (what users connect to) | Local (development and tests) |
|---|---|---|
| Where | Supabase Edge Function `mcp` | This folder, started on your computer |
| Login | OAuth: the user approves the assistant on the consent screen in our app | An app email and password in `.env` |
| Talks over | HTTP | stdio |

## Connecting an assistant (hosted)

The address is `https://<project-ref>.supabase.co/functions/v1/mcp`.

| Assistant | Where to add the address |
|---|---|
| Claude | Settings > Connectors > Add custom connector |
| Claude Code | `claude mcp add --transport http fitness <address>` |
| ChatGPT | Settings > Connectors, with developer mode on |

What happens next:

1. The assistant asks the server how to sign in, and is pointed at our Supabase project.
2. The user's browser opens the app at `/oauth/consent`. They sign in if they aren't already.
3. The consent screen shows which assistant is asking and the two permission switches. The
   user taps Allow.
4. The browser goes back to the assistant, which is now connected. It never sees the password.

The user can turn the switches off again in the app under Profile > AI connections.

Project setup this depends on (Supabase dashboard): Authentication > OAuth Server turned on
with dynamic apps allowed and the authorization path `/oauth/consent`, the Site URL set to
where the app is hosted, and JWT signing keys using an asymmetric key (ES256 or RS256).
Deploying needs Supabase CLI 2.117.0 or newer: `npx supabase functions deploy mcp`.

To check a deployed server without an assistant:

```
node ../backend/scripts/mcp-check.mjs https://<project-ref>.supabase.co/functions/v1/mcp
```

## Local setup

You need Node 20.12 or newer.

```
cd mcp-server
npm install
cp .env.example .env    # then fill in the four values
```

| Setting | What it is |
|---|---|
| `SUPABASE_URL` | The Supabase project URL |
| `SUPABASE_ANON_KEY` | The project's anon (publishable) key |
| `FITNESS_EMAIL` | The app account to sign in as |
| `FITNESS_PASSWORD` | That account's password |

This login is for development only. Real users connect to the hosted server with OAuth.

## Tests

```
npm test            # unit tests, no database needed
npm run typecheck
```

`tests/server.test.ts` runs the real MCP server in memory with a real MCP client and fake data,
so it checks what an assistant actually sees.

To test against a real local database, start local Supabase and serve the backend functions
(see `backend/README.md`), then:

```
npx tsx scripts/smoke-test.ts <API_URL> <ANON_KEY>
```

## Running the local server in an assistant app

The local server talks over stdio, so the assistant app starts it. For Claude Desktop, add this
to `claude_desktop_config.json` (use the full path to this folder):

```json
{
  "mcpServers": {
    "fitness-monitor": {
      "command": "npx",
      "args": ["tsx", "/full/path/to/CPSC491-Project/mcp-server/src/index.ts"]
    }
  }
}
```

## Files

```
backend/supabase/functions/_shared/mcp/
  register.ts       the seven tools and the weekly_review prompt: names, descriptions, inputs
  tools.ts          what each tool does. No MCP or database code, so it is easy to test
  supabase-data.ts  reads the user's data from Supabase
  data.ts           the types shared by the files above
  hosted.ts         builds the request handler for the hosted server
backend/supabase/functions/mcp/index.ts   the hosted server: OAuth check, then the shared tools

mcp-server/src/
  index.ts      starts the local server over stdio
  server.ts     the local server, using the shared tools
  supabase.ts   the local email and password login
  data.ts, tools.ts   re-export the shared files
```

Diagrams: [architecture](../docs/diagrams/1-architecture.png), [assistant creates a plan](../docs/diagrams/5-assistant-plan-sequence.png)
