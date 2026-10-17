# Mighty App

A two-person study operating system: it turns your real calendar into realistic daily plans,
remembers what you actually learned (spaced repetition), and keeps two friends accountable
without a leaderboard.

- **Planner** — capacity-aware scheduler that never fills every minute or schedules over classes and breaks
- **Memory** — confidence ratings drive spaced-repetition reviews as active-recall tasks
- **Growth** — syncs classes, marks and attendance from Mesa and suggests practice for your free time
- **Duo** — shared progress and quick signals for two people
- **Telegram alerts** — daily brief, class reminders and deadline warnings (`npm run bot`)

Next.js 16 · React 19 · Tailwind 4 · Drizzle ORM + SQLite (better-sqlite3)

## Run locally

```bash
npm install
cp .env.example .env      # fill in only what you need
npx drizzle-kit push      # create the SQLite tables in ./data
npm run db:seed           # create the two profiles and 8 subjects
npm run dev               # http://localhost:3000
```

Optional: `npm run sync` (pull from Mesa) and `npm run bot` (Telegram alerts).

## Important

This app has **no login**. It is built for two people on one machine and stores everything in a
local SQLite file. Do not expose it publicly as-is: anyone with the URL could read your marks and
feedback. SQLite also cannot persist on serverless hosts such as Vercel.
