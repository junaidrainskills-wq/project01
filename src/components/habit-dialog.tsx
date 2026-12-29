"use client";

import { useActionState, useState } from "react";
import { CheckSquare, Hash, Loader2 } from "lucide-react";
import {
  createHabit,
  updateHabit,
  type HabitActionResult,
} from "@/app/habits/actions";
import type { Habit, HabitType } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const initialState: HabitActionResult = {
  error: null,
  success: false,
};

type HabitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  habit?: Habit | null;
};

export function HabitDialog({ open, onOpenChange, habit }: HabitDialogProps) {
  const isEdit = Boolean(habit);
  const [type, setType] = useState<HabitType>(habit?.type ?? "boolean");

  async function handleAction(
    prevState: HabitActionResult,
    formData: FormData
  ): Promise<HabitActionResult> {
    formData.set("type", type);
    const result = habit
      ? await updateHabit(habit.id, prevState, formData)
      : await createHabit(prevState, formData);

    if (result.success) {
      onOpenChange(false);
    }
    return result;
  }

  const [state, formAction, isPending] = useActionState(
    handleAction,
    initialState
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit habit" : "New daily habit"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update your habit details. Past check-ins stay linked to this habit."
              : "Pick a simple Yes/No habit or a daily numeric target."}
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="habit-title">Habit name</Label>
            <Input
              id="habit-title"
              name="title"
              defaultValue={habit?.title ?? ""}
              placeholder="e.g., Read 20 pages, Drink water"
              maxLength={80}
              required
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label>Tracking type</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType("boolean")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-all ${
                  type === "boolean"
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <CheckSquare className="size-4" />
                Yes / No
              </button>
              <button
                type="button"
                onClick={() => setType("numeric")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-all ${
                  type === "numeric"
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <Hash className="size-4" />
                Numeric goal
              </button>
            </div>
          </div>

          {type === "numeric" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="habit-target">Daily target</Label>
                <Input
                  id="habit-target"
                  name="target_value"
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  defaultValue={habit?.type === "numeric" ? habit.target_value : 8}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="habit-unit">Unit (optional)</Label>
                <Input
                  id="habit-unit"
                  name="unit"
                  defaultValue={habit?.unit ?? ""}
                  placeholder="glasses, pages"
                  maxLength={24}
                />
              </div>
            </div>
          )}

          {state.error && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              {isEdit ? "Save changes" : "Create habit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
