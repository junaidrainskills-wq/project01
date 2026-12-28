import { CalendarCheck2, Flame, TrendingUp } from "lucide-react";
import type { InsightsSummary } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";

type InsightCardsProps = {
  insights: InsightsSummary;
};

export function InsightCards({ insights }: InsightCardsProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Card>
        <CardContent className="flex items-start gap-3 py-4">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <TrendingUp className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              7-Day Completion
            </p>
            <p className="mt-0.5 text-xl font-semibold tracking-tight">
              {insights.weeklyPercent}%
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {insights.todayCompleted}/{insights.todayTotal} done today
            </p>
          </div>
        </CardContent>
      </Card>

      <Card
        className={
          insights.streakAtRisk
            ? "border-amber-500/40 bg-amber-500/5"
            : undefined
        }
      >
        <CardContent className="flex items-start gap-3 py-4">
          <div
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
              insights.streakAtRisk
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                : "bg-orange-500/10 text-orange-600 dark:text-orange-400"
            }`}
          >
            <Flame className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Streak Watch
            </p>
            <p className="mt-0.5 text-xl font-semibold tracking-tight">
              {insights.streakTitle}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {insights.streakSubtitle}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-start gap-3 py-4">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CalendarCheck2 className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Best Day
            </p>
            <p className="mt-0.5 text-xl font-semibold tracking-tight">
              {insights.bestDayTitle}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {insights.bestDaySubtitle}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
