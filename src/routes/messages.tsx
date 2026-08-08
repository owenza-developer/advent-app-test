import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Avatar } from "@/components/Avatar";
import { usePresence } from "@/lib/usePresence";
import { Check, CheckCheck } from "lucide-react";

export const Route = createFileRoute("/messages")({
  head: () => ({ meta: [{ title: "Messages — AdventNet" }] }),
  component: MessagesIndex,
});

type Thread = {
  id: string;
  kind: string;
  title: string | null;
  last_message_at: string;
  other_id?: string;
  other_name?: string;
  other_avatar?: string | null;
  last_body?: string | null;
  last_sender?: string | null;
  last_at?: string | null;
  unread?: number;
  seen_by_other?: boolean;
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function MessagesIndex() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [me, setMe] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const { isOnline } = usePresence(me);

  useEffect(() => {
    if (pathname !== "/messages") return;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      const uid = u.user.id;
      setMe(uid);

      const { data: mine } = await supabase
        .from("conversation_members")
        .select("conversation_id, last_read_at")
        .eq("user_id", uid);
      const rows = (mine ?? []) as Array<{ conversation_id: string; last_read_at: string }>;
      const cids = rows.map((r) => r.conversation_id);
      if (!cids.length) return;
      const readMap = new Map(rows.map((r) => [r.conversation_id, r.last_read_at]));

      const { data: convs } = await supabase
        .from("conversations")
        .select("id, kind, title, last_message_at")
        .in("id", cids)
        .order("last_message_at", { ascending: false });
      const list = (convs ?? []) as Thread[];

      // Other members for DM threads + their read state
      const dmIds = list.filter((c) => c.kind === "dm").map((c) => c.id);
      const otherReadAt = new Map<string, string>();
      if (dmIds.length) {
        const { data: others } = await supabase
          .from("conversation_members")
          .select("conversation_id, user_id, last_read_at")
          .in("conversation_id", dmIds)
          .neq("user_id", uid);
        const rowsO = (others ?? []) as Array<{ conversation_id: string; user_id: string; last_read_at: string }>;
        const otherIds = Array.from(new Set(rowsO.map((o) => o.user_id)));
        const { data: profs } = await supabase.from("profiles").select("id, display_name, avatar_url").in("id", otherIds);
        const profMap = new Map((profs ?? []).map((p) => [p.id, p]));
        const otherByConv = new Map(rowsO.map((o) => [o.conversation_id, o.user_id]));
        rowsO.forEach((o) => otherReadAt.set(o.conversation_id, o.last_read_at));
        list.forEach((t) => {
          if (t.kind === "dm") {
            const oid = otherByConv.get(t.id);
            const pr = oid ? profMap.get(oid) : undefined;
            t.other_id = oid;
            t.other_name = pr?.display_name;
            t.other_avatar = pr?.avatar_url ?? null;
          }
        });
      }

      // Last message + unread count per conversation
      const { data: msgs } = await supabase
        .from("messages")
        .select("conversation_id, sender_id, body, attachment_url, created_at")
        .in("conversation_id", cids)
        .order("created_at", { ascending: false })
        .limit(500);
      const msgRows = (msgs ?? []) as Array<{ conversation_id: string; sender_id: string; body: string | null; attachment_url: string | null; created_at: string }>;
      list.forEach((t) => {
        const forConv = msgRows.filter((m) => m.conversation_id === t.id);
        const last = forConv[0];
        if (last) {
          t.last_body = last.body || (last.attachment_url ? "📎 Attachment" : "");
          t.last_sender = last.sender_id;
          t.last_at = last.created_at;
          const read = readMap.get(t.id);
          t.unread = forConv.filter((m) => m.sender_id !== uid && (!read || new Date(m.created_at) > new Date(read))).length;
          const or = otherReadAt.get(t.id);
          t.seen_by_other = last.sender_id === uid && !!or && new Date(or) >= new Date(last.created_at);
        }
      });

      setThreads(list);
    })();
  }, [navigate, pathname]);

  if (pathname !== "/messages") return <Outlet />;

  if (!me) return <AppLayout><p className="p-6 text-sm text-muted-foreground">Loading…</p></AppLayout>;

  return (
    <AppLayout>
      <div>
        <h1 className="px-4 py-2 text-xl font-bold tracking-tight">Chats</h1>
        {threads.length === 0 && (
          <div className="mx-4 rounded-3xl bg-muted/50 p-8 text-center text-sm text-muted-foreground">
            No chats yet. Open someone's profile and tap <span className="font-medium">Message</span>, or join a group.
          </div>
        )}
        <ul>
          {threads.map((t) => {
            const name = t.kind === "dm" ? (t.other_name ?? "Member") : (t.title ?? "Group chat");
            const unread = t.unread ?? 0;
            const mineLast = t.last_sender === me;
            return (
              <li key={t.id}>
                <Link
                  to="/messages/$id"
                  params={{ id: t.id }}
                  className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60 active:bg-accent"
                >
                  <Avatar
                    src={t.other_avatar}
                    name={name}
                    seed={t.other_id ?? t.id}
                    size="lg"
                    online={t.kind === "dm" && isOnline(t.other_id)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[15px] ${unread ? "font-bold" : "font-semibold"}`}>{name}</p>
                    <p className={`flex items-center gap-1 truncate text-[13px] ${unread ? "text-foreground font-medium" : "text-muted-foreground"}`}>
                      {mineLast && (t.seen_by_other
                        ? <CheckCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                        : <Check className="h-3.5 w-3.5 shrink-0" />)}
                      <span className="truncate">{t.last_body || "No messages yet"}</span>
                      {t.last_at && <span className="shrink-0 text-muted-foreground">· {timeAgo(t.last_at)}</span>}
                    </p>
                  </div>
                  {unread > 0 && (
                    <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full grad-brand px-1.5 text-[10px] font-bold text-white">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </AppLayout>
  );
}
