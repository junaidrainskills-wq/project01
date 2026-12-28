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
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeHabits = habits.filter((h) => !h.is_archived);
  const archivedHabits = habits.filter((h) => h.is_archived);
  const visibleHabits = showArchived ? archivedHabits : activeHabits;

  function handleLogChange(habit: Habit, nextValue: number) {
    setActionError(null);
    setPendingHabitId(habit.id);
    startTransition(async () => {
      const result = await upsertHabitLog(habit.id, nextValue);
      setPendingHabitId(null);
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-background p-1">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              !showArchived
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Active ({activeHabits.length})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              showArchived
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Archived ({archivedHabits.length})
          </button>
        </div>

        <Button onClick={() => setCreateOpen(true)} size="sm">
          <Plus className="mr-1.5 size-4" />
          Add habit
        </Button>
      </div>

      {actionError && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      {visibleHabits.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="items-center text-center">
            <CardTitle className="text-base">
              {showArchived ? "No archived habits" : "No habits yet"}
            </CardTitle>
            <CardDescription className="max-w-sm">
              {showArchived
                ? "Habits you archive stay safe here with all their check-in history."
                : "Create your first daily habit — Yes/No or a numeric goal — to start tracking streaks."}
            </CardDescription>
          </CardHeader>
          {!showArchived && (
            <CardContent className="flex justify-center pt-0">
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="mr-1.5 size-4" />
                Create your first habit
              </Button>
            </CardContent>
          )}
        </Card>
      ) : (
        <div className="grid gap-3">
          {visibleHabits.map((habit) => {
            const isNumeric = habit.type === "numeric";
            const stats = statsByHabit[habit.id];
            const todayValue = stats?.todayValue ?? 0;
            const todayDone = stats?.todayDone ?? false;
            const currentStreak = stats?.currentStreak ?? 0;
            const last7Days = stats?.last7Days ?? [];
            const isRowPending = isPending && pendingHabitId === habit.id;
            const progressPct = Math.min(
              100,
              Math.round((todayValue / Math.max(1, habit.target_value)) * 100)
            );

            return (
              <Card
                key={habit.id}
                className={
                  habit.is_archived
                    ? "opacity-75"
                    : todayDone
                      ? "border-emerald-500/35 bg-emerald-500/[0.03]"
                      : undefined
                }
              >
                <CardContent className="space-y-3 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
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
                          className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors disabled:opacity-60 ${
                            todayDone
                              ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                              : "border-input bg-background text-muted-foreground hover:border-primary hover:text-primary"
                          }`}
                        >
                          {isRowPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Check className="size-4" />
                          )}
                        </button>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`truncate font-medium leading-tight ${
                              todayDone && !habit.is_archived
                                ? "text-foreground"
                                : ""
                            }`}
                          >
                            {habit.title}
                          </p>
                          {currentStreak > 0 && !habit.is_archived && (
                            <Badge
                              variant="secondary"
                              className="gap-1 bg-orange-500/10 text-xs font-medium text-orange-700 dark:text-orange-300"
                            >
                              <Flame className="size-3" />
                              {currentStreak}d
                            </Badge>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>
                            {isNumeric
                              ? `${todayValue} / ${habit.target_value}${
                                  habit.unit ? ` ${habit.unit}` : ""
                                }`
                              : todayDone
                                ? "Completed today"
                                : "Daily Yes / No"}
                          </span>
                          {habit.is_archived && (
                            <Badge variant="outline" className="text-xs font-normal">
                              Archived
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!habit.is_archived && isNumeric && (
                        <div className="flex items-center gap-1 rounded-lg border bg-background p-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            disabled={isRowPending || todayValue <= 0}
                            onClick={() =>
                              handleLogChange(habit, todayValue - 1)
                            }
                            aria-label={`Decrease ${habit.title}`}
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <span className="min-w-7 text-center text-sm font-medium tabular-nums">
                            {isRowPending ? (
                              <Loader2 className="mx-auto size-3.5 animate-spin" />
                            ) : (
                              todayValue
                            )}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            disabled={isRowPending}
                            onClick={() =>
                              handleLogChange(habit, todayValue + 1)
                            }
                            aria-label={`Increase ${habit.title}`}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                      )}

                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 shrink-0"
                              disabled={isRowPending}
                              aria-label={`Actions for ${habit.title}`}
                            />
                          }
                        >
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => setEditingHabit(habit)}
                          >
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
                            Delete permanently
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  {!habit.is_archived && isNumeric && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          todayDone ? "bg-emerald-600" : "bg-primary"
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}

                  {!habit.is_archived && last7Days.length > 0 && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] text-muted-foreground">
                        Last 7 days
                      </span>
                      <div
                        className="flex items-center gap-1.5"
                        aria-label={`Last 7 days for ${habit.title}`}
                      >
                        {last7Days.map((day) => (
                          <div
                            key={day.date}
                            title={`${day.date}: ${day.value}/${habit.target_value}${
                              day.done ? " (Done)" : ""
                            }`}
                            className="flex flex-col items-center gap-0.5"
                          >
                            <span
                              className={`block size-3 rounded-full border ${
                                day.done
                                  ? "border-emerald-600 bg-emerald-600"
                                  : day.value > 0
                                    ? "border-amber-500 bg-amber-500/40"
                                    : day.isToday
                                      ? "border-primary/60 bg-background"
                                      : "border-border bg-muted"
                              }`}
                            />
                            <span
                              className={`text-[10px] leading-none ${
                                day.isToday
                                  ? "font-semibold text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {day.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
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
              This permanently removes{" "}
              <span className="font-medium text-foreground">
                {deletingHabit?.title}
              </span>{" "}
              and all of its <code>habit_logs</code> rows (via{" "}
              <code>ON DELETE CASCADE</code>). Want to keep history instead?
              Choose <strong>Archive</strong>.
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
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
