import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Avatar } from "@/components/Avatar";
import { usePresence } from "@/lib/usePresence";
import { ArrowLeft, Send, Phone, Video, ImagePlus, X, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/messages/$id")({
  head: () => ({ meta: [{ title: "Chat — AdventNet" }] }),
  component: ChatThread,
});

type Msg = {
  id: string;
  sender_id: string;
  body: string | null;
  attachment_url?: string | null;
  created_at: string;
};
type Sender = { display_name: string; avatar_url: string | null };

function isVideo(url: string) {
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
}

function ChatThread() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [title, setTitle] = useState("Chat");
  const [kind, setKind] = useState<string>("dm");
  const [otherId, setOtherId] = useState<string | null>(null);
  const [otherAvatar, setOtherAvatar] = useState<string | null>(null);
  const [otherReadAt, setOtherReadAt] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [senders, setSenders] = useState<Map<string, Sender>>(new Map());
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<{ file: File; preview: string; kind: "image" | "video" } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { isOnline } = usePresence(me);

  const markRead = useCallback(async (uid: string) => {
    await supabase
      .from("conversation_members")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update({ last_read_at: new Date().toISOString() } as any)
      .eq("conversation_id", id)
      .eq("user_id", uid);
  }, [id]);

  const refreshReceipts = useCallback(async (uid: string) => {
    const { data } = await supabase
      .from("conversation_members")
      .select("user_id, last_read_at")
      .eq("conversation_id", id)
      .neq("user_id", uid);
    const rows = (data ?? []) as Array<{ user_id: string; last_read_at: string }>;
    if (!rows.length) return;
    const newest = rows.map((r) => r.last_read_at).sort().pop() ?? null;
    setOtherReadAt(newest);
  }, [id]);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      const uid = u.user.id;
      setMe(uid);

      const { data: conv } = await supabase.from("conversations").select("id, kind, title").eq("id", id).maybeSingle();
      if (!conv) { navigate({ to: "/messages" }); return; }
      setKind(conv.kind);
      if (conv.kind === "dm") {
        const { data: others } = await supabase.from("conversation_members").select("user_id").eq("conversation_id", id).neq("user_id", uid);
        const oid = others?.[0]?.user_id;
        if (oid) {
          setOtherId(oid);
          const { data: p } = await supabase.from("profiles").select("display_name, avatar_url").eq("id", oid).maybeSingle();
          setTitle(p?.display_name ?? "Member");
          setOtherAvatar(p?.avatar_url ?? null);
        }
      } else setTitle(conv.title ?? "Group chat");

      await loadMessages();
      await markRead(uid);
      await refreshReceipts(uid);

      const ch = supabase.channel(`msg-${id}-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (payload) => {
          const msg = payload.new as Msg;
          setMessages((prev) => prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]);
          void hydrateSenders([msg.sender_id]);
          void markRead(uid);
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${id}` }, () => {
          void refreshReceipts(uid);
        })
        .subscribe();
      return () => { supabase.removeChannel(ch); };
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  async function loadMessages() {
    const { data } = await supabase
      .from("messages")
      .select("id, sender_id, body, attachment_url, created_at")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(200);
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

  function pickFile(f: File | null) {
    if (!f) return;
    const kind = f.type.startsWith("video") ? "video" : "image";
    if (pending) URL.revokeObjectURL(pending.preview);
    setPending({ file: f, preview: URL.createObjectURL(f), kind });
  }

  async function uploadAttachment(file: File): Promise<string> {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error("Not signed in");
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${u.user.id}/chat/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("post-media").upload(path, file);
    if (error) throw error;
    const { data: signed } = await supabase.storage.from("post-media").createSignedUrl(path, 60 * 60 * 24 * 365);
    if (!signed?.signedUrl) throw new Error("Could not create media link");
    return signed.signedUrl;
  }

  async function send() {
    if ((!text.trim() && !pending) || !me || sending) return;
    const body = text.trim();
    const att = pending;
    setText("");
    setPending(null);
    setSending(true);
    try {
      let attachment_url: string | null = null;
      if (att) {
        setUploading(true);
        attachment_url = await uploadAttachment(att.file);
        setUploading(false);
        URL.revokeObjectURL(att.preview);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.rpc as any)("send_message", {
        _conversation: id, _body: body || null, _attachment_url: attachment_url,
      });
      if (error) throw error;
    } catch (e) {
      setText(body);
      if (att) setPending(att);
      toast.error(e instanceof Error ? e.message : "Could not send");
    } finally {
      setUploading(false);
      setSending(false);
    }
  }

  return (
    <AppLayout fullBleed>
      <div className="flex h-[calc(100dvh-7.5rem)] flex-col bg-background">
        {/* Instagram-style header */}
        <div className="flex items-center gap-2 bg-background/80 px-1.5 py-1 backdrop-blur-xl">
          <Link to="/messages" className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-accent">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <Avatar src={otherAvatar} name={title} seed={otherId ?? id} size="sm" online={kind === "dm" && isOnline(otherId)} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[14px] font-semibold">{title}</p>
            {kind === "dm" && (
              <p className="truncate text-[10px] text-muted-foreground">{isOnline(otherId) ? "Active now" : "Offline"}</p>
            )}
          </div>
          <button
            aria-label="Voice call"
            onClick={() => navigate({ to: "/call/$room", params: { room: `an-${id}` } })}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-accent"
          >
            <Phone className="h-[18px] w-[18px]" />
          </button>
          <button
            aria-label="Video call"
            onClick={() => navigate({ to: "/call/$room", params: { room: `an-${id}` } })}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-accent"
          >
            <Video className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {messages.map((m, i) => {
            const mine = m.sender_id === me;
            const s = senders.get(m.sender_id);
            const prev = messages[i - 1];
            const grouped = prev && prev.sender_id === m.sender_id;
            return (
              <div key={m.id} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${grouped ? "mt-0.5" : "mt-3"}`}>
                {!mine && (grouped
                  ? <span className="h-7 w-7 shrink-0" />
                  : <Avatar src={s?.avatar_url} name={s?.display_name} seed={m.sender_id} size="sm" className="mb-0.5" />
                )}
                <div className={`max-w-[76%] ${mine ? "items-end" : "items-start"} flex flex-col gap-1`}>
                  {!mine && !grouped && (
                    <span className="px-3 text-[11px] text-muted-foreground">{s?.display_name ?? "Member"}</span>
                  )}
                  {m.attachment_url && (
                    <div className="overflow-hidden rounded-2xl bg-muted">
                      {isVideo(m.attachment_url)
                        ? <video src={m.attachment_url} controls playsInline className="max-h-80 w-full bg-black object-cover" />
                        : <img src={m.attachment_url} alt="" className="max-h-80 w-full object-cover" />}
                    </div>
                  )}
                  {m.body && (
                    <div
                      className={`rounded-3xl px-4 py-2 text-[15px] leading-snug ${
                        mine ? "grad-brand text-white" : "bg-muted text-foreground"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    </div>
                  )}
                  {mine && i === messages.length - 1 && (
                    <span className="px-2 text-[10px] text-muted-foreground">
                      {otherReadAt && new Date(otherReadAt) >= new Date(m.created_at) ? "Seen" : "Delivered"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {/* Instagram-style composer */}
        <div className="px-3 pb-3 pt-1">
          {pending && (
            <div className="relative mb-2 inline-block overflow-hidden rounded-2xl bg-muted">
              {pending.kind === "video"
                ? <video src={pending.preview} className="h-24 w-24 object-cover" />
                : <img src={pending.preview} alt="" className="h-24 w-24 object-cover" />}
              <button
                onClick={() => { URL.revokeObjectURL(pending.preview); setPending(null); }}
                className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"
                aria-label="Remove attachment"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div className="flex items-center gap-2 rounded-full bg-muted px-2 py-1.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => { pickFile(e.target.files?.[0] ?? null); e.target.value = ""; }}
            />
            <button
              type="button"
              aria-label="Send photo or video"
              onClick={() => fileRef.current?.click()}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full grad-brand text-white"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Message…"
              onKeyDown={(e) => { if (e.key === "Enter") send(); }}
              className="min-w-0 flex-1 bg-transparent px-1 text-[15px] outline-none placeholder:text-muted-foreground"
            />
            <button
              onClick={send}
              disabled={sending || (!text.trim() && !pending)}
              aria-label="Send"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-primary disabled:opacity-40"
            >
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
