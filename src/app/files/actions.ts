"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { STORAGE_BUCKET } from "@/lib/storage-constants";
import { firstZodError, recordFileSchema, uuidSchema } from "@/lib/validation";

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

  const parsed = recordFileSchema.safeParse(input);
  if (!parsed.success) {
    return { error: firstZodError(parsed.error), success: false };
  }

  // Enforce folder ownership in code too (mirrors Storage & DB RLS)
  const expectedPrefix = `${user.id}/`;
  if (!parsed.data.storage_path.startsWith(expectedPrefix)) {
    return { error: "Invalid storage path.", success: false };
  }

  const { error } = await supabase.from("user_files").insert({
    user_id: user.id,
    storage_path: parsed.data.storage_path,
    file_name: parsed.data.file_name,
    mime_type: parsed.data.mime_type || "application/octet-stream",
    size_bytes: Math.round(parsed.data.size_bytes),
  });

  if (error) {
    console.error("recordUploadedFile failed:", error.message);
    // Best-effort cleanup so we don't leave an orphan object in Storage
    await supabase.storage
      .from(STORAGE_BUCKET)
      .remove([parsed.data.storage_path]);
    return { error: "Could not save file record. Please try again.", success: false };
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
  if (!uuidSchema.safeParse(fileId).success) {
    return { url: null, error: "Invalid file ID." };
  }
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
    if (error) console.error("createSignedUrl failed:", error.message);
    return { url: null, error: "Could not create signed URL." };
  }

  return { url: data.signedUrl, error: null };
}

/**
 * Deletes both the binary object from Supabase Storage and its row in public.user_files.
 */
export async function deleteUserFile(fileId: string): Promise<FileActionResult> {
  if (!uuidSchema.safeParse(fileId).success) {
    return { error: "Invalid file ID.", success: false };
  }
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
    console.error("deleteUserFile storage remove failed:", storageError.message);
    return { error: "Could not delete file. Please try again.", success: false };
  }

  const { error: dbError } = await supabase
    .from("user_files")
    .delete()
    .eq("id", file.id)
    .eq("user_id", user.id);

  if (dbError) {
    console.error("deleteUserFile db delete failed:", dbError.message);
    return { error: "Could not delete file record. Please try again.", success: false };
  }

  revalidatePath("/files");
  return { error: null, success: true };
}
