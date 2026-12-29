import { z } from "zod";
import { MAX_FILE_SIZE_BYTES } from "./storage-constants";

export const uuidSchema = z.string().uuid("Invalid ID format.");

export const habitFieldsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Habit name must be between 1 and 80 characters.")
    .max(80, "Habit name must be between 1 and 80 characters."),
  type: z.enum(["boolean", "numeric"]).default("boolean"),
  target_value: z.coerce
    .number()
    .int("Target must be a whole number between 1 and 10,000.")
    .min(1, "Target must be a whole number between 1 and 10,000.")
    .max(10000, "Target must be a whole number between 1 and 10,000.")
    .default(1),
  unit: z
    .string()
    .trim()
    .max(24, "Unit must be 24 characters or fewer.")
    .nullable()
    .optional(),
});

export const habitBatchSchema = z
  .array(habitFieldsSchema)
  .min(1, "Select at least one habit to add.")
  .max(10, "You can add up to 10 habits at a time.");

export const recordFileSchema = z.object({
  storage_path: z.string().trim().min(1, "Storage path is required.").max(512),
  file_name: z
    .string()
    .trim()
    .min(1, "File name is required.")
    .max(255, "File name must be 255 characters or fewer."),
  mime_type: z
    .string()
    .trim()
    .max(128)
    .default("application/octet-stream"),
  size_bytes: z
    .number()
    .finite()
    .min(0, "Invalid file size.")
    .max(MAX_FILE_SIZE_BYTES, "File must be 50 MB or smaller."),
});

export const assistantMessageInputSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a message.")
    .max(1000, "Message must be 1000 characters or fewer."),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input.";
}
