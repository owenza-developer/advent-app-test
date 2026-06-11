import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Composer } from "@/components/Composer";
import { PostCard, type FeedPost } from "@/components/PostCard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Advent — Adventist Social" },
      { name: "description", content: "A social network built for Seventh-day Adventists to share, encourage, and connect across churches and departments." },
      { property: "og:title", content: "Advent — Adventist Social" },
      { property: "og:description", content: "Share, encourage, and connect with the worldwide Adventist family." },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [churchId, setChurchId] = useState<string | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setUserId(u.user.id);
      const { data: p } = await supabase.from("profiles").select("onboarded").eq("id", u.user.id).maybeSingle();
      if (!p?.onboarded) { navigate({ to: "/onboarding" }); return; }
      const { data: m } = await supabase.from("user_memberships").select("church_id").eq("user_id", u.user.id).maybeSingle();
      setChurchId(m?.church_id ?? null);
    })();
  }, [navigate]);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("posts")
      .select("id, author_id, content, image_url, video_url, is_reel, scope, created_at, profile:profiles(display_name, avatar_url)")
      .eq("is_reel", false)
      .order("created_at", { ascending: false })
      .limit(50);
    setPosts((data ?? []) as never);
    setLoading(false);
  }, []);

  useEffect(() => { if (userId) loadPosts(); }, [userId, loadPosts]);

  // Realtime: prepend new posts as they appear
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel("posts-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "posts" }, () => {
        loadPosts();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, loadPosts]);

  if (!userId) {
    return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;
  }

  return (
    <AppLayout>
      <div className="space-y-3">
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
