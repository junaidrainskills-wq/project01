"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type RealtimeTable = "habits" | "habit_logs" | "user_files";

type RealtimeSyncProps = {
  userId: string;
  tables: RealtimeTable[];
};

/**
 * Subscribes silently to Supabase Realtime (`postgres_changes`) for the current user's rows.
 * - Explicitly attaches the session JWT via `realtime.setAuth()` so RLS evaluates
 *   `auth.uid()` correctly on the WebSocket connection.
 * - Uses a unique channel name per mount so multiple tabs & React StrictMode
 *   don't collide.
 * - On any INSERT/UPDATE/DELETE, calls `router.refresh()` so Server Components stay
 *   the single source of truth across tabs and devices.
 */
export function RealtimeSync({ userId, tables }: RealtimeSyncProps) {
  const router = useRouter();
  const tableKey = tables.join(",");

  useEffect(() => {
    const supabase = createClient();
    const tableList = tableKey.split(",").filter(Boolean) as RealtimeTable[];
    let isCancelled = false;
    let activeChannel: ReturnType<typeof supabase.channel> | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        if (!isCancelled) {
          router.refresh();
        }
      }, 150);
    };

    async function setup() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (isCancelled) return;

      if (session?.access_token) {
        await supabase.realtime.setAuth(session.access_token);
      }

      if (isCancelled) return;

      const channelName = `live-${userId}-${tableList.join("-")}-${crypto.randomUUID()}`;
      let channel = supabase.channel(channelName);

      for (const table of tableList) {
        channel = channel.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table,
            filter: `user_id=eq.${userId}`,
          },
          () => {
            scheduleRefresh();
          }
        );
      }

      activeChannel = channel.subscribe();
    }

    void setup();

    return () => {
      isCancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (activeChannel) {
        void supabase.removeChannel(activeChannel);
      }
    };
  }, [userId, tableKey, router]);

  return null;
}
