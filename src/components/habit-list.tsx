"use client";

import { useState, useTransition } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Flame,
  Loader2,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  deleteHabit,
  toggleArchiveHabit,
  upsertHabitLog,
} from "@/app/habits/actions";
import type { Habit, HabitStats } from "@/lib/types";
import { HabitDialog } from "@/components/habit-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type HabitListProps = {
  habits: Habit[];
  statsByHabit: Record<string, HabitStats>;
};

export function HabitList({ habits, statsByHabit }: HabitListProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);
  const [pendingHabitId, setPendingHabitId] = useState<string | null>(null);
  const [optimisticValues, setOptimisticValues] = useState<
    Record<string, number>
  >({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeHabits = habits.filter((h) => !h.is_archived);
  const archivedHabits = habits.filter((h) => h.is_archived);
  const visibleHabits = showArchived ? archivedHabits : activeHabits;

  function handleLogChange(habit: Habit, nextValue: number) {
    const safeNext = Math.max(0, nextValue);
    setActionError(null);
    setPendingHabitId(habit.id);
    setOptimisticValues((prev) => ({ ...prev, [habit.id]: safeNext }));
    startTransition(async () => {
      const result = await upsertHabitLog(habit.id, safeNext);
      setPendingHabitId(null);
      setOptimisticValues((prev) => {
        const next = { ...prev };
        delete next[habit.id];
        return next;
      });
      if (result.error) setActionError(result.error);
    });
  }

  function handleArchiveToggle(habit: Habit, archive: boolean) {
    setActionError(null);
    setPendingHabitId(habit.id);
    startTransition(async () => {
      const result = await toggleArchiveHabit(habit.id, archive);
      setPendingHabitId(null);
      if (result.error) setActionError(result.error);
    });
  }

  function handleConfirmDelete() {
    if (!deletingHabit) return;
    setActionError(null);
    setPendingHabitId(deletingHabit.id);
    startTransition(async () => {
      const result = await deleteHabit(deletingHabit.id);
      setPendingHabitId(null);
      if (result.error) {
        setActionError(result.error);
      } else {
        setDeletingHabit(null);
      }
    });
  }

  return (
    <section aria-label="Habits" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-xl bg-muted/80 p-1"
          role="tablist"
          aria-label="Filter habits"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!showArchived}
            onClick={() => setShowArchived(false)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
              !showArchived
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Active{" "}
            <span className="ml-1 text-xs text-muted-foreground tabular-nums">
              {activeHabits.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showArchived}
            onClick={() => setShowArchived(true)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
              showArchived
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Archived{" "}
            <span className="ml-1 text-xs text-muted-foreground tabular-nums">
              {archivedHabits.length}
            </span>
          </button>
        </div>

        <Button
          onClick={() => setCreateOpen(true)}
          size="sm"
          className="rounded-xl shadow-2xs"
        >
          <Plus className="mr-1.5 size-4" />
          New habit
        </Button>
      </div>

      {actionError && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/25 bg-destructive/8 px-3.5 py-2.5 text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      {visibleHabits.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
          <h2 className="font-heading text-base font-semibold">
            {showArchived ? "No archived habits" : "Start small today"}
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
            {showArchived
              ? "Habits you archive stay safe here with all their check-in history."
              : "Add a simple Yes/No habit or a daily numeric goal to begin tracking your streak."}
          </p>
          {!showArchived && (
            <Button
              onClick={() => setCreateOpen(true)}
              className="mt-5 rounded-xl"
            >
              <Plus className="mr-1.5 size-4" />
              Create your first habit
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleHabits.map((habit) => {
            const isNumeric = habit.type === "numeric";
            const stats = statsByHabit[habit.id];
            const serverValue = stats?.todayValue ?? 0;
            const todayValue =
              habit.id in optimisticValues
                ? optimisticValues[habit.id]
                : serverValue;
            const todayDone = isNumeric
              ? todayValue >= habit.target_value
              : todayValue >= 1;
            const currentStreak = stats?.currentStreak ?? 0;
            const last7Days = stats?.last7Days ?? [];
            const isRowPending = isPending && pendingHabitId === habit.id;
            const progressPct = Math.min(
              100,
              Math.round((todayValue / Math.max(1, habit.target_value)) * 100)
            );

            return (
              <div
                key={habit.id}
                className={`group rounded-2xl border px-4 py-3.5 transition-all duration-200 ${
                  habit.is_archived
                    ? "border-border/70 bg-card/60 opacity-75"
                    : todayDone
                      ? "border-primary/25 bg-accent/40"
                      : "border-border/80 bg-card hover:border-border hover:shadow-2xs"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    {!habit.is_archived && !isNumeric && (
                      <button
                        type="button"
                        onClick={() =>
                          handleLogChange(habit, todayDone ? 0 : 1)
                        }
                        disabled={isRowPending}
                        aria-label={
                          todayDone
                            ? `Mark ${habit.title} incomplete`
                            : `Mark ${habit.title} complete`
                        }
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full border transition-all duration-150 active:scale-90 disabled:opacity-70 ${
                          todayDone
                            ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                            : "border-input bg-background text-transparent hover:border-primary/60 hover:bg-accent/60 hover:text-primary/50"
                        }`}
                      >
                        <Check className="size-4" strokeWidth={2.5} />
                      </button>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={`truncate font-medium leading-snug transition-colors ${
                            todayDone && !habit.is_archived && !isNumeric
                              ? "text-muted-foreground line-through decoration-primary/40"
                              : "text-foreground"
                          }`}
                        >
                          {habit.title}
                        </p>
                        {currentStreak > 0 && !habit.is_archived && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-700 tabular-nums dark:text-amber-300">
                            <Flame className="size-3" />
                            {currentStreak}d
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          {isNumeric
                            ? `${todayValue} / ${habit.target_value}${
                                habit.unit ? ` ${habit.unit}` : ""
                              }`
                            : todayDone
                              ? "Done today"
                              : "Daily goal"}
                        </span>
                        {habit.is_archived && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">
                            Archived
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    {!habit.is_archived && last7Days.length > 0 && (
                      <div
                        className="hidden items-center gap-1 sm:flex"
                        aria-label={`Last 7 days for ${habit.title}`}
                      >
                        {last7Days.map((day) => {
                          const dotDone = day.isToday ? todayDone : day.done;
                          const dotPartial = day.isToday
                            ? todayValue > 0 && !todayDone
                            : day.value > 0 && !day.done;

                          return (
                            <span
                              key={day.date}
                              title={`${day.date}: ${day.isToday ? todayValue : day.value}/${habit.target_value}${
                                dotDone ? " (Done)" : ""
                              }`}
                              className={`block size-2.5 rounded-full transition-colors ${
                                dotDone
                                  ? "bg-primary"
                                  : dotPartial
                                    ? "bg-amber-500/60"
                                    : day.isToday
                                      ? "ring-1.5 ring-primary/40 ring-offset-1 ring-offset-card bg-muted"
                                      : "bg-muted"
                              }`}
                            />
                          );
                        })}
                      </div>
                    )}

                    {!habit.is_archived && isNumeric && (
                      <div className="flex items-center gap-0.5 rounded-full border border-border bg-background p-0.5">
                        <button
                          type="button"
                          className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                          disabled={todayValue <= 0}
                          onClick={() => handleLogChange(habit, todayValue - 1)}
                          aria-label={`Decrease ${habit.title}`}
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="min-w-7 text-center text-sm font-semibold tabular-nums">
                          {todayValue}
                        </span>
                        <button
                          type="button"
                          className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                          onClick={() => handleLogChange(habit, todayValue + 1)}
                          aria-label={`Increase ${habit.title}`}
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                    )}

                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                            disabled={isRowPending}
                            aria-label={`Actions for ${habit.title}`}
                          />
                        }
                      >
                        <MoreHorizontal className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setEditingHabit(habit)}>
                          <Pencil className="mr-2 size-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            handleArchiveToggle(habit, !habit.is_archived)
                          }
                        >
                          {habit.is_archived ? (
                            <>
                              <ArchiveRestore className="mr-2 size-4" />
                              Restore
                            </>
                          ) : (
                            <>
                              <Archive className="mr-2 size-4" />
                              Archive
                            </>
                          )}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setDeletingHabit(habit)}
                        >
                          <Trash2 className="mr-2 size-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {!habit.is_archived && isNumeric && (
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ease-out ${
                        todayDone ? "bg-primary" : "bg-primary/65"
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}

                {!habit.is_archived && last7Days.length > 0 && (
                  <div
                    className="mt-2.5 flex items-center justify-between sm:hidden"
                    aria-label={`Last 7 days for ${habit.title}`}
                  >
                    <span className="text-[11px] text-muted-foreground">
                      Last 7 days
                    </span>
                    <div className="flex items-center gap-1.5">
                      {last7Days.map((day) => {
                        const dotDone = day.isToday ? todayDone : day.done;
                        const dotPartial = day.isToday
                          ? todayValue > 0 && !todayDone
                          : day.value > 0 && !day.done;

                        return (
                          <span
                            key={day.date}
                            title={`${day.date}: ${day.isToday ? todayValue : day.value}/${habit.target_value}${
                              dotDone ? " (Done)" : ""
                            }`}
                            className={`block size-2.5 rounded-full ${
                              dotDone
                                ? "bg-primary"
                                : dotPartial
                                  ? "bg-amber-500/60"
                                  : day.isToday
                                    ? "ring-1.5 ring-primary/40 ring-offset-1 ring-offset-card bg-muted"
                                    : "bg-muted"
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {createOpen && (
        <HabitDialog
          key="create"
          open={createOpen}
          onOpenChange={setCreateOpen}
        />
      )}

      {editingHabit && (
        <HabitDialog
          key={editingHabit.id}
          open={Boolean(editingHabit)}
          onOpenChange={(open) => {
            if (!open) setEditingHabit(null);
          }}
          habit={editingHabit}
        />
      )}

      <Dialog
        open={Boolean(deletingHabit)}
        onOpenChange={(open) => {
          if (!open) setDeletingHabit(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete habit permanently?</DialogTitle>
            <DialogDescription>
              This removes{" "}
              <span className="font-medium text-foreground">
                {deletingHabit?.title}
              </span>{" "}
              and all of its past check-in history. To keep history instead,
              choose <strong>Archive</strong>.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeletingHabit(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isPending}
            >
              {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
