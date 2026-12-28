"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  ExternalLink,
  Eye,
  File as FileIcon,
  FileText,
  Film,
  ImageIcon,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  deleteUserFile,
  getSignedFileUrl,
  recordUploadedFile,
} from "@/app/files/actions";
import type { UserFileWithUrl } from "@/lib/types";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  MAX_FILE_SIZE_BYTES,
  SAFE_IMAGE_MIMES,
  STORAGE_BUCKET,
} from "@/lib/storage-constants";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

function getFileCategory(mime: string): "image" | "video" | "pdf" | "other" {
  if (SAFE_IMAGE_MIMES.has(mime)) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/pdf") return "pdf";
  return "other";
}

type FileVaultProps = {
  userId: string;
  files: UserFileWithUrl[];
};

export function FileVault({ userId, files }: FileVaultProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{
    file: UserFileWithUrl;
    url: string;
  } | null>(null);
  const [deletingFile, setDeletingFile] = useState<UserFileWithUrl | null>(null);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setIsUploading(true);

    const supabase = createClient();

    try {
      for (const file of Array.from(fileList)) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          setError(`"${file.name}" exceeds the 50 MB limit.`);
          continue;
        }

        const safeName = sanitizeFileName(file.name);
        // Folder prefix MUST be `<userId>/` to pass Storage RLS!
        const storagePath = `${userId}/${crypto.randomUUID()}-${safeName}`;
        const mimeType = file.type || "application/octet-stream";

        const { error: uploadError } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(storagePath, file, {
            contentType: mimeType,
            upsert: false,
          });

        if (uploadError) {
          setError(`Upload failed for "${file.name}": ${uploadError.message}`);
          continue;
        }

        const recordResult = await recordUploadedFile({
          storage_path: storagePath,
          file_name: file.name,
          mime_type: mimeType,
          size_bytes: file.size,
        });

        if (recordResult.error) {
          setError(recordResult.error);
        }
      }
      router.refresh();
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function handleOpen(file: UserFileWithUrl) {
    setError(null);
    setBusyFileId(file.id);
    startTransition(async () => {
      const { url, error: urlError } = await getSignedFileUrl(file.id, false);
      setBusyFileId(null);
      if (urlError || !url) {
        setError(urlError ?? "Could not open file.");
        return;
      }

      const category = getFileCategory(file.mime_type);
      if (category === "image" || category === "video") {
        setPreviewFile({ file, url });
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    });
  }

  function handleDownload(file: UserFileWithUrl) {
    setError(null);
    setBusyFileId(file.id);
    startTransition(async () => {
      const { url, error: urlError } = await getSignedFileUrl(file.id, true);
      setBusyFileId(null);
      if (urlError || !url) {
        setError(urlError ?? "Could not download file.");
        return;
      }
      window.open(url, "_blank", "noopener,noreferrer");
    });
  }

  function handleConfirmDelete() {
    if (!deletingFile) return;
    setError(null);
    setBusyFileId(deletingFile.id);
    startTransition(async () => {
      const result = await deleteUserFile(deletingFile.id);
      setBusyFileId(null);
      if (result.error) {
        setError(result.error);
      } else {
        setDeletingFile(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border bg-background hover:border-primary/50"
        }`}
      >
        <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          {isUploading ? (
            <Loader2 className="size-6 animate-spin text-primary" />
          ) : (
            <UploadCloud className="size-6" />
          )}
        </div>

        <p className="mt-3 text-sm font-medium">
          {isUploading
            ? "Uploading to your private vault..."
            : "Drag & drop files here, or browse"}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Images, videos, PDFs, or any file up to 50 MB. Stored privately in{" "}
          <code>user-files</code> under your user folder.
        </p>

        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
          disabled={isUploading}
        />

        <Button
          type="button"
          size="sm"
          className="mt-4"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          {isUploading && <Loader2 className="mr-2 size-4 animate-spin" />}
          Choose files
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {files.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="items-center text-center">
            <CardTitle className="text-base">No files uploaded yet</CardTitle>
            <CardDescription className="max-w-sm">
              Upload an image, video, or PDF above — then check{" "}
              <strong>Supabase Dashboard → Storage → user-files</strong> to see
              it stored inside your private <code>{userId.slice(0, 8)}…/</code>{" "}
              folder.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {files.map((file) => {
            const category = getFileCategory(file.mime_type);
            const isBusy = isPending && busyFileId === file.id;

            return (
              <Card key={file.id} className="overflow-hidden">
                <CardContent className="flex flex-col gap-3 p-4">
                  <div className="flex items-start gap-3">
                    {category === "image" && file.signedUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={file.signedUrl}
                        alt={file.file_name}
                        className="size-12 shrink-0 rounded-lg border object-cover"
                      />
                    ) : (
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        {category === "image" ? (
                          <ImageIcon className="size-5" />
                        ) : category === "video" ? (
                          <Film className="size-5" />
                        ) : category === "pdf" ? (
                          <FileText className="size-5" />
                        ) : (
                          <FileIcon className="size-5" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-sm font-medium leading-tight"
                        title={file.file_name}
                      >
                        {file.file_name}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className="text-[11px] font-normal uppercase"
                        >
                          {category}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatBytes(file.size_bytes)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 border-t pt-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleOpen(file)}
                    >
                      {isBusy ? (
                        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                      ) : category === "image" || category === "video" ? (
                        <Eye className="mr-1.5 size-3.5" />
                      ) : (
                        <ExternalLink className="mr-1.5 size-3.5" />
                      )}
                      {category === "image" || category === "video"
                        ? "Preview"
                        : "Open"}
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={isBusy}
                      onClick={() => handleDownload(file)}
                      aria-label={`Download ${file.file_name}`}
                    >
                      <Download className="size-4" />
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive hover:text-destructive"
                      disabled={isBusy}
                      onClick={() => setDeletingFile(file)}
                      aria-label={`Delete ${file.file_name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="truncate pr-6">
              {previewFile?.file.file_name}
            </DialogTitle>
            <DialogDescription>
              Served via a private, 1-hour signed URL from Supabase Storage.
            </DialogDescription>
          </DialogHeader>
          {previewFile &&
            getFileCategory(previewFile.file.mime_type) === "image" && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewFile.url}
                alt={previewFile.file.file_name}
                className="max-h-[65vh] w-full rounded-lg object-contain"
              />
            )}
          {previewFile &&
            getFileCategory(previewFile.file.mime_type) === "video" && (
              <video
                src={previewFile.url}
                controls
                className="max-h-[65vh] w-full rounded-lg bg-black"
              />
            )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deletingFile)}
        onOpenChange={(open) => {
          if (!open) setDeletingFile(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete file permanently?</DialogTitle>
            <DialogDescription>
              Removes{" "}
              <span className="font-medium text-foreground">
                {deletingFile?.file_name}
              </span>{" "}
              from both <code>storage.objects</code> and{" "}
              <code>public.user_files</code>.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeletingFile(null)}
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
              Delete file
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
