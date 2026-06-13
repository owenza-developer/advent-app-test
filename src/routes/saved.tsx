import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { PostCard, type FeedPost } from "@/components/PostCard";

export const Route = createFileRoute("/saved")({
  head: () => ({ meta: [{ title: "Saved — AdventNet" }] }),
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

      const { data: saved } = await supabase.from("saved_posts").select("post_id, created_at").eq("user_id", u.user.id).order("created_at", { ascending: false });
      const ids = (saved ?? []).map((r) => r.post_id);
      if (!ids.length) { setLoading(false); return; }

      const { data: raw } = await supabase.from("posts").select("id, author_id, content, image_url, video_url, is_reel, scope, created_at").in("id", ids);
      const list = raw ?? [];
      const authorIds = Array.from(new Set(list.map((p) => p.author_id)));
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", authorIds);
      const profMap = new Map((profs ?? []).map((p) => [p.id, p]));

      const ordered = ids
        .map((id) => list.find((p) => p.id === id))
        .filter(Boolean)
        .map((p) => {
          const pr = profMap.get((p as { author_id: string }).author_id);
          return { ...(p as Omit<FeedPost, "profile">), profile: pr ? { display_name: pr.display_name, username: pr.username, avatar_url: pr.avatar_url } : null };
        }) as FeedPost[];
      setPosts(ordered);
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
