import { Flame } from "lucide-react";
import type { InsightsSummary } from "@/lib/types";

type InsightCardsProps = {
  insights: InsightsSummary;
};

export function InsightCards({ insights }: InsightCardsProps) {
  const todayPct =
    insights.todayTotal > 0
      ? Math.round((insights.todayCompleted / insights.todayTotal) * 100)
      : 0;

  return (
    <section
      aria-label="Habit summary"
      className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs"
    >
      <div className="grid divide-y divide-border/70 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-muted-foreground">
            7-day rate
          </p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-heading text-2xl font-semibold tracking-tight tabular-nums">
              {insights.weeklyPercent}%
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {insights.todayCompleted}/{insights.todayTotal} today
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
              style={{ width: `${todayPct}%` }}
            />
          </div>
        </div>

        <div
          className={`p-5 ${
            insights.streakAtRisk ? "bg-amber-500/[0.06]" : ""
          }`}
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            {insights.streakAtRisk && (
              <Flame className="size-3.5 text-amber-600 dark:text-amber-400" />
            )}
            Streak watch
          </p>
          <p className="mt-1.5 font-heading text-2xl font-semibold tracking-tight tabular-nums">
            {insights.streakTitle}
          </p>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {insights.streakSubtitle}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Best day</p>
          <p className="mt-1.5 font-heading text-2xl font-semibold tracking-tight">
            {insights.bestDayTitle}
          </p>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {insights.bestDaySubtitle}
          </p>
        </div>
      </div>
    </section>
  );
}
