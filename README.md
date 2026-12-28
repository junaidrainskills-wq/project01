# Smart Habit Tracker

A daily habit tracker built with **Next.js 16 (App Router)**, **Supabase (Auth, Postgres, RLS, Triggers)**, **Tailwind CSS v4**, **shadcn/ui**, and **Vercel**.

## Features (v1)
- Email/password authentication with `@supabase/ssr` and Next.js 16 `src/proxy.ts`
- Auto-created `public.profiles` row via Postgres trigger (`handle_new_user`)
- Full Habits CRUD: Yes/No & Numeric daily targets, Edit, Soft-Archive/Restore, Hard Delete (`ON DELETE CASCADE`)
- Daily check-ins via `UPSERT` (`UNIQUE (habit_id, log_date)`), read-only 7-day dot strip
- Current/best streaks & 3 rule-based insight cards (7-Day Completion %, Streak Watch, Best Day)
- Strict Row Level Security (RLS) on all 3 tables

## Environment Variables
Copy `.env.example` to `.env.local` (and add the same keys in Vercel Project Settings → Environment Variables):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```

## Database Migrations
Applied in order via Supabase SQL Editor / MCP (saved in `supabase/migrations/`):
1. `001_profiles_and_trigger.sql`
2. `002_habits_table.sql`
3. `003_habit_logs_table.sql`

## Local Development
```bash
npm install
npm run dev
```

## Phase 2 Ideas
- Supabase Storage (user avatar / habit covers)
- Server-side validation with Zod
- Supabase Realtime live sync across tabs
- Weekday schedules (`int[]` migration) & Google OAuth
