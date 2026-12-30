import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { SAFE_IMAGE_MIMES, STORAGE_BUCKET } from "@/lib/storage-constants";
import type { UserFile, UserFileWithUrl } from "@/lib/types";
import { AppHeader } from "@/components/app-header";
import { FileVault } from "@/components/file-vault";
import { HabitAssistant } from "@/components/habit-assistant";
import { RealtimeSync } from "@/components/realtime-sync";
import FadeContent from "@/components/FadeContent";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function FilesSkeleton() {
  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          <div className="h-8 w-44 animate-pulse rounded-md bg-muted" />
        </div>
        <div className="h-4 w-12 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-40 animate-pulse rounded-2xl border border-dashed bg-card" />
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border bg-card" />
        ))}
      </div>
    </div>
  );
}

async function FilesContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: filesData, error: filesError } = await supabase
    .from("user_files")
    .select(
      "id, user_id, storage_path, file_name, mime_type, size_bytes, created_at"
    )
    .order("created_at", { ascending: false });

  if (filesError) {
    return (
      <Card className="border-destructive/30 bg-destructive/5">
        <CardHeader>
          <CardTitle className="text-base text-destructive">
            Could not load files
          </CardTitle>
          <CardDescription className="text-destructive/90">
            {filesError.message}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const rawFiles: UserFile[] = (filesData ?? []) as UserFile[];

  // Batch-create short-lived signed URLs (1 hr) only for safe image thumbnails
  const imagePaths = rawFiles
    .filter((f) => SAFE_IMAGE_MIMES.has(f.mime_type))
    .map((f) => f.storage_path);

  const signedUrlMap = new Map<string, string>();
  if (imagePaths.length > 0) {
    const { data: signedData } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrls(imagePaths, 3600);

    for (const item of signedData ?? []) {
      if (item.path && item.signedUrl) {
        signedUrlMap.set(item.path, item.signedUrl);
      }
    }
  }

  const files: UserFileWithUrl[] = rawFiles.map((f) => ({
    ...f,
    signedUrl: signedUrlMap.get(f.storage_path) ?? null,
  }));

  return (
    <div className="space-y-8">
      <FadeContent trigger="mount" duration={450} blur={4}>
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" />
            Private Vault
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Files
          </h1>
        </div>
      </FadeContent>
      <RealtimeSync userId={user.id} tables={["user_files"]} />

      <FadeContent trigger="scroll" duration={500} delay={0.08} blur={4} once>
        <FileVault userId={user.id} files={files} />
      </FadeContent>
    </div>
  );
}

export default function FilesPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader activeTab="files" />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<FilesSkeleton />}>
          <FilesContent />
        </Suspense>
      </main>
      <HabitAssistant />
    </div>
  );
}
