import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { PostCard, type FeedPost } from "@/components/PostCard";

export const Route = createFileRoute("/saved")({
  head: () => ({ meta: [{ title: "Saved — Advent" }] }),
  component: SavedPage,
});

function SavedPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setUserId(u.user.id);
      const { data } = await supabase
        .from("saved_posts")
        .select("post:posts(id, author_id, content, image_url, video_url, is_reel, scope, created_at, profile:profiles(display_name, avatar_url))")
        .eq("user_id", u.user.id)
        .order("created_at", { ascending: false });
      const list = (data ?? []).map((r) => (r as unknown as { post: FeedPost }).post).filter(Boolean);
      setPosts(list);
      setLoading(false);
    })();
  }, [navigate]);

  if (!userId) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;

  return (
    <AppLayout>
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Saved posts</h1>
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && posts.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            Posts you save will appear here.
          </div>
        )}
        {posts.map((p) => <PostCard key={p.id} post={p} currentUserId={userId} />)}
      </div>
    </AppLayout>
  );
}
