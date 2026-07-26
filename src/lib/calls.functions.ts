import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const InputSchema = z.object({
  roomName: z.string().min(3).max(60).regex(/^[a-zA-Z0-9-_]+$/),
});

/**
 * Create (or reuse) a Daily.co room and mint a short-lived meeting token
 * for the current user. The client uses these to join the call.
 */
export const createCallRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => InputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const apiKey = process.env.DAILY_API_KEY;
    if (!apiKey) throw new Error("Video calls aren't set up yet. Add DAILY_API_KEY.");

    const auth = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
    const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 2; // 2h

    // Try to fetch existing room; create if missing.
    let roomUrl: string | null = null;
    const existing = await fetch(`https://api.daily.co/v1/rooms/${data.roomName}`, { headers: auth });
    if (existing.ok) {
      const r = await existing.json();
      roomUrl = r.url;
    } else {
      const created = await fetch("https://api.daily.co/v1/rooms", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          name: data.roomName,
          privacy: "private",
          properties: { exp, enable_screenshare: true, enable_chat: false, start_video_off: false, start_audio_off: false },
        }),
      });
      if (!created.ok) throw new Error(`Failed to create room: ${await created.text()}`);
      const r = await created.json();
      roomUrl = r.url;
    }

    const tokenRes = await fetch("https://api.daily.co/v1/meeting-tokens", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ properties: { room_name: data.roomName, user_id: context.userId, exp } }),
    });
    if (!tokenRes.ok) throw new Error(`Failed to mint token: ${await tokenRes.text()}`);
    const { token } = await tokenRes.json();

    return { url: roomUrl!, token: token as string };
  });
