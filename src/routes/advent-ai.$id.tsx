import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, BookOpen, MapPin, MessageSquarePlus, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { chatWithAdventAI } from "@/lib/ai.functions";
import { useGeolocation } from "@/lib/useGeolocation";
import { toast } from "sonner";
import { createConversation } from "./advent-ai";

export const Route = createFileRoute("/advent-ai/$id")({
  head: () => ({
    meta: [
      { title: "Conversation — Advent AI" },
      { name: "description", content: "Continue your saved conversation with Advent AI." },
      { property: "og:title", content: "Advent AI conversation" },
      { property: "og:description", content: "Continue your saved conversation with Advent AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => {
    const { id } = Route.useParams();
    return <ChatWindow key={id} id={id} />;
  },
});

type Msg = { role: "user" | "assistant"; content: string };
const GREETING: Msg = { role: "assistant", content: "Hey! 👋 What's on your mind today?" };

function ChatWindow({ id }: { id: string }) {
  const navigate = useNavigate();
  const chat = useServerFn(chatWithAdventAI);
  const { coords, status: geoStatus } = useGeolocation();
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [title, setTitle] = useState("New conversation");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      const { data, error } = await supabase.from("ai_conversations").select("title, messages").eq("id", id).maybeSingle();
      if (error || !data) { toast.error("Conversation not found"); navigate({ to: "/advent-ai" }); return; }
      setTitle(data.title);
      const saved = Array.isArray(data.messages) ? (data.messages as unknown as Msg[]) : [];
      setMessages(saved.length ? saved : [GREETING]);
      inputRef.current?.focus();
    })();
  }, [id, navigate]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  async function save(list: Msg[], newTitle?: string) {
    const { error } = await supabase
      .from("ai_conversations")
      .update({ messages: list as unknown as never, updated_at: new Date().toISOString(), ...(newTitle ? { title: newTitle } : {}) })
      .eq("id", id);
    if (error) toast.error("Could not save conversation: " + error.message);
  }

  async function send() {
    const text = input.trim();
    if (!text || busy || !messages) return;
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    const firstUser = !messages.some((m) => m.role === "user");
    const newTitle = firstUser ? text.slice(0, 60) : undefined;
    if (newTitle) setTitle(newTitle);
    await save(next, newTitle);
    try {
      const { reply } = await chat({
        data: {
          messages: next.slice(-40),
          location: coords ?? undefined,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          requestId: `${id}:${next.length}`,
        },
      });
      const done: Msg[] = [...next, { role: "assistant", content: reply || "(no response)" }];
      setMessages(done);
      await save(done);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach Advent AI";
      if (msg.includes("LIMIT:")) {
        const clean = msg.slice(msg.indexOf("LIMIT:") + 6).trim();
        toast.error(clean, clean.includes("Plus") && clean.includes("free")
          ? { action: { label: "Explore Plus", onClick: () => navigate({ to: "/plus" }) }, duration: 10000 }
          : { duration: 8000 });
      } else toast.error(msg);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function startNew() {
    const nid = await createConversation();
    if (nid) navigate({ to: "/advent-ai/$id", params: { id: nid } });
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
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-card p-3 soft-shadow">
          <Link to="/advent-ai" aria-label="All conversations" className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-accent">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary"><BookOpen className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold">{title}</h1>
            <p className="truncate text-xs text-muted-foreground">Advent AI · saved automatically</p>
          </div>
          <span className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium ${geoStatus === "granted" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
            <MapPin className="h-3 w-3" />{geoStatus === "granted" ? "Live" : "Off"}
          </span>
          <button onClick={startNew} aria-label="New conversation" className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-accent">
            <MessageSquarePlus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pb-3">
          {messages === null && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
          {messages?.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${m.role === "user" ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted text-foreground"}`}>
                {m.content}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-sm bg-muted px-4 py-2 text-sm text-muted-foreground">Thinking…</div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {messages && messages.length <= 1 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button key={s} onClick={() => setInput(s)} className="rounded-full bg-card px-3 py-1 text-xs text-muted-foreground soft-shadow hover:bg-accent">{s}</button>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 bg-background pt-3">
          <Textarea
            ref={inputRef}
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask Advent AI…"
            rows={1}
            className="max-h-32 min-h-[2.5rem] resize-none"
          />
          <Button onClick={send} disabled={busy || !input.trim()} size="icon"><Send className="h-4 w-4" /></Button>
        </div>
      </div>
    </AppLayout>
  );
}
