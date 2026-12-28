import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { SAFE_IMAGE_MIMES, STORAGE_BUCKET } from "@/lib/storage-constants";
import type { UserFile, UserFileWithUrl } from "@/lib/types";
import { AppHeader } from "@/components/app-header";
import { FileVault } from "@/components/file-vault";
import { RealtimeSync } from "@/components/realtime-sync";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function FilesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-7 w-44 animate-pulse rounded-md bg-muted" />
        <div className="h-4 w-80 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="h-44 animate-pulse rounded-xl border-2 border-dashed bg-muted/40" />
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <Card key={i}>
            <CardContent className="h-28 animate-pulse py-4" />
          </Card>
        ))}
      </div>
    </div>
  );
}

async function FilesContent() {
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">File Vault</h1>
          <p className="text-sm text-muted-foreground">
            Upload images, videos, PDFs, or any file into your private Supabase
            Storage bucket.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RealtimeSync userId={user.id} tables={["user_files"]} />
          <Badge variant="secondary" className="gap-1">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            Private · Signed URLs
          </Badge>
        </div>
      </div>

      <FileVault userId={user.id} files={files} />
    </div>
  );
}

export default function FilesPage() {
  return (
    <div className="min-h-screen bg-muted/30">
      <AppHeader activeTab="files" />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <Suspense fallback={<FilesSkeleton />}>
          <FilesContent />
        </Suspense>
      </main>
    </div>
  );
}
