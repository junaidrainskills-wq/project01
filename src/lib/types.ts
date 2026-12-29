export type HabitType = "boolean" | "numeric";

export type Habit = {
  id: string;
  user_id: string;
  title: string;
  type: HabitType;
  target_value: number;
  unit: string | null;
  is_archived: boolean;
  created_at: string;
};

export type HabitLog = {
  id: string;
  habit_id: string;
  user_id: string;
  log_date: string; // YYYY-MM-DD
  value: number;
  updated_at: string;
};

export type DayDot = {
  date: string;
  label: string;
  value: number;
  done: boolean;
  isToday: boolean;
};

export type HabitStats = {
  todayValue: number;
  todayDone: boolean;
  currentStreak: number;
  bestStreak: number;
  last7Days: DayDot[];
};

export type InsightsSummary = {
  weeklyPercent: number;
  todayCompleted: number;
  todayTotal: number;
  streakTitle: string;
  streakSubtitle: string;
  streakAtRisk: boolean;
  bestDayTitle: string;
  bestDaySubtitle: string;
};

export type UserFile = {
  id: string;
  user_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
};

export type UserFileWithUrl = UserFile & {
  signedUrl: string | null;
};

export type SuggestedHabit = {
  title: string;
  type: HabitType;
  target_value: number;
  unit: string | null;
};

export type AssistantMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggested_habits: SuggestedHabit[] | null;
  added_at: string | null;
  created_at: string;
};
