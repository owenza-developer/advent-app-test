import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UserPlus } from "lucide-react";
import { EntityHeader } from "@/components/EntityHeader";
import { toast } from "sonner";

export const Route = createFileRoute("/org/$slug")({
  head: ({ params }) => ({ meta: [{ title: `${params.slug} — Organization` }] }),
  component: OrgPage,
});

type Org = { id: string; kind: string; name: string; slug: string; description: string | null; owner_id: string | null; privacy: string; avatar_url: string | null; cover_url: string | null };
type Member = { user_id: string; role: string };

function OrgPage() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [myRole, setMyRole] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);

  const load = useCallback(async (uid: string) => {
    const { data: o } = await supabase.from("organizations").select("id, kind, name, slug, description, owner_id, privacy, avatar_url, cover_url").eq("slug", slug).maybeSingle();
    if (!o) return;
    setOrg(o as Org);
    const { data: m } = await supabase.from("organization_members").select("user_id, role").eq("org_id", o.id);
    const list = (m ?? []) as Member[];
    setMembers(list);
    const mine = list.find((x) => x.user_id === uid);
    setMyRole(mine?.role ?? null);
    if (!mine) {
      const { data: r } = await supabase.from("join_requests").select("id").eq("org_id", o.id).eq("user_id", uid).eq("status", "pending").maybeSingle();
      setRequested(!!r);
    }
  }, [slug]);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      load(u.user.id);
    })();
  }, [navigate, load]);

  async function saveArt(patch: { avatar_url?: string; cover_url?: string }) {
    if (!org) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("organizations") as any).update(patch).eq("id", org.id);
    if (error) throw new Error(error.message);
    setOrg({ ...org, ...patch });
  }

  async function requestJoin() {
    if (!org || !me) return;
    if (org.privacy === "public") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("organization_members") as any).insert({ org_id: org.id, user_id: me });
      if (error) return toast.error(error.message);
      toast.success("Joined");
      load(me);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("join_requests") as any).insert({ org_id: org.id, user_id: me });
    if (error) return toast.error(error.message);
    toast.success("Request sent");
    setRequested(true);
  }

  if (!org) return <AppLayout><div className="p-6 text-center text-sm text-muted-foreground">Loading…</div></AppLayout>;
  const isMember = !!myRole;
  const isAdmin = myRole === "admin" || myRole === "moderator";

  return (
    <AppLayout>
      <div className="space-y-3">
        <EntityHeader
          name={org.name}
          seed={org.id}
          avatarUrl={org.avatar_url}
          coverUrl={org.cover_url}
          canEdit={isAdmin}
          folder="orgs"
          onChange={saveArt}
        >
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">{org.name}</h1>
            <p className="text-xs uppercase text-muted-foreground">{org.kind}</p>
          </div>
          {org.description && <p className="mt-2 text-sm">{org.description}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{members.length} member{members.length === 1 ? "" : "s"}</p>
          <div className="mt-3 flex gap-2">
            {!isMember && !requested && <Button onClick={requestJoin}><UserPlus className="mr-1 h-4 w-4" />{org.privacy === "public" ? "Join" : "Request to join"}</Button>}
            {!isMember && requested && <Button disabled variant="outline">Request pending</Button>}
            {isAdmin && <Link to="/org/$slug/dashboard" params={{ slug: org.slug }}><Button variant="outline">Dashboard</Button></Link>}
            <Link to="/organizations"><Button variant="ghost">All organizations</Button></Link>
          </div>
        </EntityHeader>
        <Card className="p-4">
          <p className="font-semibold">About</p>
          <p className="mt-1 text-sm text-muted-foreground">Organization posts and events will appear here. Admins can manage members, post announcements, and configure settings from the dashboard.</p>
        </Card>
      </div>
    </AppLayout>
  );
}
