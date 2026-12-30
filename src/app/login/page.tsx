import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

async function LoginContent({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const initialError =
    params.error === "confirm_failed"
      ? "That confirmation link is invalid or has expired. Please try signing in or create a new account."
      : params.error === "oauth_failed"
        ? "Could not sign in with Google. Please try again."
        : null;

  return <AuthForm mode="login" initialError={initialError} />;
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Suspense fallback={<AuthForm mode="login" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
