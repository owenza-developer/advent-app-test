import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { chatWithAdventAI } from "@/lib/ai.functions";
import { useGeolocation } from "@/lib/useGeolocation";
import { toast } from "sonner";
import { MapPin } from "lucide-react";

export const Route = createFileRoute("/advent-ai")({
  head: () => ({
    meta: [
      { title: "Advent AI — Your SDA Study Companion" },
      { name: "description", content: "Ask Advent AI about the Bible, the 28 Fundamental Beliefs, EGW writings, and Adventist life." },
    ],
  }),
  component: AdventAIPage,
});

type Msg = { role: "user" | "assistant"; content: string };

function AdventAIPage() {
  const navigate = useNavigate();
  const chat = useServerFn(chatWithAdventAI);
  const { coords, status: geoStatus } = useGeolocation();
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Hey! 👋 What's on your mind today?" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) navigate({ to: "/auth" });
    });
  }, [navigate]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const { reply } = await chat({ data: { messages: next, location: coords ?? undefined } });
      setMessages([...next, { role: "assistant", content: reply || "(no response)" }]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reach Advent AI");
      setMessages(next);
    } finally {
      setBusy(false);
    }
  }

  const suggestions = [
    "What are the 28 Fundamental Beliefs?",
    "Explain the Sabbath from Genesis to Revelation",
    "Give me a devotional thought for today",
    "What does EGW say about prayer?",
  ];

  return (
    <AppLayout>
      <div className="flex h-[calc(100vh-8rem)] flex-col">
        <div className="mb-3 flex items-center gap-2 rounded-lg border bg-card p-3">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-semibold">Advent AI</h1>
            <p className="truncate text-xs text-muted-foreground">Your SDA study companion</p>
          </div>
          <div
            className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium ${
              geoStatus === "granted" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
            }`}
            title={geoStatus === "granted" ? "Location shared with AI" : geoStatus === "denied" ? "Location blocked" : "Location off"}
          >
            <MapPin className="h-3 w-3" />
            {geoStatus === "granted" ? "Live" : geoStatus === "loading" ? "…" : "Off"}
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pb-3">
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${
                m.role === "user"
                  ? "rounded-br-sm bg-primary text-primary-foreground"
                  : "rounded-bl-sm bg-muted text-foreground"
              }`}>
                {m.content}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-sm bg-muted px-4 py-2 text-sm text-muted-foreground">
                Thinking…
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {messages.length <= 1 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => setInput(s)}
                className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground hover:bg-accent"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 border-t bg-background pt-3">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
            }}
            placeholder="Ask Advent AI…"
            rows={1}
            className="max-h-32 min-h-[2.5rem] resize-none"
          />
          <Button onClick={send} disabled={busy || !input.trim()} size="icon">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </AppLayout>
  );
}
