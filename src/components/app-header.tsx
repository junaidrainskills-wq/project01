import Link from "next/link";
import { Flame, FolderLock, LayoutDashboard, LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

type AppHeaderProps = {
  activeTab: "habits" | "files";
};

export function AppHeader({ activeTab }: AppHeaderProps) {
  const isFiles = activeTab === "files";

  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Flame className="size-4" />
            </div>
            <span className="hidden text-lg font-semibold tracking-tight sm:inline">
              Smart Habit Tracker
            </span>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Main navigation">
            <Link
              href="/"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
                !isFiles
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`}
            >
              <LayoutDashboard className="size-4" />
              Habits
            </Link>
            <Link
              href="/files"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
                isFiles
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`}
            >
              <FolderLock className="size-4" />
              Files
            </Link>
          </nav>
        </div>

        <form action={signOut}>
          <Button variant="outline" size="sm" type="submit">
            <LogOut className="mr-2 size-4" />
            Sign out
          </Button>
        </form>
      </div>
    </header>
  );
}
