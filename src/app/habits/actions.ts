"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getTodayInTimezone } from "@/lib/habits-stats";
import type { HabitType } from "@/lib/types";

export type HabitActionResult = {
  error: string | null;
  success: boolean;
};

function parseHabitInput(formData: FormData):
  | {
      title: string;
      type: HabitType;
      target_value: number;
      unit: string | null;
    }
  | { error: string } {
  const title = String(formData.get("title") ?? "").trim();
  const rawType = String(formData.get("type") ?? "boolean");
  const type: HabitType = rawType === "numeric" ? "numeric" : "boolean";
  const rawTarget = Number(formData.get("target_value") ?? 1);
  const rawUnit = String(formData.get("unit") ?? "").trim();

  if (title.length < 1 || title.length > 80) {
    return { error: "Habit name must be between 1 and 80 characters." };
  }

  if (type === "boolean") {
    return {
      title,
      type,
      target_value: 1,
      unit: null,
    };
  }

  if (!Number.isInteger(rawTarget) || rawTarget < 1 || rawTarget > 10000) {
    return { error: "Target must be a whole number between 1 and 10,000." };
  }

  if (rawUnit.length > 24) {
    return { error: "Unit must be 24 characters or fewer." };
  }

  return {
    title,
    type,
    target_value: rawTarget,
    unit: rawUnit || null,
  };
}

export async function createHabit(
  _prevState: HabitActionResult,
  formData: FormData
): Promise<HabitActionResult> {
  const parsed = parseHabitInput(formData);
  if ("error" in parsed) {
    return { error: parsed.error, success: false };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  // RLS INSERT policy enforces `with check ((select auth.uid()) = user_id)`
  const { error } = await supabase.from("habits").insert({
    user_id: user.id,
    title: parsed.title,
    type: parsed.type,
    target_value: parsed.target_value,
    unit: parsed.unit,
  });

  if (error) {
    return { error: error.message, success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function updateHabit(
  habitId: string,
  _prevState: HabitActionResult,
  formData: FormData
): Promise<HabitActionResult> {
  const parsed = parseHabitInput(formData);
  if ("error" in parsed) {
    return { error: parsed.error, success: false };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  // Defense in depth: filter by user_id even though RLS already enforces it
  const { error } = await supabase
    .from("habits")
    .update({
      title: parsed.title,
      type: parsed.type,
      target_value: parsed.target_value,
      unit: parsed.unit,
    })
    .eq("id", habitId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message, success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function toggleArchiveHabit(
  habitId: string,
  archive: boolean
): Promise<HabitActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  // Soft delete: keeps the row & future history intact by flipping is_archived
  const { error } = await supabase
    .from("habits")
    .update({ is_archived: archive })
    .eq("id", habitId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message, success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function deleteHabit(habitId: string): Promise<HabitActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  // Hard delete: permanently removes the row (and on Day 3, ON DELETE CASCADE removes its logs)
  const { error } = await supabase
    .from("habits")
    .delete()
    .eq("id", habitId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message, success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function upsertHabitLog(
  habitId: string,
  nextValue: number
): Promise<HabitActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  // Fetch habit type + user's saved timezone on the server so client can't spoof dates/types
  const [{ data: habit, error: habitError }, { data: profile }] =
    await Promise.all([
      supabase
        .from("habits")
        .select("id, type")
        .eq("id", habitId)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("timezone")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

  if (habitError || !habit) {
    return { error: "Habit not found.", success: false };
  }

  const sanitizedValue =
    habit.type === "boolean"
      ? nextValue >= 1
        ? 1
        : 0
      : Math.max(0, Math.min(10000, Math.round(nextValue)));

  const todayIso = getTodayInTimezone(profile?.timezone ?? "UTC");

  // UPSERT relies on UNIQUE (habit_id, log_date):
  // - first check-in today -> INSERT a new row
  // - tapping again today  -> UPDATE that same row's `value` and `updated_at`
  const { error } = await supabase.from("habit_logs").upsert(
    {
      habit_id: habitId,
      user_id: user.id,
      log_date: todayIso,
      value: sanitizedValue,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "habit_id,log_date" }
  );

  if (error) {
    return { error: error.message, success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}
