import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Clock, Flame, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-7 w-44 animate-pulse rounded-md bg-muted" />
        <div className="h-4 w-72 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <CardContent className="h-20 animate-pulse py-4" />
          </Card>
        ))}
      </div>
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <Card key={i}>
            <CardContent className="h-24 animate-pulse py-4" />
          </Card>
        ))}
      </div>
    </div>
  );
}

async function DashboardContent() {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Hi, {displayName}
          </h1>
          <p className="text-sm text-muted-foreground">
            Check off today&apos;s habits, track your streaks, and review your
            weekly momentum.
          </p>
        </div>
        <Badge variant="secondary" className="gap-1">
          <Clock className="size-3" />
          {todayIso} · {timezone}
        </Badge>
      </div>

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
          <InsightCards insights={insights} />
          <HabitList habits={habits} statsByHabit={statsByHabit} />
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Flame className="size-4" />
            </div>
            <span className="text-lg font-semibold tracking-tight">
              Smart Habit Tracker
            </span>
          </div>

          <form action={signOut}>
            <Button variant="outline" size="sm" type="submit">
              <LogOut className="mr-2 size-4" />
              Sign out
            </Button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent />
        </Suspense>
      </main>
    </div>
  );
}
