// The seven tools and the weekly review prompt: the names, descriptions and input shapes
// the assistant sees. The tool logic is in tools.ts.
//
// No MCP library is imported here. The two servers pass in their own library and zod,
// because the hosted function runs on Deno and the local server on Node, with different
// versions. That way both servers always offer exactly the same tools.

import type { FitnessData } from "./data.ts";
import {
  createWorkoutPlan,
  getGoals,
  getPlan,
  getProgress,
  getWeeklySummary,
  getWorkouts,
  updateWorkoutPlan,
  type ToolResult,
} from "./tools.ts";

export const SERVER_INFO = { name: "fitness-monitor", version: "0.2.0" };

function reply(result: ToolResult) {
  return { content: [{ type: "text" as const, text: result.text }], isError: result.isError };
}

// one catch for every tool, so a database or network problem becomes a normal tool error
async function run(work: () => Promise<ToolResult>) {
  try {
    return reply(await work());
  } catch (err) {
    console.error("tool failed: " + String(err));
    return reply({ text: "Something went wrong reaching the fitness app. Try again later.", isError: true });
  }
}

// the same list the app and the save-plan function use
const WORKOUT_TYPES = [
  "strength",
  "cardio",
  "walking",
  "yoga",
  "pilates",
  "mobility",
  "hiking",
  "swimming",
  "climbing",
  "sports",
  "other",
] as const;

// What the assistant does when the user mentions pain or an injury.
//
// Scope, kept narrow on purpose: this is general exercise guidance and a referral to professionals.
// It never says what an injury is or could be, and it never gives training numbers for anything
// beyond a sore muscle. Everything else is "don't train on it, see a professional".
//
// Limits to be honest about:
// - The server never sees the chat, so these are instructions to the assistant, not checks the app
//   can enforce. A different assistant may follow them differently.
// - A serious injury could still be sorted as a sore muscle. The assistant says so in every reply.
// - No medical professional has reviewed these rules. The assistant says so in every reply.
// - The pain bands (0-3, 4-6, 7+) are the traffic light scale NHS physio leaflets use, and the
//   emergency lines in the stop list follow the NHS pages for chest pain, back pain and head injuries.
//   The "about half" starting weight is only an example of lighter. No source gives a number.
export const INJURY_NUMBERS = {
  mildPercent: 50, // a sore muscle: an example of "lighter", as a percent of the last logged weight
  okPain: 3, // pain above this (0 to 10) means go lighter or stop
  noBetterAfterDays: 2, // not starting to improve by now: see a professional, no training numbers
  seeSomeoneAfterDays: 7, // lasted this long: see a professional, no training numbers
};

// Shown to the user as it is. Any one of these means no training on it and a professional first.
// One list for every body part, so nothing depends on the assistant picking the right sub-list.
export const STOP_SIGNS = [
  "chest pain or pressure, trouble breathing, or feeling faint (call emergency services now)",
  "after a hit to the head or neck: being knocked out, vomiting, confusion, or a headache that won't go away (emergency room now)",
  "with back pain: numbness around your genitals or buttocks, trouble peeing, or losing control of your bladder or bowels (emergency room now)",
  "pain of 7 or more out of 10, or strong pain at rest",
  "a pop or snap when it happened",
  "clear swelling, bruising or a change in shape",
  "numbness, tingling or sudden weakness",
  "you can't put weight on it, grip with it or move it",
  "a joint that gives way, locks or catches",
  "the area is hot and red, or you have a fever",
  "you think it could be a tear or a break",
  "it started with a fall or an accident",
  "it is getting worse instead of better",
  "you aren't sure about any of the above",
];

