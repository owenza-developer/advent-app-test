import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lock, Globe2, MessageSquare, UserPlus, Settings as SettingsIcon } from "lucide-react";
import { EntityHeader } from "@/components/EntityHeader";
import { Avatar } from "@/components/Avatar";
import { usePresence } from "@/lib/usePresence";
import { Composer } from "@/components/Composer";
import { PostCard, type FeedPost } from "@/components/PostCard";
import { toast } from "sonner";

export const Route = createFileRoute("/g/$slug")({
  head: ({ params }) => ({ meta: [{ title: `${params.slug} — Group` }] }),
  component: GroupPage,
});

type Member = { user_id: string; role: string; display_name: string; username: string; avatar_url: string | null };

type Group = { id: string; name: string; slug: string; description: string | null; privacy: "public" | "private"; members_can_invite: boolean; members_can_edit_art: boolean; avatar_url: string | null; cover_url: string | null };

function GroupPage() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [memberCount, setMemberCount] = useState(0);
  const [members, setMembers] = useState<Member[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [myRole, setMyRole] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteQ, setInviteQ] = useState("");
  const { isOnline } = usePresence(me);
  const [people, setPeople] = useState<Array<{ id: string; display_name: string; username: string }>>([]);

  const loadPosts = useCallback(async (gid: string) => {
    const { data: raw } = await supabase.from("posts").select("id, author_id, content, image_url, video_url, is_reel, scope, created_at").eq("group_id", gid).order("created_at", { ascending: false });
    const list = raw ?? [];
    const ids = Array.from(new Set(list.map((p) => p.author_id)));
    let map = new Map<string, { display_name: string; username: string; avatar_url: string | null }>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", ids);
      map = new Map((profs ?? []).map((p) => [p.id, { display_name: p.display_name, username: p.username, avatar_url: p.avatar_url }]));
    }
    setPosts(list.map((p) => ({ ...p, profile: map.get(p.author_id) ?? null })) as FeedPost[]);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      const { data: g } = await supabase.from("groups").select("id, name, slug, description, privacy, members_can_invite, members_can_edit_art, avatar_url, cover_url").eq("slug", slug).maybeSingle();
      if (!g) return;
      setGroup(g as Group);
      const { data: mem } = await supabase.from("group_members").select("user_id, role").eq("group_id", g.id);
      const ml = (mem ?? []) as Array<{ user_id: string; role: string }>;
      setMemberCount(ml.length);
      const mine = ml.find((m) => m.user_id === u.user!.id);
      setIsMember(!!mine);
      setMyRole(mine?.role ?? null);
      const memberIds = ml.map((m) => m.user_id);
      if (memberIds.length) {
        const { data: mp } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", memberIds);
        const pmap = new Map((mp ?? []).map((p) => [p.id, p]));
        setMembers(ml.map((m) => ({
          user_id: m.user_id,
          role: m.role,
          display_name: pmap.get(m.user_id)?.display_name ?? "Member",
          username: pmap.get(m.user_id)?.username ?? "",
          avatar_url: pmap.get(m.user_id)?.avatar_url ?? null,
        })));
      }
      if (g.privacy === "public" || mine) {
        loadPosts(g.id);
      }
    })();
  }, [slug, navigate, loadPosts]);

  async function openInvite() {
    setInviteOpen((v) => !v);
    if (!people.length) {
      const { data } = await supabase.from("profiles").select("id, display_name, username").order("display_name").limit(200);
      setPeople((data ?? []) as Array<{ id: string; display_name: string; username: string }>);
    }
  }
  async function invite(uid: string) {
    if (!group || !me) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("group_invites") as any).insert({ group_id: group.id, inviter_id: me, invitee_id: uid });
    if (error) return toast.error(error.message);
    toast.success("Invite sent");
  }
  async function toggleInvitePerm() {
    if (!group) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("groups") as any).update({ members_can_invite: !group.members_can_invite }).eq("id", group.id);
    if (error) return toast.error(error.message);
    setGroup({ ...group, members_can_invite: !group.members_can_invite });
  }
  async function toggleArtPerm() {
    if (!group) return;
    const next = !group.members_can_edit_art;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("groups") as any).update({ members_can_edit_art: next }).eq("id", group.id);
    if (error) return toast.error(error.message);
    setGroup({ ...group, members_can_edit_art: next });
    toast.success(next ? "Members can now change the icon & cover" : "Only admins can change the icon & cover");
  }

  async function saveArt(patch: { avatar_url?: string; cover_url?: string }) {
    if (!group) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("groups") as any).update(patch).eq("id", group.id);
    if (error) throw new Error(error.message);
    setGroup({ ...group, ...patch });
  }

  async function join() {
    if (!group) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.rpc as any)("join_group", { _group: group.id });
    if (error) return toast.error(error.message);
    toast.success("Joined");
    setIsMember(true); setMemberCount((c) => c + 1);
    loadPosts(group.id);
  }

  async function openChat() {
    if (!group) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("open_group_chat", { _group: group.id });
    if (error) return toast.error(error.message);
    navigate({ to: "/messages/$id", params: { id: String(data) } });
  }

  if (!group) return <AppLayout><div className="p-6 text-center text-sm text-muted-foreground">Loading group…</div></AppLayout>;
  const canPost = isMember;
  const canRead = group.privacy === "public" || isMember;

  return (
    <AppLayout>
      <div className="space-y-3">
        <EntityHeader
          name={group.name}
          seed={group.id}
          avatarUrl={group.avatar_url}
          coverUrl={group.cover_url}
          canEdit={myRole === "owner" || myRole === "admin" || (isMember && group.members_can_edit_art)}
          folder="groups"
          onChange={saveArt}
        >
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold">{group.name}</h1>
            {group.privacy === "private" ? <Lock className="h-4 w-4" /> : <Globe2 className="h-4 w-4" />}
          </div>
          {group.description && <p className="mt-1 text-sm text-muted-foreground">{group.description}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{memberCount} member{memberCount === 1 ? "" : "s"}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {!isMember && group.privacy === "public" && <Button onClick={join}>Join group</Button>}
            {!isMember && group.privacy === "private" && <Button disabled variant="outline">Invite only</Button>}
            {(isMember || group.privacy === "public") && <Button variant="outline" onClick={openChat}><MessageSquare className="mr-1 h-4 w-4" /> Group chat</Button>}
            {isMember && (myRole === "owner" || myRole === "admin" || group.members_can_invite) && (
              <Button variant="outline" onClick={openInvite}><UserPlus className="mr-1 h-4 w-4" /> Invite</Button>
            )}
            {(myRole === "owner" || myRole === "admin") && (
              <>
                <Button size="sm" variant="ghost" onClick={toggleInvitePerm}>
                  <SettingsIcon className="mr-1 h-4 w-4" />
                  {group.members_can_invite ? "Members can invite" : "Admins only"}
                </Button>
                <Button size="sm" variant="ghost" onClick={toggleArtPerm}>
                  <SettingsIcon className="mr-1 h-4 w-4" />
                  {group.members_can_edit_art ? "Members can edit icon & cover" : "Only admins edit icon & cover"}
                </Button>
              </>
            )}
            <Link to="/groups"><Button variant="ghost">All groups</Button></Link>
          </div>
        </EntityHeader>

        {inviteOpen && isMember && (
          <Card className="space-y-2 p-3">
            <Input value={inviteQ} onChange={(e) => setInviteQ(e.target.value)} placeholder="Search people by name" />
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {people
                .filter((p) => !inviteQ || p.display_name?.toLowerCase().includes(inviteQ.toLowerCase()) || p.username?.toLowerCase().includes(inviteQ.toLowerCase()))
                .slice(0, 30)
                .map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded p-2 hover:bg-accent">
                    <p className="text-sm">{p.display_name} <span className="text-xs text-muted-foreground">@{p.username}</span></p>
                    <Button size="sm" onClick={() => invite(p.id)}>Invite</Button>
                  </div>
                ))}
            </div>
          </Card>
        )}

        <Card className="space-y-2 p-3">
          <p className="text-sm font-semibold">Members · {memberCount}</p>
          <div className="flex flex-wrap gap-3">
            {members.map((m) => (
              <Link key={m.user_id} to="/u/$username" params={{ username: m.username }} className="w-16 text-center">
                <Avatar src={m.avatar_url} name={m.display_name} seed={m.user_id} size="md" online={isOnline(m.user_id)} />
                <p className="truncate text-[10px] font-medium">{m.display_name}</p>
                {(m.role === "owner" || m.role === "admin") && (
                  <p className="text-[9px] font-semibold uppercase text-primary">{m.role}</p>
                )}
              </Link>
            ))}
          </div>
        </Card>

        {canPost && me && <Composer userId={me} churchId={null} groupId={group.id} onPosted={() => loadPosts(group.id)} />}

        {!canRead && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            This is a private group. Only members can see posts.
          </div>
        )}
        {canRead && posts.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No posts yet.</div>
        )}
        {canRead && me && posts.map((p) => <PostCard key={p.id} post={p} currentUserId={me} />)}
      </div>
    </AppLayout>
  );
}
