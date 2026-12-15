# Ascend (Personal Fitness Monitor)

![tests](https://github.com/neomorrison/CPSC491-Project/actions/workflows/tests.yml/badge.svg)

### [Live Demo Link](https://neomorrison.github.io/CPSC491-Project/) ###
### Demo login ###
testuser@gmail.com
testuserpassword

Our CPSC 491 capstone project.

Team: Gala Ferdaous, Stav Sendrovitz, Jocelyn Mendoza, Neo Morrison

## What the app is

It's a fitness app for people who have a hard time sticking with working out, like college students, beginners, or people with busy schedules. Most fitness apps just track numbers and people get bored and quit after a few weeks. Ascend makes it feel more like a game so people want to keep coming back.

You log your workouts and set goals, and you get XP for doing it. XP levels you up, working out consistently builds a streak, and there are medals and challenges to unlock. Your profile frame and look change as you level up.

There's also an optional AI part. You can connect your own AI assistant (Claude, ChatGPT, etc.) through our MCP server. If you turn it on, it can read your workouts and progress, give you feedback on your week, and suggest a weekly plan that you accept or dismiss in the app.

## What works right now

- Sign up, log in, log out, password reset, a short first-time setup, delete account
- Logging workouts (11 workout types, exercises with sets/reps/weight, outdoor workouts), editing and deleting them
- XP and levels, worked out on the backend so they can't be faked from the app
- Streaks with a grace day, so missing one day doesn't reset you
- A summary after every workout that shows where the XP came from, and a level up screen
- Progress charts for workouts, minutes and XP over time, plus a streak calendar
- Medals that unlock automatically, and challenges you join (harder ones unlock at higher levels)
- Goals: workouts, minutes or active days per week, a streak target, or total workouts
- Weekly plan from the AI assistant shows up as Today's Workout on Home
- Profile customization: avatars, frames and themes that unlock with levels
- Home cards you can hide and reorder
- Form check: squats from a recorded video, push-ups live with the camera
- MCP server so an AI assistant can read your data (only if you allow it) and suggest plans

## Tech stack

- **App:** React Native with Expo (runs on iPhone, Android and web)
- **Backend:** Supabase (Postgres database, logins, and edge functions in TypeScript)
- **AI:** MCP server in TypeScript that any MCP assistant app can connect to
- **Design:** Figma
- **Tests:** Vitest, run by GitHub Actions on every pull request

## How the repo is set up

```
app/           the React Native app (screens in src/screens, database calls in src/lib)
backend/       Supabase migrations, edge functions, and the XP/streak/medal rules
mcp-server/    the AI assistant connection
docs/          diagrams (architecture, ER diagram, sequence diagrams) and the app flow page
```

The proposal lives in Google Docs: [Project Proposal](https://docs.google.com/document/d/1HJXOKV5scL9rVFRxq19RkPYZJ-W7PXG-8-Yb3blXhkk/edit).

## Running it

**App**

```
cd app
npm install
npm run web        # or: npx expo start, then scan the QR code with Expo Go
```

The app needs `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `app/.env`. Ask Neo for the values.

**Backend tests**

```
cd backend
npm install
npm test
```

`backend/README.md` explains running Supabase locally and deploying the functions.

**MCP server**

See `mcp-server/README.md` for setup and how to connect an assistant app.

## Who did what

- **Gala:** UI/UX design, Figma screens, colors and components, the medals and level rewards, Home/ Home Customization, Navigation Bar, Profile, Sign up/ Sign in, Challenges, Medals/Achievements, Appearance, Settings, AI connection, Goals and Weekly Plan screens. 
- **Jocelyn:** workout logging, workout history and progress screens, workout editing and deletion, exercise management, XP display and reward adjustment integration, progress visualizations, UI and navigation fixes, and functional and regression testing.
- **Stav:** MCP server (local and hosted, with Supabase sign-in and the consent screen), AI weekly plans and feedback, plan safety and injury rules with test cases, AI Connections functions, live push-up form check
- **Neo:** database and logins, the XP/level/streak/medal/goal engine, edge functions, connecting the screens to the database, CI and deploys

## How we work

- Every task gets a GitHub Issue with someone's name on it
- Work on your own branch and open a pull request, someone else reviews it before it gets merged
- Tests and type checks run on every pull request
- If you change something other people depend on (like the database), give everyone a heads up first
