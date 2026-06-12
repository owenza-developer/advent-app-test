import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Composer } from "@/components/Composer";
import { PostCard, type FeedPost } from "@/components/PostCard";
import { Sparkles, Sun } from "lucide-react";
import { useSabbath } from "@/lib/useSabbath";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AdventNet — Adventist Social Network" },
      { name: "description", content: "A social network built for Seventh-day Adventists to share, encourage, and connect across churches and departments." },
      { property: "og:title", content: "AdventNet — Adventist Social Network" },
      { property: "og:description", content: "Share, encourage, and connect with the worldwide Adventist family." },
    ],
  }),
  component: Index,
});

type ProfileLite = { id: string; display_name: string; username: string; avatar_url: string | null };

function Index() {
  const navigate = useNavigate();
  const { isSabbath } = useSabbath();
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
      .eq("is_reel", false)
      .order("created_at", { ascending: false })
      .limit(50);
    const list = (raw ?? []) as Omit<FeedPost, "profile">[];
    // Fetch profiles separately so missing profile rows don't drop the post
    const authorIds = Array.from(new Set(list.map((p) => p.author_id)));
    let profilesMap = new Map<string, ProfileLite>();
    if (authorIds.length) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, display_name, username, avatar_url")
        .in("id", authorIds);
      profilesMap = new Map((profs ?? []).map((p) => [p.id, p as ProfileLite]));
    }
    const merged: FeedPost[] = list.map((p) => {
      const pr = profilesMap.get(p.author_id);
      return { ...p, profile: pr ? { display_name: pr.display_name, username: pr.username, avatar_url: pr.avatar_url } : null };
    });
    if (mounted.current) {
      setPosts(merged);
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (userId) loadPosts(); }, [userId, loadPosts]);

  // Realtime: prepend new posts as they appear
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`posts-feed-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "posts" }, () => loadPosts())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, loadPosts]);

  if (!userId) {
    return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;
  }

  return (
    <AppLayout>
      <div className="space-y-3">
        {!onboarded && (
          <Link to="/onboarding" className="block rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm hover:bg-primary/10">
            <span className="font-medium text-primary">Finish setting up your profile</span>
            <span className="block text-xs text-muted-foreground">Pick your conference, church and departments so we can connect you to the right community.</span>
          </Link>
        )}

        {/* Story-style rail: Devotion + Sabbath */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
          <Link to="/advent-ai" className="flex h-28 w-24 shrink-0 flex-col justify-between rounded-xl bg-gradient-to-b from-primary to-primary/70 p-2 text-primary-foreground shadow-sm">
            <Sparkles className="h-5 w-5" />
            <span className="text-xs font-semibold leading-tight">Today's Devotion</span>
          </Link>
          {isSabbath && (
            <div className="flex h-28 w-24 shrink-0 flex-col justify-between rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 p-2 text-white shadow-sm">
              <Sun className="h-5 w-5" />
              <span className="text-xs font-semibold leading-tight">Happy Sabbath</span>
            </div>
          )}
          <Link to="/reels" className="flex h-28 w-24 shrink-0 flex-col justify-between rounded-xl bg-gradient-to-b from-rose-500 to-rose-700 p-2 text-white shadow-sm">
            <span className="text-lg">🎬</span>
            <span className="text-xs font-semibold leading-tight">Reels</span>
          </Link>
          <Link to="/profile" className="flex h-28 w-24 shrink-0 flex-col justify-between rounded-xl border bg-card p-2 shadow-sm">
            <span className="text-lg">👤</span>
            <span className="text-xs font-semibold leading-tight">Your profile</span>
          </Link>
        </div>

        <Composer userId={userId} churchId={churchId} onPosted={loadPosts} />

        {loading && <p className="text-center text-sm text-muted-foreground">Loading feed…</p>}
        {!loading && posts.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No posts yet. Be the first to share an encouragement!
          </div>
        )}
        {posts.map((p) => <PostCard key={p.id} post={p} currentUserId={userId} />)}
      </div>
    </AppLayout>
  );
}
