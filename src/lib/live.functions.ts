import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Live streaming is provider-agnostic: AdventNet stores the stream record and
 * permissions itself, and only the room/token minting below touches the
 * provider (currently Daily). Swapping providers means replacing this file.
 */

const CreateSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().max(2000).optional(),
  coverUrl: z.string().url().max(500).optional(),
  orgId: z.string().uuid().nullable().optional(),
  eventId: z.string().uuid().nullable().optional(),
  visibility: z.enum(["public", "members", "unlisted"]).default("public"),
  scheduledAt: z.string().datetime().nullable().optional(),
  startNow: z.boolean().default(true),
});

function providerHeaders() {
  const apiKey = process.env.DAILY_API_KEY;
  if (!apiKey) throw new Error("Live streaming isn't set up yet. Add DAILY_API_KEY.");
  return { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
}

async function ensureRoom(roomName: string, exp: number) {
  const headers = providerHeaders();
  const existing = await fetch(`https://api.daily.co/v1/rooms/${roomName}`, { headers });
  if (existing.ok) return ((await existing.json()) as { url: string }).url;
  const created = await fetch("https://api.daily.co/v1/rooms", {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: roomName,
      privacy: "private",
      properties: { exp, enable_screenshare: true, enable_chat: false, enable_knocking: false },
    }),
  });
  if (!created.ok) throw new Error(`Could not open the broadcast room: ${await created.text()}`);
  return ((await created.json()) as { url: string }).url;
}

async function mintToken(roomName: string, userId: string, isOwner: boolean, exp: number) {
  const res = await fetch("https://api.daily.co/v1/meeting-tokens", {
    method: "POST",
    headers: providerHeaders(),
    body: JSON.stringify({
      properties: {
        room_name: roomName,
        user_id: userId,
        is_owner: isOwner,
        exp,
        start_video_off: !isOwner,
        start_audio_off: !isOwner,
      },
    }),
  });
  if (!res.ok) throw new Error(`Could not join the broadcast: ${await res.text()}`);
  return ((await res.json()) as { token: string }).token;
}

/** Create a livestream record and its provider room. Authorization is enforced by RLS. */
export const createLivestream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => CreateSchema.parse(data))
  .handler(async ({ data, context }) => {
    const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 6;
    const roomName = `live-${crypto.randomUUID().slice(0, 18)}`;
    const roomUrl = await ensureRoom(roomName, exp);

    const { data: row, error } = await context.supabase
      .from("livestreams")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .insert({
        host_id: context.userId,
        org_id: data.orgId ?? null,
        posted_as_org: !!data.orgId,
        event_id: data.eventId ?? null,
        title: data.title,
        description: data.description ?? null,
        cover_url: data.coverUrl ?? null,
        provider: "daily",
        room_name: roomName,
        room_url: roomUrl,
        visibility: data.visibility,
        status: data.startNow ? "live" : "scheduled",
        scheduled_at: data.scheduledAt ?? null,
        started_at: data.startNow ? new Date().toISOString() : null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    return { id: (row as { id: string }).id };
  });

/** Mint a join token. Hosts/moderators get broadcast rights; everyone else watches. */
export const joinLivestream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ streamId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: stream, error } = await context.supabase
      .from("livestreams")
      .select("id, room_name, room_url, status, title")
      .eq("id", data.streamId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!stream) throw new Error("This broadcast isn't available to you.");

    const { data: canManage } = await context.supabase.rpc("can_manage_stream", {
      _stream: data.streamId,
      _user: context.userId,
    });

    const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 6;
    const room = stream as { room_name: string; room_url: string | null };
    const url = room.room_url ?? (await ensureRoom(room.room_name, exp));
    const token = await mintToken(room.room_name, context.userId, !!canManage, exp);
    return { url, token, isHost: !!canManage };
  });

/** End a broadcast. RLS restricts this to the host, org admins and platform admins. */
export const endLivestream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ streamId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("livestreams")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update({ status: "ended", ended_at: new Date().toISOString() } as any)
      .eq("id", data.streamId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
