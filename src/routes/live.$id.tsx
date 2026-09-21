import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { joinLivestream, endLivestream } from "@/lib/live.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Loader2, Send, X, Heart, Users, Share2 } from "lucide-react";

export const Route = createFileRoute("/live/$id")({
  head: () => ({ meta: [{ title: "Live broadcast — AdventNet" }] }),
  component: LiveRoom,
});

type Msg = { id: string; body: string; user_id: string; created_at: string; name?: string };

function LiveRoom() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const join = useServerFn(joinLivestream);
  const end = useServerFn(endLivestream);
  const frameRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"connecting" | "watching" | "error">("connecting");
  const [isHost, setIsHost] = useState(false);
  const [title, setTitle] = useState("Live");
  const [viewers, setViewers] = useState(0);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [hearts, setHearts] = useState(0);
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null));
    supabase.from("livestreams").select("title").eq("id", id).maybeSingle()
      .then(({ data }) => { if (data?.title) setTitle(data.title); });
  }, [id]);

  // join provider room
  useEffect(() => {
    let call: import("@daily-co/daily-js").DailyCall | null = null;
    let mounted = true;
    (async () => {
      try {
        const [{ default: DailyIframe }, res] = await Promise.all([
          import("@daily-co/daily-js"),
          join({ data: { streamId: id } }),
        ]);
        if (!mounted || !frameRef.current) return;
        setIsHost(res.isHost);
        call = DailyIframe.createFrame(frameRef.current, {
          iframeStyle: { width: "100%", height: "100%", border: "0", background: "black" },
          showLeaveButton: false,
        });
        call.on("joined-meeting", () => setStatus("watching"));
        await call.join({ url: res.url, token: res.token });
      } catch (err) {
        setStatus("error");
        toast.error(err instanceof Error ? err.message : "Could not join the broadcast");
      }
    })();
    return () => { mounted = false; call?.destroy(); };
  }, [id, join]);

  // presence heartbeat + viewer count
  useEffect(() => {
    if (!uid) return;
    async function beat() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("live_viewers") as any).upsert(
        { stream_id: id, user_id: uid, last_seen: new Date().toISOString() },
        { onConflict: "stream_id,user_id" },
      );
      const { count } = await supabase
        .from("live_viewers")
        .select("user_id", { count: "exact", head: true })
        .eq("stream_id", id)
        .gte("last_seen", new Date(Date.now() - 60_000).toISOString());
      setViewers(count ?? 0);
    }
    beat();
    const t = setInterval(beat, 20_000);
    return () => clearInterval(t);
  }, [id, uid]);

  // chat + reactions
  useEffect(() => {
    async function loadChat() {
      const { data } = await supabase
        .from("live_messages")
        .select("id, body, user_id, created_at")
        .eq("stream_id", id)
        .eq("hidden", false)
        .order("created_at", { ascending: true })
        .limit(100);
      const rows = (data ?? []) as Msg[];
      const ids = Array.from(new Set(rows.map((m) => m.user_id)));
      if (ids.length) {
        const { data: profs } = await supabase.from("profiles").select("id, display_name").in("id", ids);
        const map = new Map((profs ?? []).map((p) => [p.id, p.display_name]));
        rows.forEach((m) => { m.name = map.get(m.user_id) ?? "Member"; });
      }
      setMessages(rows);
    }
    loadChat();
    const ch = supabase
      .channel(`live-room-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "live_messages", filter: `stream_id=eq.${id}` }, () => loadChat())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "live_reactions", filter: `stream_id=eq.${id}` }, () => setHearts((h) => h + 1))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  async function send() {
    const body = draft.trim();
    if (!body || !uid) return;
    setDraft("");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("live_messages") as any).insert({ stream_id: id, user_id: uid, body });
    if (error) toast.error("Message not sent");
  }

  async function sendHeart() {
    if (!uid) return;
    setHearts((h) => h + 1);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.from("live_reactions") as any).insert({ stream_id: id, user_id: uid, type: "heart" });
  }

  async function share() {
    const url = `${window.location.origin}/live/${id}`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch { /* cancelled */ }
  }

  async function stop() {
    try {
      await end({ data: { streamId: id } });
      toast.success("Broadcast ended");
      navigate({ to: "/live" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not end the broadcast");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center gap-2 px-3 py-2">
        <button onClick={() => navigate({ to: "/live" })} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-white/10">
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="flex items-center gap-1 text-[11px] text-white/70">
            <Users className="h-3 w-3" /> {viewers} watching · {hearts} ❤
          </p>
        </div>
        <button onClick={share} aria-label="Share broadcast" className="grid h-9 w-9 place-items-center rounded-full bg-white/10">
          <Share2 className="h-4 w-4" />
        </button>
        {isHost && (
          <Button size="sm" variant="destructive" className="rounded-full" onClick={stop}>End</Button>
        )}
      </div>

      <div className="relative flex-1">
        <div ref={frameRef} className="h-full w-full" />
        {status === "connecting" && (
          <div className="absolute inset-0 grid place-items-center bg-black/80">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="h-8 w-8 animate-spin" />
              <p className="text-sm">Joining the broadcast…</p>
            </div>
          </div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 grid place-items-center bg-black/80 px-6 text-center text-sm">
            This broadcast isn’t available right now.
          </div>
        )}
      </div>

      <div className="max-h-44 space-y-1 overflow-y-auto px-3 pb-1 text-sm">
        {messages.map((m) => (
          <p key={m.id} className="break-words">
            <span className="mr-1.5 font-semibold text-white/80">{m.name ?? "Member"}</span>
            {m.body}
          </p>
        ))}
      </div>

      <div className="flex items-center gap-2 px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          placeholder="Say something kind…"
          className="h-10 min-w-0 flex-1 rounded-full bg-white/10 px-4 text-sm outline-none placeholder:text-white/50"
        />
        <button onClick={send} aria-label="Send message" className="grid h-10 w-10 place-items-center rounded-full bg-white/10">
          <Send className="h-4 w-4" />
        </button>
        <button onClick={sendHeart} aria-label="Send a heart" className="grid h-10 w-10 place-items-center rounded-full bg-rose-500">
          <Heart className="h-5 w-5 fill-current" />
        </button>
      </div>
    </div>
  );
}
