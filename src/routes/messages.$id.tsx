import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Send, Phone, Video } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/messages/$id")({
  head: () => ({ meta: [{ title: "Chat — AdventNet" }] }),
  component: ChatThread,
});

type Msg = { id: string; sender_id: string; body: string | null; created_at: string };
type Sender = { display_name: string; avatar_url: string | null };

function ChatThread() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [title, setTitle] = useState("Chat");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [senders, setSenders] = useState<Map<string, Sender>>(new Map());
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);

      const { data: conv } = await supabase.from("conversations").select("id, kind, title").eq("id", id).maybeSingle();
      if (!conv) { navigate({ to: "/messages" }); return; }
      if (conv.kind === "dm") {
        const { data: others } = await supabase.from("conversation_members").select("user_id").eq("conversation_id", id).neq("user_id", u.user.id);
        const oid = others?.[0]?.user_id;
        if (oid) {
          const { data: p } = await supabase.from("profiles").select("display_name").eq("id", oid).maybeSingle();
          setTitle(p?.display_name ?? "Member");
        }
      } else setTitle(conv.title ?? "Group chat");

      await loadMessages();

      const ch = supabase.channel(`msg-${id}-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (payload) => {
          const msg = payload.new as Msg;
          setMessages((prev) => prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]);
          void hydrateSenders([msg.sender_id]);
        })
        .subscribe();
      return () => { supabase.removeChannel(ch); };
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  async function loadMessages() {
    const { data } = await supabase.from("messages").select("id, sender_id, body, created_at").eq("conversation_id", id).order("created_at", { ascending: true }).limit(200);
    const list = (data ?? []) as Msg[];
    setMessages(list);
    await hydrateSenders(list.map((m) => m.sender_id));
  }

  async function hydrateSenders(senderIds: string[]) {
    const ids = Array.from(new Set(senderIds)).filter(Boolean);
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, avatar_url").in("id", ids);
      setSenders((current) => {
        const next = new Map(current);
        (profs ?? []).forEach((p) => next.set(p.id, { display_name: p.display_name, avatar_url: p.avatar_url }));
        return next;
      });
    }
  }

  async function send() {
    if (!text.trim() || !me || sending) return;
    const body = text.trim();
    setText("");
    setSending(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.rpc as any)("send_message", { _conversation: id, _body: body, _attachment_url: null });
    setSending(false);
    if (error) {
      setText(body);
      toast.error(error.message);
    }
  }

  return (
    <AppLayout fullBleed>
      <div className="flex h-[calc(100vh-7.5rem)] flex-col bg-background">
        <div className="flex items-center gap-2 border-b bg-card px-3 py-2">
          <Link to="/messages" className="grid h-8 w-8 place-items-center rounded-full hover:bg-accent"><ArrowLeft className="h-4 w-4" /></Link>
          <p className="flex-1 truncate font-semibold">{title}</p>
          <button
            aria-label="Voice call"
            onClick={() => navigate({ to: "/call/$room", params: { room: `an-${id}` } })}
            className="grid h-9 w-9 place-items-center rounded-full text-primary hover:bg-accent"
          >
            <Phone className="h-4 w-4" />
          </button>
          <button
            aria-label="Video call"
            onClick={() => navigate({ to: "/call/$room", params: { room: `an-${id}` } })}
            className="grid h-9 w-9 place-items-center rounded-full text-primary hover:bg-accent"
          >
            <Video className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {messages.map((m) => {
            const mine = m.sender_id === me;
            const s = senders.get(m.sender_id);
            return (
              <div key={m.id} className={`mb-2 flex gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                {!mine && (
                  <div className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-xs font-semibold text-primary">
                    {s?.avatar_url ? <img src={s.avatar_url} alt="" className="h-full w-full object-cover" /> : (s?.display_name ?? "?").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {!mine && <p className="text-[10px] opacity-70">{s?.display_name ?? "Member"}</p>}
                  <p className="whitespace-pre-wrap">{m.body}</p>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>
        <div className="flex items-center gap-2 border-t bg-card p-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message…" onKeyDown={(e) => { if (e.key === "Enter") send(); }} />
          <Button size="icon" onClick={send} disabled={sending || !text.trim()}><Send className="h-4 w-4" /></Button>
        </div>
      </div>
    </AppLayout>
  );
}
