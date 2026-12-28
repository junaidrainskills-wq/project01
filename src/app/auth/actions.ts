"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = {
  error: string | null;
  message: string | null;
};

export async function signIn(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Please enter both email and password.", message: null };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: error.message, message: null };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signUp(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const displayName = String(formData.get("display_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const timezone = String(formData.get("timezone") ?? "UTC").trim() || "UTC";

  if (!email || !password) {
    return { error: "Email and password are required.", message: null };
  }

  if (password.length < 6) {
    return {
      error: "Password must be at least 6 characters.",
      message: null,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Saved to auth.users.raw_user_meta_data -> copied into public.profiles
      // by our Postgres trigger `handle_new_user()`!
      data: {
        display_name: displayName || email.split("@")[0],
        timezone,
      },
    },
  });

  if (error) {
    return { error: error.message, message: null };
  }

  // If "Confirm email" is still turned ON in Supabase Auth settings,
  // `data.session` will be null until the user clicks the confirmation link.
  if (!data.session) {
    return {
      error: null,
      message:
        "Account created! Turn off 'Confirm email' in Supabase Auth settings for instant v1 login, or check your email inbox.",
    };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
