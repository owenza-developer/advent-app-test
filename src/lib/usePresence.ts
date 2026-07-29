import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// Lightweight presence: uses a single shared Supabase Realtime channel.
// Anyone subscribed sees which user_ids are currently online.

type PresenceState = Record<string, { user_id: string; online_at: string }[]>;

let sharedChannel: ReturnType<typeof supabase.channel> | null = null;
let onlineIds = new Set<string>();
const listeners = new Set<(ids: Set<string>) => void>();

function notify() {
  listeners.forEach((l) => l(new Set(onlineIds)));
}

async function ensureChannel(userId: string) {
  if (sharedChannel) return sharedChannel;
  const ch = supabase.channel("presence:global", {
    config: { presence: { key: userId } },
  });
  ch.on("presence", { event: "sync" }, () => {
    const state = ch.presenceState() as PresenceState;
    onlineIds = new Set(Object.keys(state));
    notify();
  });
  ch.subscribe(async (status) => {
    if (status === "SUBSCRIBED") {
      await ch.track({ user_id: userId, online_at: new Date().toISOString() });
    }
  });
  sharedChannel = ch;
  return ch;
}

export function usePresence(currentUserId: string | null | undefined) {
  const [ids, setIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUserId) return;
    ensureChannel(currentUserId);
    listeners.add(setIds);
    setIds(new Set(onlineIds));
    return () => {
      listeners.delete(setIds);
    };
  }, [currentUserId]);

  return {
    online: ids,
    isOnline: (id?: string | null) => !!id && ids.has(id),
  };
}
