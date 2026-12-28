"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MAX_FILE_SIZE_BYTES, STORAGE_BUCKET } from "@/lib/storage-constants";

export type FileActionResult = {
  error: string | null;
  success: boolean;
};

export type RecordUploadedFileInput = {
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
};

/**
 * Records metadata for a file that the authenticated browser uploaded
 * directly to Supabase Storage (bypasses Next.js's 1 MB Server Action body limit).
 * If the database insert fails, cleans up the orphaned storage object.
 */
export async function recordUploadedFile(
  input: RecordUploadedFileInput
): Promise<FileActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  const trimmedName = input.file_name.trim().slice(0, 255);
  if (!trimmedName) {
    return { error: "File name is required.", success: false };
  }

  // Enforce folder ownership in code too (mirrors Storage & DB RLS)
  const expectedPrefix = `${user.id}/`;
  if (!input.storage_path.startsWith(expectedPrefix)) {
    return { error: "Invalid storage path.", success: false };
  }

  if (
    !Number.isFinite(input.size_bytes) ||
    input.size_bytes < 0 ||
    input.size_bytes > MAX_FILE_SIZE_BYTES
  ) {
    return {
      error: "File must be 50 MB or smaller.",
      success: false,
    };
  }

  const { error } = await supabase.from("user_files").insert({
    user_id: user.id,
    storage_path: input.storage_path,
    file_name: trimmedName,
    mime_type: input.mime_type || "application/octet-stream",
    size_bytes: Math.round(input.size_bytes),
  });

  if (error) {
    // Best-effort cleanup so we don't leave an orphan object in Storage
    await supabase.storage.from(STORAGE_BUCKET).remove([input.storage_path]);
    return { error: error.message, success: false };
  }

  revalidatePath("/files");
  return { error: null, success: true };
}

/**
 * Generates a fresh 1-hour signed URL for an authenticated user's own file.
 */
export async function getSignedFileUrl(
  fileId: string,
  download = false
): Promise<{ url: string | null; error: string | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { url: null, error: "You must be signed in." };
  }

  const { data: file, error: fileError } = await supabase
    .from("user_files")
    .select("storage_path, file_name")
    .eq("id", fileId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fileError || !file) {
    return { url: null, error: "File not found." };
  }

  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(file.storage_path, 3600, {
      download: download ? file.file_name : false,
    });

  if (error || !data?.signedUrl) {
    return { url: null, error: error?.message ?? "Could not create signed URL." };
  }

  return { url: data.signedUrl, error: null };
}

/**
 * Deletes both the binary object from Supabase Storage and its row in public.user_files.
 */
export async function deleteUserFile(fileId: string): Promise<FileActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in.", success: false };
  }

  const { data: file, error: fetchError } = await supabase
    .from("user_files")
    .select("id, storage_path")
    .eq("id", fileId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !file) {
    return { error: "File not found.", success: false };
  }

  const { error: storageError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .remove([file.storage_path]);

  if (storageError) {
    return { error: storageError.message, success: false };
  }

  const { error: dbError } = await supabase
    .from("user_files")
    .delete()
    .eq("id", file.id)
    .eq("user_id", user.id);

  if (dbError) {
    return { error: dbError.message, success: false };
  }

  revalidatePath("/files");
  return { error: null, success: true };
}