export const INJURY_RULES = [
  "IF THE USER MENTIONS PAIN OR AN INJURY. This is general exercise guidance and a referral to",
  "professionals, never medical advice. Never tell them what the injury is or what it could be.",
  "If they say they are under 18, give no training guidance for it: tell them to talk to a parent or",
  "guardian and see a professional.",
  "",
  "ASK FIRST. Get these fields. Ask only for the ones they haven't given, all in one go, as short",
  "choices where your app can show them. \"Not sure\" is an allowed answer.",
  "- Where: the body part and side.",
  "- What it feels like it is in: a muscle, a joint, near a joint, a bone, or not sure.",
  "- How it started: at a specific moment (doing what), or it built up.",
  "- How long ago it started, and whether it is getting better, staying the same or getting worse.",
  "- Pain from 0 to 10, at rest and during the movement that hurts.",
  "- The kind of discomfort: sore or tight, tender to touch, aching, sharp, burning.",
  "- Signs something gave: a pop or snap, the joint giving way, locking or catching.",
  "- Swelling: none, a little, or clear. Any bruising or change in shape.",
  "- Numbness, tingling or weakness.",
  "- What they can do: move it fully, put weight on it, grip or use it as normal.",
  "- What they want: keep their training days, train around it, or rest.",
  "",
  "STOP LIST. Show this list, worded as it is, with your first questions and again in every reply that",
  "gives any training guidance. Put this line above it: Do not train on it at all, and see a",
  "professional before anything else, if any of these is present, even a little:",
  ...STOP_SIGNS.map((sign) => "- " + sign),
  "Under it, for the body part they named: if you have web search, add the urgent signs from an",
  "official health service page for that body part and name the page. If you can't search, say that",
  "you can only show the general list.",
  "Then say this clearly, every time: no list like this can cover every danger of a specific injury.",
  "It is never enough on its own to decide that it is safe to train. If something isn't on the list",
  "but worries them, or they want to be sure, they need a professional.",
  "",
  "THEN USE THE FIRST RULE THAT FITS:",
  "1. Any sign on the stop list, except the last one. Give no training guidance for it and do not",
  "   create or update a plan. Tell them to go to urgent care, or to do what the sign's own line says",
  "   (emergency room, or call emergency services). Say you can't help further with this.",
  "2. You can't tell how serious it is, the answers conflict, or they answered \"not sure\" to anything on",
  "   the stop list. Give no training guidance for it and do not create or update a plan. Tell them to",
  "   see a professional first.",
  "3. More than a sore muscle: pain of 4 to 6, sharp pain or pain during the movement, a little",
  "   swelling, they can't move it fully, it feels like it is in or near a joint or a bone, it has",
  "   lasted " +
    INJURY_NUMBERS.seeSomeoneAfterDays +
    " days or more, it hasn't started to improve after " +
    INJURY_NUMBERS.noBetterAfterDays +
    " days, or it keeps coming back. Give no",
  "   weights, reps or steps for that area. Tell them not to load it until a professional has looked at",
  "   it, and to book an appointment. You may call get_workouts and say which of their logged exercises",
  "   load that area (leave those out) and which don't (those stay as they are).",
  "4. A sore muscle: it feels like it is in a muscle, sore, tight or stiff, pain of " +
    INJURY_NUMBERS.okPain +
    " or less, no",
  "   swelling, full movement, under " +
    INJURY_NUMBERS.seeSomeoneAfterDays +
    " days.",
  "",
  "WHAT TO GIVE FOR 4. Not a day by day schedule, and no rest days they didn't ask for, unless they",
  "choose rest. Call get_workouts (ask for the last 90 days). Answer in this order:",
  "a. Say back what you understood, so they can correct it: where it is, the pain number, how long it has",
  "   lasted, how it happened, and what they want (for example to keep their training days).",
  "b. Say plainly that you can't tell them what the injury is or what it could be. What you can do is use",
  "   their answers to choose between training lighter, seeing a professional first, and urgent care.",
  "   Finding out what it is takes a professional who can examine it.",
  "c. Say that resting that area is always a fine choice, and that a professional can tell them whether",
  "   rest or lighter training is better for this.",
  "d. Their logged exercises that load the sore area: one line each with what they last logged and a",
  "   lighter version, for example about " +
    INJURY_NUMBERS.mildPercent +
    "% of that weight, or fewer reps, a shorter range of motion, or a",
  "   swap for an exercise that doesn't load the area. Say that the number is only an example of lighter.",
  "e. Their logged exercises that don't load it: say they stay as they are.",
  "f. Other common exercises that use the sore area even a little, which they have not logged: names",
  "   only, as ones to be careful with. Then say clearly: only exercises logged in an Ascend workout get",
  "   a lighter version here, because there is no logged weight to work from for the others.",
  "g. Getting back to full: raise it a little at a time, only after a session where the pain stayed at " +
    INJURY_NUMBERS.okPain +
    " or",
  "   less and wasn't worse the next day. Go back to the lighter version if it was.",
  "h. Tell them to go lighter or stop if the pain goes above " +
    INJURY_NUMBERS.okPain +
    ", climbs from set to set, doesn't settle",
  "   within an hour, or is worse the next day. Say \"stop if it hurts\". Say they should see a doctor if",
  "   it isn't better in a week.",
  "i. End with: if the pain level or the kind of discomfort changes, or anything comes up that they",
  "   didn't mention here, they should tell this chat so this can be redone, or go straight to a",
  "   professional.",
  "",
  "WHERE IT STOPS. If they ask for more than this (what it is or could be, how long it will take to",
  "heal, medicines, taping or bracing, stretches or exercises to fix it, whether they need a scan), say",
  "that this is as far as you can go and that they need a professional for that. Do not answer it from",
  "your own knowledge or from a web search.",
  "ALWAYS. End every reply about pain or an injury, whatever rule applied, with these four points in",
  "your own words: this is general exercise guidance and not medical advice; you can't examine them;",
  "you can get this wrong, including treating a serious injury as a minor one; and these rules have not",
  "been reviewed by a medical professional, so for anything more exact, or if they are unsure, they",
  "should see one.",
  "Only save a weekly plan with this tool if the user asks for a schedule or a plan in the app (a weekly",
  "review counts as asking), and never under rule 1 or 2. Under rule 3 the plan leaves out the exercises",
  "that load that area. Put any lighter weights in details and \"stop if it hurts\" in the note.",
  "In the plan text write \"doctor\" or \"professional\": the app rejects medical wording such as treatment,",
  "therapy, rehab, diagnosis or medication.",
].join("\n");

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const SUGGEST = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

