import Link from "next/link";
import { Flame, LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

type AppHeaderProps = {
  activeTab: "habits" | "files";
};

export function AppHeader({ activeTab }: AppHeaderProps) {
  const isFiles = activeTab === "files";

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 transition-opacity hover:opacity-80"
          >
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Flame className="size-3.5" strokeWidth={2.25} />
            </span>
            <span className="hidden font-heading text-sm font-semibold tracking-tight sm:inline">
              Habit Tracker
            </span>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Main navigation">
            <Link
              href="/"
              className={`relative rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                !isFiles
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Habits
              {!isFiles && (
                <span className="absolute inset-x-3 -bottom-[11px] h-[2px] rounded-full bg-primary" />
              )}
            </Link>
            <Link
              href="/files"
              className={`relative rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                isFiles
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Files
              {isFiles && (
                <span className="absolute inset-x-3 -bottom-[11px] h-[2px] rounded-full bg-primary" />
              )}
            </Link>
          </nav>
        </div>

        <form action={signOut}>
          <Button
            variant="ghost"
            size="sm"
            type="submit"
            className="text-muted-foreground hover:text-foreground"
          >
            <LogOut className="mr-1.5 size-3.5" />
            Sign out
          </Button>
        </form>
      </div>
    </header>
  );
}
