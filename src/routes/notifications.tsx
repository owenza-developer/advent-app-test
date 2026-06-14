import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [{ title: "Notifications — AdventNet" }] }),
  component: NotificationsPage,
});

type Notif = {
  id: string;
  kind: string;
  actor_id: string | null;
  entity_id: string | null;
  data: { group_id?: string } | null;
  read_at: string | null;
  created_at: string;
};

function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Notif[]>([]);
  const [actors, setActors] = useState<Map<string, { display_name: string; username: string; avatar_url: string | null }>>(new Map());

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        navigate({ to: "/auth" });
        return;
      }
      const { data } = await supabase
        .from("notifications")
        .select("id, kind, actor_id, entity_id, data, read_at, created_at")
        .eq("user_id", u.user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      const list = (data ?? []) as Notif[];
      setItems(list);
      const ids = Array.from(new Set(list.map((n) => n.actor_id).filter(Boolean) as string[]));
      if (ids.length) {
        const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", ids);
        setActors(new Map((profs ?? []).map((p) => [p.id, { display_name: p.display_name, username: p.username, avatar_url: p.avatar_url }])));
      }
      // Mark all read
      await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", u.user.id).is("read_at", null);
    })();
  }, [navigate]);

  async function accept(n: Notif) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.rpc as any)("accept_group_invite", { _invite: n.entity_id });
    if (error) return toast.error(error.message);
    toast.success("Joined group");
    setItems((p) => p.filter((x) => x.id !== n.id));
  }
  async function decline(n: Notif) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.rpc as any)("decline_group_invite", { _invite: n.entity_id });
    if (error) return toast.error(error.message);
    setItems((p) => p.filter((x) => x.id !== n.id));
  }

  function label(n: Notif) {
    const a = n.actor_id ? actors.get(n.actor_id) : null;
    const name = a?.display_name ?? "Someone";
    switch (n.kind) {
      case "like": return `${name} liked your post`;
      case "comment": return `${name} commented on your post`;
      case "follow": return `${name} started following you`;
      case "group_invite": return `${name} invited you to a group`;
      default: return `${name}: ${n.kind}`;
    }
  }
  function href(n: Notif) {
    if (n.kind === "follow" && n.actor_id) {
      const a = actors.get(n.actor_id);
      return a ? `/u/${a.username}` : "/people";
    }
    if ((n.kind === "like" || n.kind === "comment") && n.entity_id) return `/`;
    return null;
  }

  return (
    <AppLayout>
      <h1 className="mb-3 text-xl font-semibold">Notifications</h1>
      {items.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">You're all caught up.</div>
      )}
      <div className="space-y-2">
        {items.map((n) => {
          const a = n.actor_id ? actors.get(n.actor_id) : null;
          const initial = (a?.display_name ?? "?").charAt(0).toUpperCase();
          const link = href(n);
          const body = (
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-sm font-semibold text-primary">
                {a?.avatar_url ? <img src={a.avatar_url} alt="" className="h-full w-full object-cover" /> : initial}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm">{label(n)}</p>
                <p className="text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString()}</p>
              </div>
              {n.kind === "group_invite" && (
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => accept(n)}>Accept</Button>
                  <Button size="sm" variant="outline" onClick={() => decline(n)}>Decline</Button>
                </div>
              )}
            </div>
          );
          return (
            <Card key={n.id} className="p-3">
              {link ? <Link to={link}>{body}</Link> : body}
            </Card>
          );
        })}
      </div>
    </AppLayout>
  );
}
