import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import {
  buildLogsLookup,
  computeHabitStats,
  computeInsights,
  getTodayInTimezone,
  shiftIsoDate,
} from "@/lib/habits-stats";
import type { Habit, HabitLog, HabitStats } from "@/lib/types";
import { InsightCards } from "@/components/insight-cards";
import { HabitList } from "@/components/habit-list";
import { HabitAssistant } from "@/components/habit-assistant";
import { RealtimeSync } from "@/components/realtime-sync";
import FadeContent from "@/components/FadeContent";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function formatReadableDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-32 animate-pulse rounded bg-muted" />
          <div className="h-8 w-48 animate-pulse rounded-md bg-muted" />
        </div>
        <div className="h-4 w-12 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-24 animate-pulse rounded-2xl border bg-card" />
      <div className="space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl border bg-card" />
        ))}
      </div>
    </div>
  );
}

async function DashboardContent() {
  await connection();
  const supabase = await createClient();

  // Re-verify the user on the server (never trust client-only state)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // First read profile + habits in parallel (both protected by RLS)
  const [{ data: profile }, { data: habitsData, error: habitsError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("display_name, timezone")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("habits")
        .select(
          "id, user_id, title, type, target_value, unit, is_archived, created_at"
        )
        .order("created_at", { ascending: false }),
    ]);

  const timezone = profile?.timezone || "UTC";
  const todayIso = getTodayInTimezone(timezone);
  const earliestLogDate = shiftIsoDate(todayIso, -59);

  // Load last 60 days of logs for streaks, 7-day dots, and best-day insights
  const { data: logsData, error: logsError } = await supabase
    .from("habit_logs")
    .select("id, habit_id, user_id, log_date, value, updated_at")
    .gte("log_date", earliestLogDate)
    .order("log_date", { ascending: false });

  const displayName =
    profile?.display_name || user.email?.split("@")[0] || "there";
  const habits: Habit[] = (habitsData ?? []) as Habit[];
  const logs: HabitLog[] = (logsData ?? []) as HabitLog[];
  const logsLookup = buildLogsLookup(logs);

  const statsByHabit: Record<string, HabitStats> = {};
  for (const habit of habits) {
    statsByHabit[habit.id] = computeHabitStats(
      habit,
      logsLookup.get(habit.id) ?? new Map<string, number>(),
      todayIso
    );
  }

  const activeHabits = habits.filter((h) => !h.is_archived);
  const insights = computeInsights(
    activeHabits,
    logsLookup,
    statsByHabit,
    todayIso
  );

  const loadError = habitsError?.message ?? logsError?.message ?? null;
  const readableDate = formatReadableDate(todayIso);

  return (
    <div className="space-y-8">
      <FadeContent trigger="mount" duration={450} blur={4}>
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {readableDate}
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Hi, {displayName}
          </h1>
        </div>
      </FadeContent>
      <RealtimeSync userId={user.id} tables={["habits", "habit_logs"]} />

      {loadError ? (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Could not load dashboard data
            </CardTitle>
            <CardDescription className="text-destructive/90">
              {loadError}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <FadeContent trigger="scroll" duration={500} delay={0.08} blur={4} once>
            <InsightCards insights={insights} />
          </FadeContent>
          <FadeContent trigger="scroll" duration={550} delay={0.14} blur={4} once>
            <HabitList habits={habits} statsByHabit={statsByHabit} />
          </FadeContent>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader activeTab="habits" />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent />
        </Suspense>
      </main>
      <HabitAssistant />
    </div>
  );
}
