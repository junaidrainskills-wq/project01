"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2, Flame } from "lucide-react";
import { signIn, signUp, type AuthActionState } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const initialState: AuthActionState = {
  error: null,
  message: null,
};

type AuthFormProps = {
  mode: "login" | "signup";
  initialError?: string | null;
};

export function AuthForm({ mode, initialError = null }: AuthFormProps) {
  const isSignup = mode === "signup";
  async function handleAction(
    prevState: AuthActionState,
    formData: FormData
  ): Promise<AuthActionState> {
    if (isSignup) {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) {
        formData.set("timezone", detected);
      }
    }
    return isSignup
      ? await signUp(prevState, formData)
      : await signIn(prevState, formData);
  }

  const [state, formAction, isPending] = useActionState(handleAction, {
    ...initialState,
    error: initialError,
  });

  return (
    <Card className="w-full max-w-sm rounded-2xl border-border/80 shadow-sm">
      <CardHeader className="space-y-3 pb-4 text-center">
        <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
          <Flame className="size-5" strokeWidth={2.25} />
        </div>
        <div className="space-y-1">
          <CardTitle className="font-heading text-2xl font-semibold tracking-tight">
            {isSignup ? "Create your account" : "Welcome back"}
          </CardTitle>
          <CardDescription className="text-sm">
            {isSignup
              ? "Start building steady daily habits."
              : "Sign in to check off today's habits."}
          </CardDescription>
        </div>
      </CardHeader>

      <form action={formAction}>
        <CardContent className="space-y-4">
          {isSignup && (
            <div className="space-y-1.5">
              <Label htmlFor="display_name">Name</Label>
              <Input
                id="display_name"
                name="display_name"
                type="text"
                placeholder="Junaid"
                autoComplete="name"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder={isSignup ? "At least 6 characters" : "Your password"}
              autoComplete={isSignup ? "new-password" : "current-password"}
              minLength={isSignup ? 6 : undefined}
              required
            />
          </div>

          {state.error && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          )}

          {state.message && (
            <p className="rounded-lg border border-primary/25 bg-accent px-3 py-2 text-sm text-accent-foreground">
              {state.message}
            </p>
          )}
        </CardContent>

        <CardFooter className="flex flex-col gap-3 pt-4">
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            {isSignup ? "Create account" : "Sign in"}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            {isSignup ? "Already have an account? " : "New here? "}
            <Link
              href={isSignup ? "/login" : "/signup"}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {isSignup ? "Sign in" : "Create one"}
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
