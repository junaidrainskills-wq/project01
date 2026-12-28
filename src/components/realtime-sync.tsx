"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";

type RealtimeTable = "habits" | "habit_logs" | "user_files";

type RealtimeSyncProps = {
  userId: string;
  tables: RealtimeTable[];
};

/**
 * Subscribes to Supabase Realtime (`postgres_changes`) for the current user's rows.
 * - Explicitly attaches the session JWT via `realtime.setAuth()` so RLS evaluates
 *   `auth.uid()` correctly on the WebSocket connection.
 * - Uses a unique channel name per mount so multiple tabs & React StrictMode
 *   don't collide.
 * - On any INSERT/UPDATE/DELETE, calls `router.refresh()` so Server Components stay
 *   the single source of truth across tabs and devices.
 */
export function RealtimeSync({ userId, tables }: RealtimeSyncProps) {
  const router = useRouter();
  const [isLive, setIsLive] = useState(false);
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

      activeChannel = channel.subscribe((status) => {
        if (!isCancelled) {
          setIsLive(status === "SUBSCRIBED");
        }
      });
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

  return (
    <Badge
      variant="outline"
      className="gap-1.5 text-xs font-normal"
      title={
        isLive
          ? "Connected to Supabase Realtime — changes sync live across tabs"
          : "Connecting to Supabase Realtime..."
      }
    >
      <span
        className={`block size-2 rounded-full ${
          isLive ? "animate-pulse bg-emerald-500" : "bg-muted-foreground/50"
        }`}
      />
      {isLive ? "Live" : "Connecting"}
    </Badge>
  );
}
