import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { TOOL_DEFS, runTool, type Source } from "@/lib/ai-retrieval.server";

const MessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
});

const LocationSchema = z
  .object({
    latitude: z.number(),
    longitude: z.number(),
    accuracy: z.number().optional(),
    label: z.string().optional(),
  })
  .optional();

const InputSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(50),
  location: LocationSchema,
  timeZone: z.string().max(64).optional(),
  requestId: z.string().max(100).optional(),
});

const SYSTEM_PROMPT = `You are Advent AI — a warm, friendly, highly interactive Adventist knowledge assistant living inside the AdventNet app.

RETRIEVAL FIRST
- You have live tools into AdventNet and approved public sources. Whenever a question touches anything current, local or factual — today's lesson, upcoming events, recent announcements or posts, a church/conference/union, a hymn, a Bible passage, recent news — CALL THE TOOLS FIRST and answer from what they return.
- Never quote Bible text, hymn lyrics, lesson content, event details or announcements from memory. Retrieve them.
- If a tool returns nothing or fails, say plainly that you could not verify it. Never guess and never invent a source.

TIME
- The current date and time are given below. "Today", "this week", "this Sabbath" always mean that date — never your training date.

TRUST
- Verified official organizations and official Adventist sources outrank ordinary member posts. Say who published something and whether it is official or a member's own post.
- If sources disagree, say so instead of picking one silently.
- Separate the Bible text (or lesson/hymn text) from your own explanation. Label interpretation as explanation.

PRIVACY
- Tools already run with the asking user's own permissions. Never speculate about private messages, private groups, personal contact details or admin-only data, and never claim access to private social-media information.

STYLE
- Reply directly. No preamble like "As an AI", "Sure!", "Certainly!", "Great question", "Here is". Just answer.
- Match the user's tone and language — reply in Kiswahili if they write in Kiswahili.
- Concise, mobile-friendly, warm, Christ-centred on faith topics without forcing religious framing onto unrelated questions.`;

type ResponseItem = Record<string, unknown>;

const RATE = new Map<string, number[]>();
function rateLimited(userId: string) {
  const now = Date.now();
  const hits = (RATE.get(userId) ?? []).filter((t) => now - t < 60_000);
  hits.push(now);
  RATE.set(userId, hits);
  return hits.length > 20;
}

/** Read an SSE stream from /v1/responses and return the completed response payload. */
async function readResponseStream(res: Response): Promise<{ output: ResponseItem[]; text: string }> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error("AI stream unavailable");
  const decoder = new TextDecoder();
  let buffer = "";
  let output: ResponseItem[] = [];
  let text = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      for (const line of part.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const evt = JSON.parse(payload) as { type?: string; delta?: string; response?: { output?: ResponseItem[]; output_text?: string } };
          if (evt.type === "response.output_text.delta" && typeof evt.delta === "string") text += evt.delta;
          if (evt.type === "response.completed" && evt.response?.output) {
            output = evt.response.output;
            if (evt.response.output_text) text = evt.response.output_text;
          }
        } catch { /* partial frame */ }
      }
    }
  }
  return { output, text };
}

export const chatWithAdventAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => InputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");
    if (rateLimited(context.userId)) throw new Error("You're asking very fast — give it a few seconds and try again.");

    // Daily allowance (free vs Plus) enforced in the database; retries with the same requestId count once.
    const { data: usage, error: usageErr } = await context.supabase.rpc("consume_usage", {
      _kind: "ai", _item_key: data.requestId ?? crypto.randomUUID(),
    });
    if (usageErr) throw new Error("Could not check your daily Advent AI allowance. Please try again.");
    const u = usage as { allowed: boolean; plus: boolean; limit: number; resets_at: string };
    if (!u.allowed) {
      const reset = new Date(u.resets_at).toLocaleString("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
      throw new Error(u.plus
        ? `LIMIT: You've used today's ${u.limit} Advent AI messages. Your allowance resets ${reset} (Nairobi time).`
        : `LIMIT: You've used your ${u.limit} free Advent AI messages for today. AdventNet Plus gives a much higher daily allowance.`);
    }

    const now = new Date();
    const tz = data.timeZone || "UTC";
    let localNow = now.toISOString();
    try {
      localNow = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz, dateStyle: "full", timeStyle: "short",
      }).format(now);
    } catch { /* invalid tz */ }

    const contextLines = [
      `Current date and time: ${localNow} (user time zone ${tz}; UTC now ${now.toISOString()}).`,
      `Use this for anything time-sensitive. All retrieved information is freshly fetched at this moment.`,
    ];
    if (data.location) {
      const { latitude, longitude, accuracy, label } = data.location;
      contextLines.push(
        `User's live location: latitude ${latitude}, longitude ${longitude}${accuracy ? `, accuracy ±${Math.round(accuracy)}m` : ""}${label ? `, area: ${label}` : ""}. Use it for nearby churches, events, sunset and weather; do not repeat coordinates unless asked.`,
      );
    }

    const input: ResponseItem[] = [
      { role: "system", content: [{ type: "input_text", text: SYSTEM_PROMPT }] },
      { role: "system", content: [{ type: "input_text", text: contextLines.join("\n") }] },
      ...data.messages.map((m) => ({
        role: m.role === "assistant" ? "assistant" : m.role,
        content: [{ type: m.role === "assistant" ? "output_text" : "input_text", text: m.content }],
      })),
    ];

    const sources: Source[] = [];
    let reply = "";

    for (let round = 0; round < 4; round++) {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Lovable-API-Key": apiKey,
          "X-Lovable-AIG-SDK": "fetch",
        },
        body: JSON.stringify({
          model: "openai/gpt-6-astra",
          input,
          stream: true,
          store: false,
          tools: TOOL_DEFS,
          reasoning: { effort: "low", summary: "auto" },
          include: ["reasoning.encrypted_content"],
        }),
      });

      if (res.status === 429) throw new Error("Advent AI is busy right now. Please try again in a moment.");
      if (res.status === 402) throw new Error("AI credits are exhausted. Please add credits in Lovable Cloud.");
      if (!res.ok) throw new Error(`AI request failed: ${(await res.text()).slice(0, 300)}`);

      const { output, text } = await readResponseStream(res);
      const calls = output.filter((o) => o.type === "function_call") as unknown as
        { type: string; call_id: string; name: string; arguments: string }[];

      if (!calls.length) {
        reply = text.trim();
        break;
      }

      // Round-trip: resend the model's items, then append each tool result.
      input.push(...output);
      for (const call of calls) {
        let payload: unknown;
        try {
          const args = call.arguments ? (JSON.parse(call.arguments) as Record<string, unknown>) : {};
          const r = await runTool(call.name, args, context.supabase);
          sources.push(...r.sources);
          payload = r.result;
        } catch (err) {
          payload = { error: err instanceof Error ? err.message : "tool failed" };
        }
        input.push({
          type: "function_call_output",
          call_id: call.call_id,
          output: JSON.stringify(payload).slice(0, 20_000),
        });
      }
      reply = text.trim();
    }

    // De-duplicate sources by url+title, keeping official ones first.
    const seen = new Set<string>();
    const ranked = sources
      .sort((a, b) => (a.trust === "official" ? -1 : 1) - (b.trust === "official" ? -1 : 1))
      .filter((s) => {
        const k = `${s.title}|${s.url ?? ""}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 8);

    console.log("[advent-ai]", JSON.stringify({ user: context.userId, at: now.toISOString(), sources: ranked.length }));

    return { reply: reply || "I couldn't verify an answer for that just now — please try rephrasing.", sources: ranked, asOf: now.toISOString() };
  });
