"use client";

import { useActionState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Flame } from "lucide-react";
import {
  signIn,
  signInWithGoogle,
  signUp,
  type AuthActionState,
} from "@/app/auth/actions";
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
  const [isGooglePending, startGoogleTransition] = useTransition();

  function handleGoogleSignIn() {
    startGoogleTransition(async () => {
      await signInWithGoogle();
    });
  }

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
          <Button
            type="submit"
            className="w-full"
            disabled={isPending || isGooglePending}
          >
            {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            {isSignup ? "Create account" : "Sign in"}
          </Button>

          <div className="relative my-0.5 flex w-full items-center">
            <span className="w-full border-t border-border/80" />
            <span className="shrink-0 px-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">
              or
            </span>
            <span className="w-full border-t border-border/80" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={isPending || isGooglePending}
            onClick={handleGoogleSignIn}
          >
            {isGooglePending ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <svg
                className="mr-2 size-4"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
            )}
            Continue with Google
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
