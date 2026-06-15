import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Composer } from "@/components/Composer";
import { PostCard, type FeedPost } from "@/components/PostCard";

export const Route = createFileRoute("/d/$id")({
  head: ({ params }) => ({ meta: [{ title: `Department — AdventNet` }] }),
  component: DeptPage,
});

type Dept = { id: string; name: string };

function DeptPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [dept, setDept] = useState<Dept | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);

  const loadPosts = useCallback(async (deptId: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: raw } = await (supabase.from("posts") as any).select("id, author_id, content, image_url, video_url, is_reel, scope, created_at").eq("department_id", deptId).order("created_at", { ascending: false });
    const list = (raw ?? []) as Array<FeedPost & { author_id: string }>;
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
      const { data: d } = await supabase.from("departments").select("id, name").eq("id", id).maybeSingle();
      if (!d) return;
      setDept(d as Dept);
      loadPosts(d.id);
    })();
  }, [id, navigate, loadPosts]);

  if (!dept) return <AppLayout><div className="p-6 text-center text-sm text-muted-foreground">Loading…</div></AppLayout>;

  return (
    <AppLayout>
      <div className="space-y-3">
        <Card className="p-4">
          <h1 className="text-xl font-semibold">{dept.name}</h1>
          <p className="text-xs text-muted-foreground">Department feed</p>
          <Link to="/departments" className="mt-1 inline-block text-xs text-primary">All departments</Link>
        </Card>
        {me && <Composer userId={me} churchId={null} initialScope="department" initialDepartmentId={dept.id} onPosted={() => loadPosts(dept.id)} />}
        {posts.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No posts yet in this department.</div>
        )}
        {me && posts.map((p) => <PostCard key={p.id} post={p} currentUserId={me} />)}
      </div>
    </AppLayout>
  );
}
