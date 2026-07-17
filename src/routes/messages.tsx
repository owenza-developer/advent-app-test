import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/messages")({
  head: () => ({ meta: [{ title: "Messages — AdventNet" }] }),
  component: MessagesIndex,
});

type Thread = {
  id: string;
  kind: string;
  title: string | null;
  last_message_at: string;
  other_name?: string;
  other_avatar?: string | null;
};

function MessagesIndex() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [me, setMe] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);

  if (pathname !== "/messages") return <Outlet />;

  useEffect(() => {
    if (pathname !== "/messages") return;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);

      const { data: mine } = await supabase.from("conversation_members").select("conversation_id").eq("user_id", u.user.id);
      const cids = (mine ?? []).map((r) => r.conversation_id);
      if (!cids.length) return;

      const { data: convs } = await supabase.from("conversations").select("id, kind, title, last_message_at").in("id", cids).order("last_message_at", { ascending: false });
      const list = (convs ?? []) as Thread[];

      // For DM threads find the other user
      const dmIds = list.filter((c) => c.kind === "dm").map((c) => c.id);
      if (dmIds.length) {
        const { data: others } = await supabase.from("conversation_members").select("conversation_id, user_id").in("conversation_id", dmIds).neq("user_id", u.user.id);
        const otherIds = Array.from(new Set((others ?? []).map((o) => o.user_id)));
        const { data: profs } = await supabase.from("profiles").select("id, display_name, avatar_url").in("id", otherIds);
        const profMap = new Map((profs ?? []).map((p) => [p.id, p]));
        const otherByConv = new Map((others ?? []).map((o) => [o.conversation_id, o.user_id]));
        list.forEach((t) => {
          if (t.kind === "dm") {
            const oid = otherByConv.get(t.id);
            const pr = oid ? profMap.get(oid) : undefined;
            t.other_name = pr?.display_name;
            t.other_avatar = pr?.avatar_url ?? null;
          }
        });
      }
      setThreads(list);
    })();
  }, [navigate, pathname]);

  if (pathname !== "/messages") return <Outlet />;

  if (!me) return <AppLayout><p className="text-sm text-muted-foreground">Loading…</p></AppLayout>;

  return (
    <AppLayout>
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Messages</h1>
        {threads.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No chats yet. Open someone's profile and tap <span className="font-medium">Message</span>, or join a group.
          </div>
        )}
        {threads.map((t) => {
          const name = t.kind === "dm" ? (t.other_name ?? "Member") : (t.title ?? "Group chat");
          const ini = name.charAt(0).toUpperCase();
          return (
            <Link key={t.id} to="/messages/$id" params={{ id: t.id }}>
              <Card className="flex items-center gap-3 p-3 hover:bg-accent">
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-lg font-semibold text-primary">
                  {t.other_avatar ? <img src={t.other_avatar} alt="" className="h-full w-full object-cover" /> : ini}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">{new Date(t.last_message_at).toLocaleString()}</p>
                </div>
                {t.kind === "group" && <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] uppercase">group</span>}
              </Card>
            </Link>
          );
        })}
      </div>
    </AppLayout>
  );
}