// Registers the seven tools and the weekly review prompt on an MCP server.
// - server: an McpServer from either MCP library version
// - z: the zod that goes with that library (it builds the input checks)
// - schema: how that library wants an input shape wrapped. The newer library takes z.object.
// deno-lint-ignore no-explicit-any
export function registerFitness(server: any, z: any, data: FitnessData, schema: (shape: any) => any = (shape) => shape): void {
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");

  const planShape = {
    weekStart: date.describe("The Monday the plan starts on, YYYY-MM-DD. This week or one of the next 4 weeks."),
    note: z
      .string()
      .max(500)
      .optional()
      .describe(
        "A short explanation of the plan for the user. No medical advice. If the plan is lighter because of " +
          'soreness or pain, say so and add "stop if it hurts".',
      ),
    items: z
      .array(
        z.object({
          day: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]),
          workoutType: z.enum(WORKOUT_TYPES),
          minutes: z.number().int().describe("Session length, 10 to 120 minutes"),
          details: z.string().max(300).optional().describe("What to do in the session"),
        }),
      )
      .describe("One item per workout day, at most one per day. Leave at least one rest day."),
  };

  server.registerTool(
    "get_workouts",
    {
      title: "Get workouts",
      description:
        "Read the user's logged workouts with their exercises. Optional from and to dates (YYYY-MM-DD). " +
        "Without dates it returns the last 30 days.",
      inputSchema: schema({ from: date.optional(), to: date.optional() }),
      annotations: READ_ONLY,
    },
    // deno-lint-ignore no-explicit-any
    (args: any) => run(() => getWorkouts(data, args)),
  );

  server.registerTool(
    "get_goals",
    {
      title: "Get goals",
      description:
        "Read the user's fitness goal, planned workout days, preferred time, usual session length, " +
        "experience level, and today's date in their time zone.",
      annotations: READ_ONLY,
    },
    () => run(() => getGoals(data)),
  );

  server.registerTool(
    "get_progress",
    {
      title: "Get progress",
      description: "Read the user's level, total XP, current and best streak, streak freezes left, and badges.",
      annotations: READ_ONLY,
    },
    () => run(() => getProgress(data)),
  );

  server.registerTool(
    "get_weekly_summary",
    {
      title: "Get weekly summary",
      description:
        "Read the numbers for feedback on the user's week: workouts, minutes and active days this week and " +
        "last week, which planned days were done, missed or still to come, streak, level, goal progress, and " +
        "how far along this week's plan is. Use it before giving feedback or suggesting next week's plan.",
      annotations: READ_ONLY,
    },
    () => run(() => getWeeklySummary(data)),
  );

  server.registerTool(
    "get_plan",
    {
      title: "Get workout plans",
      description:
        "Read the user's workout plans with their items. Optional weekStart (a Monday, YYYY-MM-DD). " +
        "Without it, returns the newest plans. A plan's status is suggested, active, archived, or dismissed.",
      inputSchema: schema({ weekStart: date.optional() }),
      annotations: READ_ONLY,
    },
    // deno-lint-ignore no-explicit-any
    (args: any) => run(() => getPlan(data, args)),
  );

  server.registerTool(
    "create_workout_plan",
    {
      title: "Suggest a workout plan",
      description:
        "Save a weekly workout plan as a suggestion. It does not become active: the user accepts or " +
        "dismisses it in the app. General exercise guidance only, never medical advice. " +
        "The app rejects unsafe plans and says why, so you can fix the plan and try again.\n\n" +
        INJURY_RULES,
      inputSchema: schema(planShape),
      annotations: SUGGEST,
    },
    // deno-lint-ignore no-explicit-any
    (args: any) => run(() => createWorkoutPlan(data, args)),
  );

  server.registerTool(
    "update_workout_plan",
    {
      title: "Change a suggested workout plan",
      description:
        "Replace a plan you suggested before, while it is still a suggestion. Send the whole plan again " +
        "with its planId. If the user already accepted or dismissed it, create a new plan instead. " +
        "The pain and injury rules in create_workout_plan apply here too.",
      inputSchema: schema({
        planId: z.string().uuid().describe("The planId that create_workout_plan returned"),
        ...planShape,
      }),
      annotations: SUGGEST,
    },
    // deno-lint-ignore no-explicit-any
    (args: any) => run(() => updateWorkoutPlan(data, args)),
  );

  // A ready-made request the user can pick in their assistant app: feedback on the week,
  // then a plan for next week. It only tells the assistant how to use the tools above.
  server.registerPrompt(
    "weekly_review",
    {
      title: "Weekly review",
      description: "Feedback on this week's workouts, then a suggested plan for next week.",
    },
    () => ({
      messages: [{ role: "user" as const, content: { type: "text" as const, text: WEEKLY_REVIEW } }],
    }),
  );

}

const WEEKLY_REVIEW = [
  "Give me feedback on my week of workouts, then suggest a plan for next week.",
  "",
  "1. Call get_weekly_summary and get_goals. Call get_workouts if you need the details of a workout.",
  "2. Feedback first, in a few short sentences: what I did (use the real numbers), how it compares with",
  "   last week and with my planned days, and how my goals and streak are going. Say what went well before",
  "   what to change. If the week isn't over, say so and don't count the days still to come as missed.",
  "3. Then suggest next week's plan with create_workout_plan. Base it on what I actually did, not on an ideal",
  "   week: if I missed days, make it easier before making it harder. Put a one or two sentence reason in the note.",
  "4. General exercise guidance only. No medical advice, diagnoses, or injury treatment. If I mention pain or",
  "   an injury, follow the pain and injury rules in create_workout_plan. When in doubt, tell me to see a",
  "   professional and don't suggest a plan.",
  "5. If a tool says I haven't turned a permission on, tell me which switch to turn on in the app and stop.",
].join("\n");
