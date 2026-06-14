import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MessageSquare, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/people")({
  head: () => ({ meta: [{ title: "People — AdventNet" }] }),
  component: PeoplePage,
});

type Prof = { id: string; display_name: string; username: string; avatar_url: string | null; bio: string | null };

function PeoplePage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Prof[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      const { data } = await supabase.from("profiles").select("id, display_name, username, avatar_url, bio").neq("id", u.user.id).order("created_at", { ascending: false }).limit(200);
      setProfiles((data ?? []) as Prof[]);
    })();
  }, [navigate]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return profiles;
    return profiles.filter((p) => p.display_name?.toLowerCase().includes(s) || p.username?.toLowerCase().includes(s));
  }, [q, profiles]);

  async function follow(uid: string) {
    if (!me) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("follows") as any).insert({ follower_id: me, target_type: "user", target_id: uid });
    if (error) toast.error(error.message); else toast.success("Following");
  }
  async function message(uid: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("start_dm", { _other: uid });
    if (error) return toast.error(error.message);
    navigate({ to: "/messages/$id", params: { id: String(data) } });
  }

  return (
    <AppLayout>
      <h1 className="mb-3 text-xl font-semibold">People</h1>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or username" className="pl-9" />
      </div>
      <div className="space-y-2">
        {filtered.map((p) => {
          const ini = (p.display_name || "?").charAt(0).toUpperCase();
          return (
            <Card key={p.id} className="flex items-center gap-3 p-3">
              <Link to="/u/$username" params={{ username: p.username }} className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-lg font-semibold text-primary">
                {p.avatar_url ? <img src={p.avatar_url} alt="" className="h-full w-full object-cover" /> : ini}
              </Link>
              <Link to="/u/$username" params={{ username: p.username }} className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.display_name}</p>
                <p className="truncate text-xs text-muted-foreground">@{p.username}</p>
              </Link>
              <Button size="sm" variant="outline" onClick={() => follow(p.id)} aria-label="Follow"><UserPlus className="h-4 w-4" /></Button>
              <Button size="sm" onClick={() => message(p.id)} aria-label="Message"><MessageSquare className="h-4 w-4" /></Button>
            </Card>
          );
        })}
        {filtered.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No one matched.</div>
        )}
      </div>
    </AppLayout>
  );
}
