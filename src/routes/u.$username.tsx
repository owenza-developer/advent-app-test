import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MessageSquare, UserPlus, UserCheck } from "lucide-react";
import { PostCard, type FeedPost } from "@/components/PostCard";
import { toast } from "sonner";

export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({
    meta: [
      { title: `@${params.username} — AdventNet` },
      { name: "description", content: `View @${params.username}’s AdventNet profile, church community, and shared posts.` },
      { property: "og:title", content: `@${params.username} — AdventNet` },
      { property: "og:description", content: `View @${params.username}’s AdventNet profile, church community, and shared posts.` },
      { property: "og:type", content: "profile" },
      { property: "og:url", content: `https://advent-app-test.lovable.app/u/${encodeURIComponent(params.username)}` },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: `https://advent-app-test.lovable.app/u/${encodeURIComponent(params.username)}` }],
  }),
  component: UserProfile,
});

type Prof = { id: string; display_name: string; username: string; avatar_url: string | null; bio: string | null };
type Affiliation = { conference: { id: string; name: string } | null; church: { id: string; name: string } | null };

function UserProfile() {
  const { username } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [prof, setProf] = useState<Prof | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [following, setFollowing] = useState(false);
  const [hasStory, setHasStory] = useState(false);
  const [counts, setCounts] = useState({ posts: 0, followers: 0, following: 0 });
  const [busyMsg, setBusyMsg] = useState(false);
  const [affiliation, setAffiliation] = useState<Affiliation | null>(null);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);

      const { data: p } = await supabase.from("profiles").select("id, display_name, username, avatar_url, bio").ilike("username", username).maybeSingle();
      if (!p) return;
      setProf(p as Prof);

      const [{ data: membership }, { data: departmentRows }] = await Promise.all([
        supabase.from("user_memberships").select("conference:conferences(id, name), church:churches(id, name)").eq("user_id", p.id).maybeSingle(),
        supabase.from("user_departments").select("departments(id, name)").eq("user_id", p.id),
      ]);
      setAffiliation((membership as unknown as Affiliation | null) ?? null);
      setDepartments((departmentRows ?? []).map((row) => row.departments as unknown as { id: string; name: string }).filter(Boolean));

      const { data: raw } = await supabase.from("posts").select("id, author_id, content, image_url, video_url, is_reel, scope, created_at").eq("author_id", p.id).order("created_at", { ascending: false });
      setPosts((raw ?? []).map((r) => ({ ...r, profile: { display_name: p.display_name, username: p.username, avatar_url: p.avatar_url } })) as FeedPost[]);

      const [pc, fc, gc] = await Promise.all([
        supabase.from("posts").select("id", { count: "exact", head: true }).eq("author_id", p.id),
        supabase.from("follows").select("id", { count: "exact", head: true }).eq("target_type", "user").eq("target_id", p.id),
        supabase.from("follows").select("id", { count: "exact", head: true }).eq("follower_id", p.id),
      ]);
      const { data: act } = await supabase.rpc("users_with_active_story", { _ids: [p.id] });
      setHasStory(Array.isArray(act) && act.length > 0);
      setCounts({ posts: pc.count ?? 0, followers: fc.count ?? 0, following: gc.count ?? 0 });

      if (u.user.id !== p.id) {
        const { data: f } = await supabase.from("follows").select("id").eq("follower_id", u.user.id).eq("target_type", "user").eq("target_id", p.id).maybeSingle();
        setFollowing(!!f);
      }
    })();
  }, [username, navigate]);

  async function toggleFollow() {
    if (!me || !prof) return;
    if (following) {
      setFollowing(false);
      await supabase.from("follows").delete().eq("follower_id", me).eq("target_type", "user").eq("target_id", prof.id);
    } else {
      setFollowing(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("follows") as any).insert({ follower_id: me, target_type: "user", target_id: prof.id });
    }
  }

  async function message() {
    if (!prof) return;
    setBusyMsg(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("start_dm", { _other: prof.id });
    setBusyMsg(false);
    if (error) return toast.error(error.message);
    navigate({ to: "/messages/$id", params: { id: String(data) } });
  }

  if (!prof) {
    return <AppLayout><div className="p-6 text-center text-sm text-muted-foreground">Loading profile…</div></AppLayout>;
  }
  const initial = (prof.display_name || "?").charAt(0).toUpperCase();
  const isMe = me === prof.id;

  return (
    <AppLayout>
      <div className="space-y-3">
        <Card className="p-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              aria-label={hasStory ? "View story" : "Profile photo"}
              onClick={() => {
                if (!hasStory) return;
                if (isMe || following) navigate({ to: "/" });
                else toast("Follow to see their story");
              }}
              className={`shrink-0 rounded-full p-[3px] ${hasStory ? "grad-brand" : ""}`}
            >
              <span className="grid h-20 w-20 place-items-center overflow-hidden rounded-full border-2 border-background bg-primary/15 text-2xl font-semibold text-primary">
                {prof.avatar_url ? <img src={prof.avatar_url} alt="" className="h-full w-full object-cover" /> : initial}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{prof.display_name}</p>
              <p className="truncate text-sm text-muted-foreground">@{prof.username}</p>
              {prof.bio && <p className="mt-1 text-sm">{prof.bio}</p>}
            </div>
          </div>
          {(affiliation?.church || affiliation?.conference || departments.length > 0) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {affiliation?.church && (
                <Link to="/churches/$id" params={{ id: affiliation.church.id }} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                  {affiliation.church.name}
                </Link>
              )}
              {affiliation?.conference && (
                <Link to="/conferences/$id" params={{ id: affiliation.conference.id }} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                  {affiliation.conference.name}
                </Link>
              )}
              {departments.map((department) => (
                <Link key={department.id} to="/d/$id" params={{ id: department.id }} className="rounded-full bg-muted px-3 py-1 text-xs hover:bg-accent">
                  {department.name}
                </Link>
              ))}
            </div>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-center">
            <div><p className="text-lg font-semibold">{counts.posts}</p><p className="text-xs text-muted-foreground">Posts</p></div>
            <div><p className="text-lg font-semibold">{counts.followers}</p><p className="text-xs text-muted-foreground">Followers</p></div>
            <div><p className="text-lg font-semibold">{counts.following}</p><p className="text-xs text-muted-foreground">Following</p></div>
          </div>
          {!isMe && (
            <div className="mt-3 flex gap-2">
              <Button onClick={toggleFollow} variant={following ? "secondary" : "default"} className="flex-1">
                {following ? <><UserCheck className="mr-1 h-4 w-4" />Following</> : <><UserPlus className="mr-1 h-4 w-4" />Follow</>}
              </Button>
              <Button onClick={message} disabled={busyMsg} variant="outline" className="flex-1">
                <MessageSquare className="mr-1 h-4 w-4" /> Message
              </Button>
            </div>
          )}
          {isMe && <Link to="/profile" className="mt-3 block"><Button variant="outline" className="w-full">Edit profile</Button></Link>}
        </Card>

        <h2 className="px-1 text-sm font-semibold text-muted-foreground">Posts</h2>
        {posts.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No posts yet.</div>
        )}
        {me && posts.map((p) => <PostCard key={p.id} post={p} currentUserId={me} />)}
      </div>
    </AppLayout>
  );
}
