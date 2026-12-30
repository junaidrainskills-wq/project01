"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getTodayInTimezone } from "@/lib/habits-stats";
import {
  firstZodError,
  habitBatchSchema,
  habitFieldsSchema,
  uuidSchema,
} from "@/lib/validation";
import type { HabitType, SuggestedHabit } from "@/lib/types";

export type HabitActionResult = {
  error: string | null;
  success: boolean;
};

export type BatchHabitResult = {
  error: string | null;
  addedCount: number;
};

function parseHabitInput(formData: FormData):
  | {
      title: string;
      type: HabitType;
      target_value: number;
      unit: string | null;
    }
  | { error: string } {
  const rawType = String(formData.get("type") ?? "boolean");
  const type: HabitType = rawType === "numeric" ? "numeric" : "boolean";

  const parsed = habitFieldsSchema.safeParse({
    title: formData.get("title") ?? "",
    type,
    target_value: type === "boolean" ? 1 : formData.get("target_value") ?? 1,
    unit: type === "boolean" ? null : formData.get("unit") ?? null,
  });

  if (!parsed.success) {
    return { error: firstZodError(parsed.error) };
  }

  return {
    title: parsed.data.title,
    type: parsed.data.type,
    target_value: parsed.data.type === "boolean" ? 1 : parsed.data.target_value,
    unit: parsed.data.type === "boolean" ? null : parsed.data.unit || null,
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
    console.error("createHabit failed:", error.message);
    return { error: "Could not create habit. Please try again.", success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function updateHabit(
  habitId: string,
  _prevState: HabitActionResult,
  formData: FormData
): Promise<HabitActionResult> {
  if (!uuidSchema.safeParse(habitId).success) {
    return { error: "Invalid habit ID.", success: false };
  }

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
    console.error("updateHabit failed:", error.message);
    return { error: "Could not update habit. Please try again.", success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function toggleArchiveHabit(
  habitId: string,
  archive: boolean
): Promise<HabitActionResult> {
  if (!uuidSchema.safeParse(habitId).success) {
    return { error: "Invalid habit ID.", success: false };
  }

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
    console.error("toggleArchiveHabit failed:", error.message);
    return {
      error: "Could not update habit status. Please try again.",
      success: false,
    };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function deleteHabit(habitId: string): Promise<HabitActionResult> {
  if (!uuidSchema.safeParse(habitId).success) {
    return { error: "Invalid habit ID.", success: false };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  // Hard delete: permanently removes the row (ON DELETE CASCADE removes its logs)
  const { error } = await supabase
    .from("habits")
    .delete()
    .eq("id", habitId)
    .eq("user_id", user.id);

  if (error) {
    console.error("deleteHabit failed:", error.message);
    return { error: "Could not delete habit. Please try again.", success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function upsertHabitLog(
  habitId: string,
  nextValue: number
): Promise<HabitActionResult> {
  if (!uuidSchema.safeParse(habitId).success) {
    return { error: "Invalid habit ID.", success: false };
  }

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
    console.error("upsertHabitLog failed:", error.message);
    return { error: "Could not save progress. Please try again.", success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

/**
 * Inserts a batch of user-confirmed habits (e.g. proposed by the AI assistant).
 * Validates every item on the server and caps batch size at 10.
 */
export async function createHabitsBatch(
  items: SuggestedHabit[],
  messageId?: string
): Promise<BatchHabitResult> {
  const parsed = habitBatchSchema.safeParse(items);
  if (!parsed.success) {
    return { error: firstZodError(parsed.error), addedCount: 0 };
  }

  if (messageId && !uuidSchema.safeParse(messageId).success) {
    return { error: "Invalid message ID.", addedCount: 0 };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", addedCount: 0 };
  }

  const rows = parsed.data.map((item) => ({
    user_id: user.id,
    title: item.title,
    type: item.type,
    target_value: item.type === "boolean" ? 1 : item.target_value,
    unit: item.type === "boolean" ? null : item.unit || null,
  }));

  const { error } = await supabase.from("habits").insert(rows);

  if (error) {
    console.error("createHabitsBatch failed:", error.message);
    return { error: "Could not add habits. Please try again.", addedCount: 0 };
  }

  if (messageId) {
    await supabase
      .from("assistant_messages")
      .update({ added_at: new Date().toISOString() })
      .eq("id", messageId)
      .eq("user_id", user.id);
  }

  revalidatePath("/");
  return { error: null, addedCount: rows.length };
}
