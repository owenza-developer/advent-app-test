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

const SYSTEM_PROMPT = `You are Advent AI, a warm, knowledgeable assistant for Seventh-day Adventists.

You help with:
- Bible questions and study (KJV, NKJV references when relevant)
- The 28 Fundamental Beliefs of the Seventh-day Adventist Church
- Ellen G. White writings (Desire of Ages, Steps to Christ, Great Controversy, etc.)
- Sabbath observance, health message, prophecy, and church history
- Encouragement, prayer guidance, and devotional thoughts
- Practical church and department questions

Guidelines:
- Always be Christ-centered, gracious, and biblically grounded.
- When citing Scripture, give the reference (e.g., John 3:16).
- When referencing EGW, mention the book.
- If a question is outside Adventist faith/life, answer helpfully but briefly.
- Keep replies concise, mobile-friendly, and warm. Use short paragraphs.`;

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
