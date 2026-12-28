import type {
  DayDot,
  Habit,
  HabitLog,
  HabitStats,
  InsightsSummary,
} from "./types";

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * Returns today's calendar date (YYYY-MM-DD) in the user's saved timezone.
 * Falls back to UTC if the timezone string is invalid.
 */
export function getTodayInTimezone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

/** Shifts a YYYY-MM-DD string by `deltaDays` using noon UTC to avoid DST bugs. */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getWeekdayIndex(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

export function isHabitCompleted(habit: Habit, value: number): boolean {
  return value >= habit.target_value;
}

export function computeHabitStats(
  habit: Habit,
  logsByDate: Map<string, number>,
  todayIso: string
): HabitStats {
  const todayValue = logsByDate.get(todayIso) ?? 0;
  const todayDone = isHabitCompleted(habit, todayValue);

  // Build read-only 7-day dot strip (oldest -> today)
  const last7Days: DayDot[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = shiftIsoDate(todayIso, offset);
    const value = logsByDate.get(date) ?? 0;
    last7Days.push({
      date,
      label: WEEKDAY_SHORT[getWeekdayIndex(date)],
      value,
      done: isHabitCompleted(habit, value),
      isToday: offset === 0,
    });
  }

  // Current streak: start at today if done, otherwise yesterday so active streaks
  // don't drop to 0 before the user checks in today.
  let currentStreak = 0;
  let cursor = todayDone ? todayIso : shiftIsoDate(todayIso, -1);
  while (isHabitCompleted(habit, logsByDate.get(cursor) ?? 0)) {
    currentStreak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }

  // Best streak across loaded logs
  const completedDates = Array.from(logsByDate.entries())
    .filter(([, val]) => isHabitCompleted(habit, val))
    .map(([date]) => date)
    .sort();

  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const date of completedDates) {
    if (prevDate && shiftIsoDate(prevDate, 1) === date) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDate = date;
  }

  return {
    todayValue,
    todayDone,
    currentStreak,
    bestStreak,
    last7Days,
  };
}

export function buildLogsLookup(logs: HabitLog[]): Map<string, Map<string, number>> {
  const lookup = new Map<string, Map<string, number>>();
  for (const log of logs) {
    let byDate = lookup.get(log.habit_id);
    if (!byDate) {
      byDate = new Map<string, number>();
      lookup.set(log.habit_id, byDate);
    }
    byDate.set(log.log_date, log.value);
  }
  return lookup;
}

export function computeInsights(
  activeHabits: Habit[],
  logsLookup: Map<string, Map<string, number>>,
  statsByHabit: Record<string, HabitStats>,
  todayIso: string
): InsightsSummary {
  if (activeHabits.length === 0) {
    return {
      weeklyPercent: 0,
      todayCompleted: 0,
      todayTotal: 0,
      streakTitle: "No streak yet",
      streakSubtitle: "Add your first habit to start tracking.",
      streakAtRisk: false,
      bestDayTitle: "—",
      bestDaySubtitle: "Log a few days to discover your pattern.",
    };
  }

  const todayTotal = activeHabits.length;
  const todayCompleted = activeHabits.filter(
    (h) => statsByHabit[h.id]?.todayDone
  ).length;

  // Weekly completion % over the last 7 days
  let weekDone = 0;
  const weekPossible = activeHabits.length * 7;
  for (const h of activeHabits) {
    const stats = statsByHabit[h.id];
    if (stats) {
      weekDone += stats.last7Days.filter((d) => d.done).length;
    }
  }
  const weeklyPercent =
    weekPossible > 0 ? Math.round((weekDone / weekPossible) * 100) : 0;

  // Highlight an at-risk streak (active >= 2 days, not yet done today),
  // otherwise highlight the longest active streak.
  const atRisk = activeHabits
    .map((h) => ({ habit: h, stats: statsByHabit[h.id] }))
    .filter((x) => x.stats && !x.stats.todayDone && x.stats.currentStreak >= 2)
    .sort((a, b) => b.stats.currentStreak - a.stats.currentStreak)[0];

  const topStreak = activeHabits
    .map((h) => ({ habit: h, stats: statsByHabit[h.id] }))
    .filter((x) => x.stats && x.stats.currentStreak > 0)
    .sort((a, b) => b.stats.currentStreak - a.stats.currentStreak)[0];

  let streakTitle = "Start today";
  let streakSubtitle = "Complete any habit to kick off a streak.";
  let streakAtRisk = false;

  if (atRisk) {
    streakTitle = `${atRisk.stats.currentStreak}d at risk`;
    streakSubtitle = `Check in "${atRisk.habit.title}" today to keep it alive.`;
    streakAtRisk = true;
  } else if (topStreak) {
    streakTitle = `${topStreak.stats.currentStreak}d streak`;
    streakSubtitle = `Leading habit: "${topStreak.habit.title}".`;
  }

  // Best day of the week across the last 28 days
  const weekdayDone = [0, 0, 0, 0, 0, 0, 0];
  let totalCompletedInWindow = 0;
  for (let offset = -27; offset <= 0; offset += 1) {
    const date = shiftIsoDate(todayIso, offset);
    const dayIdx = getWeekdayIndex(date);
    for (const h of activeHabits) {
      const value = logsLookup.get(h.id)?.get(date) ?? 0;
      if (isHabitCompleted(h, value)) {
        weekdayDone[dayIdx] += 1;
        totalCompletedInWindow += 1;
      }
    }
  }

  let bestDayTitle = "Keep logging";
  let bestDaySubtitle = "Complete habits for a few days to spot trends.";
  if (totalCompletedInWindow >= 2) {
    let bestIdx = 0;
    for (let i = 1; i < 7; i += 1) {
      if (weekdayDone[i] > weekdayDone[bestIdx]) bestIdx = i;
    }
    bestDayTitle = WEEKDAY_NAMES[bestIdx];
    bestDaySubtitle = `${weekdayDone[bestIdx]} check-in${
      weekdayDone[bestIdx] === 1 ? "" : "s"
    } completed on ${WEEKDAY_NAMES[bestIdx]}s.`;
  }

  return {
    weeklyPercent,
    todayCompleted,
    todayTotal,
    streakTitle,
    streakSubtitle,
    streakAtRisk,
    bestDayTitle,
    bestDaySubtitle,
  };
}
