"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { createHabitsBatch } from "@/app/habits/actions";
import type { AssistantMessage, SuggestedHabit } from "@/lib/types";
import { Button } from "@/components/ui/button";

const STARTER_PROMPTS = [
  "How did I do this week?",
  "Help me stay motivated",
  "Build a simple daily routine",
];

function HabitProposalCard({
  message,
  onAdded,
}: {
  message: AssistantMessage;
  onAdded: (messageId: string, addedAt: string) => void;
}) {
  const router = useRouter();
  const habits = message.suggested_habits ?? [];
  const [selected, setSelected] = useState<Set<number>>(
    () => new Set(habits.map((_, idx) => idx))
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (habits.length === 0) return null;

  const toggleIndex = (idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  const handleAdd = () => {
    const items: SuggestedHabit[] = habits.filter((_, idx) => selected.has(idx));
    if (items.length === 0) return;

    setError(null);
    startTransition(async () => {
      const result = await createHabitsBatch(items, message.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      onAdded(message.id, new Date().toISOString());
      router.refresh();
    });
  };

  const isAdded = Boolean(message.added_at);

  return (
    <div className="mt-2.5 overflow-hidden rounded-xl border border-border bg-card">
      <div className="divide-y divide-border/70">
        {habits.map((habit, idx) => {
          const checked = selected.has(idx);
          const meta =
            habit.type === "numeric"
              ? `${habit.target_value}${habit.unit ? ` ${habit.unit}` : ""}`
              : "Yes / No";

          return (
            <button
              key={`${habit.title}-${idx}`}
              type="button"
              disabled={isAdded || isPending}
              onClick={() => toggleIndex(idx)}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/50 disabled:cursor-default disabled:hover:bg-transparent"
            >
              <span
                className={`flex size-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  checked || isAdded
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background"
                }`}
              >
                {(checked || isAdded) && (
                  <Check className="size-3" strokeWidth={2.5} />
                )}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {habit.title}
              </span>
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                {meta}
              </span>
            </button>
          );
        })}
      </div>

      <div className="border-t border-border/70 bg-muted/30 px-3 py-2">
        {isAdded ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
            <Check className="size-3.5" />
            Added to your habits
          </p>
        ) : (
          <div className="space-y-1.5">
            {error && (
              <p className="text-[11px] text-destructive" role="alert">
                {error}
              </p>
            )}
            <Button
              type="button"
              size="sm"
              className="h-7 w-full rounded-lg text-xs"
              disabled={selected.size === 0 || isPending}
              onClick={handleAdd}
            >
              {isPending ? (
                <Loader2 className="mr-1.5 size-3 animate-spin" />
              ) : (
                <Plus className="mr-1.5 size-3" />
              )}
              Add {selected.size} {selected.size === 1 ? "habit" : "habits"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function HabitAssistant() {
  const [open, setOpen] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function loadHistory() {
    if (hasLoaded || isLoadingHistory) return;
    setIsLoadingHistory(true);
    setError(null);
    try {
      const res = await fetch("/api/assistant");
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Could not load chat history.");
      }
      const data = (await res.json()) as { messages?: AssistantMessage[] };
      setMessages(data.messages ?? []);
      setHasLoaded(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not load chat history."
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }

  function handleToggleOpen() {
    setOpen((prev) => {
      const next = !prev;
      if (next && !hasLoaded) {
        void loadHistory();
      }
      return next;
    });
  }

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, isSending]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    setError(null);
    setInput("");
    setIsSending(true);

    const tempId = `temp-${crypto.randomUUID()}`;
    const optimisticUser: AssistantMessage = {
      id: tempId,
      role: "user",
      content: trimmed,
      suggested_habits: null,
      added_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        userMessage?: AssistantMessage;
        assistantMessage?: AssistantMessage;
      };

      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setInput(trimmed);
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }

      setMessages((prev) => {
        const replaced = prev.map((m) =>
          m.id === tempId && data.userMessage ? data.userMessage : m
        );
        return data.assistantMessage
          ? [...replaced, data.assistantMessage]
          : replaced;
      });
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInput(trimmed);
      setError("Network error. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleClear() {
    if (isClearing || messages.length === 0) return;
    setIsClearing(true);
    setError(null);
    try {
      const res = await fetch("/api/assistant", { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Could not clear conversation.");
      }
      setMessages([]);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not clear conversation."
      );
    } finally {
      setIsClearing(false);
    }
  }

  function handleHabitsAdded(messageId: string, addedAt: string) {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, added_at: addedAt } : m))
    );
  }

  return (
    <>
      {open && (
        <section
          aria-label="Habit Assistant"
          className="fixed inset-x-3 bottom-20 z-40 flex h-[72dvh] max-h-[540px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl sm:inset-x-auto sm:right-5 sm:w-[380px]"
        >
          <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <Sparkles className="size-3.5" />
              </span>
              <span className="font-heading text-sm font-semibold tracking-tight">
                Habit Assistant
              </span>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-full text-muted-foreground hover:text-destructive"
                  disabled={isClearing || isSending}
                  onClick={() => void handleClear()}
                  aria-label="Clear conversation"
                  title="Clear conversation"
                >
                  {isClearing ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="size-3.5" />
                  )}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 rounded-full text-muted-foreground hover:text-foreground"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
          >
            {isLoadingHistory ? (
              <div className="flex h-full items-center justify-center text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center gap-4 text-center">
                <div className="space-y-1">
                  <p className="font-heading text-base font-semibold">
                    How can I help today?
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Ask about your streaks, get a quick boost, or ask me to
                    build a daily habit list.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-xl border border-border/80 bg-background px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => {
                const isUser = message.role === "user";
                return (
                  <div
                    key={message.id}
                    className={`flex flex-col ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? "rounded-br-md bg-primary text-primary-foreground"
                          : "rounded-bl-md bg-muted/75 text-foreground"
                      }`}
                    >
                      {message.content}
                      {!isUser && message.suggested_habits && (
                        <HabitProposalCard
                          message={message}
                          onAdded={handleHabitsAdded}
                        />
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-muted/75 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" />
                  Thinking...
                </div>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mx-3 mb-2 rounded-xl border border-destructive/25 bg-destructive/8 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-border/80 px-3 py-2.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about habits or build a routine..."
              maxLength={1000}
              disabled={isSending}
              className="h-9 flex-1 rounded-full border border-input bg-background px-3.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60 disabled:opacity-60"
            />
            <Button
              type="submit"
              size="icon"
              className="size-9 shrink-0 rounded-full"
              disabled={isSending || !input.trim()}
              aria-label="Send message"
            >
              <Send className="size-4" />
            </Button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={open ? "Close habit assistant" : "Open habit assistant"}
        aria-expanded={open}
        className="fixed right-5 bottom-5 z-40 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-all duration-150 hover:scale-105 hover:shadow-lg active:scale-95"
      >
        {open ? (
          <X className="size-5" strokeWidth={2.25} />
        ) : (
          <Sparkles className="size-5" strokeWidth={2.25} />
        )}
      </button>
    </>
  );
}
