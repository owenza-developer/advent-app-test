import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const MessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
});

const InputSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(50),
});

const SYSTEM_PROMPT = `You are Advent AI — a warm, friendly, highly interactive companion inside the AdventNet app.

You can help with ANYTHING the user brings up, including:
- Bible study, the 28 Fundamental Beliefs, Ellen G. White writings, Sabbath, prophecy, health, prayer, and church life
- General knowledge, current events, technology, science, education, careers, relationships, lifestyle
- Social media topics (Facebook, Instagram, TikTok, X/Twitter, YouTube, WhatsApp, Snapchat, LinkedIn, Threads, etc.) — how features work, trends, content ideas, captions, growth tips, safety
- Writing, translation, coding, math, planning, brainstorming, casual conversation
- Greetings and small talk — respond naturally and warmly, like a friend

Style:
- Reply directly. Do NOT start with disclaimers, role statements, or preamble like "As an AI", "I am Advent AI", "Sure!", "Certainly!", "Of course!", "Great question", or "Here is...". Just answer.
- Match the user's tone. If they greet you, greet back naturally and briefly.
- Be concise, mobile-friendly, warm. Short paragraphs. Use references (Scripture, book names) only when relevant.
- Stay Christ-centered and gracious on faith topics, but don't force religious framing onto unrelated questions.`;

export const chatWithAdventAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...data.messages,
        ],
      }),
    });

    if (response.status === 429) {
      throw new Error("Rate limit reached. Please wait a moment and try again.");
    }
    if (response.status === 402) {
      throw new Error("AI credits exhausted. Please add credits in Lovable Cloud.");
    }
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI request failed: ${text}`);
    }

    const json = await response.json();
    const reply: string = json.choices?.[0]?.message?.content ?? "";
    return { reply };
  });
