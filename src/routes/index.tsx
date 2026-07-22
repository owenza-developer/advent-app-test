import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Composer } from "@/components/Composer";
import { PostCard, type FeedPost } from "@/components/PostCard";
import { StoryRail } from "@/components/StoryRail";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AdventNet — Adventist Social Network" },
      { name: "description", content: "Connect with the worldwide Adventist family — share, encourage, and grow together." },
    ],
  }),
  component: Index,
});

type ProfileLite = { id: string; display_name: string; username: string; avatar_url: string | null };

function Index() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [churchId, setChurchId] = useState<string | null>(null);
  const [onboarded, setOnboarded] = useState<boolean>(true);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      if (!mounted.current) return;
      setUserId(u.user.id);
      const { data: p } = await supabase.from("profiles").select("onboarded").eq("id", u.user.id).maybeSingle();
      setOnboarded(!!p?.onboarded);
      const { data: m } = await supabase.from("user_memberships").select("church_id").eq("user_id", u.user.id).maybeSingle();
      if (mounted.current) setChurchId(m?.church_id ?? null);
    })();
    return () => { mounted.current = false; };
  }, [navigate]);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    const { data: raw } = await supabase
      .from("posts")
      .select("id, author_id, content, image_url, video_url, is_reel, scope, created_at")
      .is("group_id", null)
      .eq("is_reel", false)
      .order("created_at", { ascending: false })
      .limit(50);
    const list = (raw ?? []) as Omit<FeedPost, "profile">[];
    const authorIds = Array.from(new Set(list.map((p) => p.author_id)));
    let profilesMap = new Map<string, ProfileLite>();
    if (authorIds.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", authorIds);
      profilesMap = new Map((profs ?? []).map((p) => [p.id, p as ProfileLite]));
    }
    const merged: FeedPost[] = list.map((p) => {
      const pr = profilesMap.get(p.author_id);
      return { ...p, profile: pr ? { display_name: pr.display_name, username: pr.username, avatar_url: pr.avatar_url } : null };
    });
    if (mounted.current) { setPosts(merged); setLoading(false); }
  }, []);

  useEffect(() => { if (userId) loadPosts(); }, [userId, loadPosts]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`posts-feed-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "posts" }, () => loadPosts())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, loadPosts]);

  if (!userId) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;

  return (
    <AppLayout fullBleed>
      <div className="mx-auto max-w-2xl">
        <div className="space-y-3 px-0 pt-3 sm:px-4">
          {!onboarded && (
            <Link
              to="/onboarding"
              className="mx-3 block rounded-2xl border border-primary/30 bg-primary/5 p-3 text-sm hover:bg-primary/10 sm:mx-0"
            >
              <span className="font-semibold text-primary">Finish setting up your profile</span>
              <span className="block text-xs text-muted-foreground">
                Pick your conference, church and departments so we can connect you to the right community.
              </span>
            </Link>
          )}

          <StoryRail userId={userId} />

          <div className="px-3 sm:px-0">
            <Composer userId={userId} churchId={churchId} onPosted={loadPosts} />
          </div>

          {loading && <p className="py-6 text-center text-sm text-muted-foreground">Loading feed…</p>}
          {!loading && posts.length === 0 && (
            <div className="mx-3 rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground sm:mx-0">
              No posts yet. Be the first to share an encouragement!
            </div>
          )}

          <div className="space-y-3 pb-6">
            {posts.map((p) => (
              <div key={p.id} className="sm:rounded-2xl sm:border sm:bg-card sm:shadow-sm [&>*]:sm:border-0">
                <PostCard post={p} currentUserId={userId} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

