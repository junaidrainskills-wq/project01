import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  buildLogsLookup,
  computeHabitStats,
  computeInsights,
  getTodayInTimezone,
  shiftIsoDate,
} from "@/lib/habits-stats";
import { assistantMessageInputSchema, firstZodError } from "@/lib/validation";
import type {
  AssistantMessage,
  Habit,
  HabitLog,
  HabitStats,
  SuggestedHabit,
} from "@/lib/types";

const MAX_HISTORY_LOAD = 40;
const MAX_HISTORY_FOR_MODEL = 12;
const MAX_SUGGESTED_HABITS = 10;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const OPENROUTER_TIMEOUT_MS = 25_000;

const DEFAULT_MODEL_CANDIDATES = [
  "nvidia/nemotron-3.5-lightning:free",
  "openrouter/free",
];

async function isRateLimited(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<{ limited: boolean; error: string | null }> {
  const windowStartIso = new Date(
    Date.now() - RATE_LIMIT_WINDOW_MS
  ).toISOString();

  const { count, error } = await supabase
    .from("assistant_messages")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "user")
    .gte("created_at", windowStartIso);

  if (error) {
    console.error("Rate limit check failed:", error.message);
    return { limited: false, error: "Could not verify request limit." };
  }

  return { limited: (count ?? 0) >= RATE_LIMIT_MAX, error: null };
}

function sanitizeSuggestedHabits(raw: unknown): SuggestedHabit[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const cleaned: SuggestedHabit[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const title = item.trim().slice(0, 80);
      if (title) {
        cleaned.push({ title, type: "boolean", target_value: 1, unit: null });
      }
      if (cleaned.length >= MAX_SUGGESTED_HABITS) break;
      continue;
    }

    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const title = String(obj.title ?? "").trim().slice(0, 80);
    if (!title) continue;

    const type = obj.type === "numeric" ? "numeric" : "boolean";
    if (type === "boolean") {
      cleaned.push({ title, type: "boolean", target_value: 1, unit: null });
    } else {
      const parsedTarget = Math.round(Number(obj.target_value ?? 1));
      const target_value = Number.isFinite(parsedTarget)
        ? Math.max(1, Math.min(10000, parsedTarget))
        : 1;
      const unitRaw = String(obj.unit ?? "").trim().slice(0, 24);
      cleaned.push({
        title,
        type: "numeric",
        target_value,
        unit: unitRaw || null,
      });
    }

    if (cleaned.length >= MAX_SUGGESTED_HABITS) break;
  }

  return cleaned.length > 0 ? cleaned : null;
}

function parseAssistantOutput(rawText: string): {
  reply: string;
  suggestedHabits: SuggestedHabit[] | null;
} | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Strip optional ```json ... ``` fences
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const tryParse = (text: string) => {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (typeof parsed.reply === "string" && parsed.reply.trim().length > 0) {
        return {
          reply: parsed.reply.trim().slice(0, 8000),
          suggestedHabits: sanitizeSuggestedHabits(parsed.suggestedHabits),
        };
      }
    } catch {
      // Not valid JSON
    }
    return null;
  };

  const direct = tryParse(candidate);
  if (direct) return direct;

  // Try extracting the first JSON object embedded in prose
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const embedded = tryParse(candidate.slice(firstBrace, lastBrace + 1));
    if (embedded) return embedded;
  }

  return {
    reply: trimmed.slice(0, 8000),
    suggestedHabits: null,
  };
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("assistant_messages")
    .select("id, role, content, suggested_habits, added_at, created_at")
    .order("created_at", { ascending: false })
    .limit(MAX_HISTORY_LOAD);

  if (error) {
    console.error("Failed to load assistant history:", error.message);
    return NextResponse.json(
      { error: "Could not load chat history." },
      { status: 500 }
    );
  }

  const messages = ((data ?? []) as AssistantMessage[]).reverse();
  return NextResponse.json({ messages });
}

