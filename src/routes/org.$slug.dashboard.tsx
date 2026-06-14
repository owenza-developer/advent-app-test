import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/org/$slug/dashboard")({
  head: ({ params }) => ({ meta: [{ title: `${params.slug} — Dashboard` }] }),
  component: OrgDashboard,
});

type Org = { id: string; name: string; slug: string; kind: string };
type MemberRow = { id: string; user_id: string; role: string };
type Req = { id: string; user_id: string; message: string | null; created_at: string };

function OrgDashboard() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [profiles, setProfiles] = useState<Map<string, { display_name: string; username: string }>>(new Map());
  const [requests, setRequests] = useState<Req[]>([]);
  const [postsCount, setPostsCount] = useState(0);

  const load = useCallback(async (uid: string) => {
    const { data: o } = await supabase.from("organizations").select("id, name, slug, kind").eq("slug", slug).maybeSingle();
    if (!o) { navigate({ to: "/organizations" }); return; }
    setOrg(o as Org);

    const { data: m } = await supabase.from("organization_members").select("id, user_id, role").eq("org_id", o.id);
    const mlist = (m ?? []) as MemberRow[];
    setMembers(mlist);
    const mine = mlist.find((x) => x.user_id === uid);
    if (!mine || (mine.role !== "admin" && mine.role !== "moderator")) {
      toast.error("Admins only"); navigate({ to: "/org/$slug", params: { slug } }); return;
    }

    const ids = Array.from(new Set(mlist.map((r) => r.user_id)));
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username").in("id", ids);
      setProfiles(new Map((profs ?? []).map((p) => [p.id, { display_name: p.display_name, username: p.username }])));
    }

    const { data: r } = await supabase.from("join_requests").select("id, user_id, message, created_at").eq("org_id", o.id).eq("status", "pending");
    setRequests((r ?? []) as Req[]);

    const { count } = await supabase.from("posts").select("id", { count: "exact", head: true }).eq("org_id", o.id);
    setPostsCount(count ?? 0);
  }, [slug, navigate]);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      load(u.user.id);
    })();
  }, [navigate, load]);

  async function approve(reqId: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.rpc as any)("approve_join_request", { _req: reqId });
    if (error) return toast.error(error.message);
    toast.success("Approved");
    if (me) load(me);
  }
  async function reject(reqId: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("join_requests") as any).update({ status: "rejected", decided_at: new Date().toISOString() }).eq("id", reqId);
    if (error) return toast.error(error.message);
    if (me) load(me);
  }
  async function setRole(rowId: string, role: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("organization_members") as any).update({ role }).eq("id", rowId);
    if (error) return toast.error(error.message);
    if (me) load(me);
  }

  if (!org) return <AppLayout><div className="p-6 text-center text-sm text-muted-foreground">Loading…</div></AppLayout>;

  return (
    <AppLayout>
      <div className="space-y-3">
        <Card className="p-4">
          <h1 className="text-xl font-semibold">{org.name} — Dashboard</h1>
          <Link to="/org/$slug" params={{ slug: org.slug }} className="text-xs text-primary">View public page</Link>
        </Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Card className="p-3"><p className="text-2xl font-bold">{members.length}</p><p className="text-xs text-muted-foreground">Members</p></Card>
          <Card className="p-3"><p className="text-2xl font-bold">{postsCount}</p><p className="text-xs text-muted-foreground">Posts</p></Card>
          <Card className="p-3"><p className="text-2xl font-bold">{requests.length}</p><p className="text-xs text-muted-foreground">Requests</p></Card>
        </div>

        <Card className="p-4">
          <p className="mb-2 font-semibold">Join requests</p>
          {requests.length === 0 && <p className="text-sm text-muted-foreground">No pending requests.</p>}
          {requests.map((r) => {
            const p = profiles.get(r.user_id);
            return (
              <div key={r.id} className="flex items-center justify-between border-t py-2 first:border-t-0 first:pt-0">
                <p className="text-sm">{p?.display_name ?? r.user_id.slice(0, 8)}</p>
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => approve(r.id)}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={() => reject(r.id)}>Reject</Button>
                </div>
              </div>
            );
          })}
        </Card>

        <Card className="p-4">
          <p className="mb-2 font-semibold">Members</p>
          {members.map((m) => {
            const p = profiles.get(m.user_id);
            return (
              <div key={m.id} className="flex items-center justify-between border-t py-2 first:border-t-0 first:pt-0">
                <div>
                  <p className="text-sm">{p?.display_name ?? m.user_id.slice(0, 8)}</p>
                  <p className="text-xs uppercase text-muted-foreground">{m.role}</p>
                </div>
                {m.user_id !== me && (
                  <div className="flex gap-1">
                    {m.role !== "admin" && <Button size="sm" variant="outline" onClick={() => setRole(m.id, "admin")}>Make admin</Button>}
                    {m.role !== "moderator" && <Button size="sm" variant="outline" onClick={() => setRole(m.id, "moderator")}>Moderator</Button>}
                    {m.role !== "member" && <Button size="sm" variant="ghost" onClick={() => setRole(m.id, "member")}>Member</Button>}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      </div>
    </AppLayout>
  );
}