export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { error } = await supabase
    .from("assistant_messages")
    .delete()
    .eq("user_id", user.id);

  if (error) {
    console.error("Failed to clear assistant history:", error.message);
    return NextResponse.json(
      { error: "Could not clear chat history." },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rateCheck = await isRateLimited(supabase, user.id);
  if (rateCheck.error) {
    return NextResponse.json({ error: rateCheck.error }, { status: 500 });
  }
  if (rateCheck.limited) {
    return NextResponse.json(
      { error: "Too many messages right now. Please wait a few minutes." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  const parsedInput = assistantMessageInputSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      { error: firstZodError(parsedInput.error) },
      { status: 400 }
    );
  }
  const rawMessage = parsedInput.data.message;

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Assistant isn't configured yet. Add OPENROUTER_API_KEY to your environment variables to enable it.",
      },
      { status: 503 }
    );
  }

  // Load user context + recent conversation history in parallel (all RLS-scoped)
  const [{ data: profile }, { data: habitsData }, { data: recentMessages }] =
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
      supabase
        .from("assistant_messages")
        .select("role, content")
        .order("created_at", { ascending: false })
        .limit(MAX_HISTORY_FOR_MODEL),
    ]);

  const timezone = profile?.timezone || "UTC";
  const todayIso = getTodayInTimezone(timezone);
  const earliestLogDate = shiftIsoDate(todayIso, -13);

  const { data: logsData } = await supabase
    .from("habit_logs")
    .select("id, habit_id, user_id, log_date, value, updated_at")
    .gte("log_date", earliestLogDate)
    .order("log_date", { ascending: false });

  const habits = (habitsData ?? []) as Habit[];
  const logs = (logsData ?? []) as HabitLog[];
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

  const habitLines =
    activeHabits.length > 0
      ? activeHabits
          .map((h) => {
            const s = statsByHabit[h.id];
            const targetDesc =
              h.type === "numeric"
                ? `${s?.todayValue ?? 0}/${h.target_value}${h.unit ? ` ${h.unit}` : ""}`
                : s?.todayDone
                  ? "done today"
                  : "not done today";
            return `- "${h.title}" (${h.type}): ${targetDesc}, streak: ${s?.currentStreak ?? 0}d, best streak: ${s?.bestStreak ?? 0}d`;
          })
          .join("\n")
      : "- No active habits yet.";

  const systemPrompt = [
    `You are a calm, practical personal habit coach inside a habit tracking app.`,
    `User name: ${profile?.display_name || "there"}`,
    `Today's date (${timezone}): ${todayIso}`,
    `7-day completion rate: ${insights.weeklyPercent}% (${insights.todayCompleted}/${insights.todayTotal} done today)`,
    `Best day: ${insights.bestDayTitle} (${insights.bestDaySubtitle})`,
    `Active habits:\n${habitLines}`,
    `Archived habits count: ${habits.length - activeHabits.length}`,
    ``,
    `Guidelines:`,
    `- Be concise (under 120 words), warm, and practical—no filler.`,
    `- Write plain text in "reply" (no ** markdown asterisks).`,
    `- Ground feedback in the user's real habits, streaks, and completion rate above.`,
    `- When the user asks to plan their day, create a routine, or build a habit list, include 3-6 realistic habits in "suggestedHabits" as objects.`,
    `- For general chat or log reviews where no new habits were requested, set "suggestedHabits" to [].`,
    `- Always respond with valid JSON ONLY in this exact shape:`,
    `{"reply":"your concise plain-text response","suggestedHabits":[{"title":"Drink water","type":"numeric","target_value":8,"unit":"glasses"},{"title":"Morning walk","type":"boolean","target_value":1,"unit":null}]}`,
  ].join("\n");

  const historyForModel = ((recentMessages ?? []) as Array<{
    role: "user" | "assistant";
    content: string;
  }>)
    .reverse()
    .map((m) => ({ role: m.role, content: m.content }));

  const modelCandidates = process.env.OPENROUTER_MODEL?.trim()
    ? [process.env.OPENROUTER_MODEL.trim(), "openrouter/free"]
    : DEFAULT_MODEL_CANDIDATES;

  let assistantPayload: {
    reply: string;
    suggestedHabits: SuggestedHabit[] | null;
  } | null = null;
  let lastStatus = 502;

  for (const model of modelCandidates) {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      OPENROUTER_TIMEOUT_MS
    );

    try {
      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "X-Title": "Habit Tracker",
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: systemPrompt },
              ...historyForModel,
              { role: "user", content: rawMessage },
            ],
            temperature: 0.6,
            max_tokens: 2000,
            reasoning: { exclude: true },
          }),
        }
      );

      if (!response.ok) {
        lastStatus = response.status;
        const errorText = await response.text().catch(() => "");
        console.error(
          "OpenRouter API error:",
          model,
          response.status,
          errorText.slice(0, 300)
        );
        if (response.status === 401) {
          return NextResponse.json(
            {
              error:
                "Your OpenRouter API key appears invalid. Please check OPENROUTER_API_KEY.",
            },
            { status: 502 }
          );
        }
        continue;
      }

      const data = (await response.json()) as {
        model?: string;
        choices?: Array<{
          finish_reason?: string;
          message?: { content?: string | null };
        }>;
      };
      const rawContent = data.choices?.[0]?.message?.content ?? "";
      const parsed = parseAssistantOutput(rawContent);

      if (parsed) {
        assistantPayload = parsed;
        break;
      }

      console.warn(
        "OpenRouter returned empty content:",
        data.model ?? model,
        "finish_reason:",
        data.choices?.[0]?.finish_reason
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        console.warn(
          "OpenRouter request timed out after",
          OPENROUTER_TIMEOUT_MS,
          "ms:",
          model
        );
      } else {
        console.error("OpenRouter request failed:", model, err);
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  if (!assistantPayload) {
    return NextResponse.json(
      {
        error:
          lastStatus === 429
            ? "Assistant is busy right now. Please try again in a moment."
            : "The assistant didn't return a reply. Please try sending again.",
      },
      { status: 502 }
    );
  }

  // Persist user + assistant messages ONLY after a valid reply is received
  const { data: savedUser, error: userInsertError } = await supabase
    .from("assistant_messages")
    .insert({
      user_id: user.id,
      role: "user",
      content: rawMessage,
    })
    .select("id, role, content, suggested_habits, added_at, created_at")
    .single();

  if (userInsertError || !savedUser) {
    return NextResponse.json(
      { error: "Could not save your message." },
      { status: 500 }
    );
  }

  const { data: savedAssistant, error: assistantInsertError } = await supabase
    .from("assistant_messages")
    .insert({
      user_id: user.id,
      role: "assistant",
      content: assistantPayload.reply,
      suggested_habits: assistantPayload.suggestedHabits,
    })
    .select("id, role, content, suggested_habits, added_at, created_at")
    .single();

  if (assistantInsertError || !savedAssistant) {
    return NextResponse.json(
      { error: "Could not save assistant reply." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    userMessage: savedUser as AssistantMessage,
    assistantMessage: savedAssistant as AssistantMessage,
  });
}
