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
      { property: "og:title", content: "AdventNet — Adventist Social Network" },
      { property: "og:description", content: "Connect with the worldwide Adventist family — share, encourage, and grow together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type ProfileLite = { id: string; display_name: string; username: string; avatar_url: string | null };

type FeedFilter = "all" | "posts" | "reels";

function Index() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [churchId, setChurchId] = useState<string | null>(null);
  const [onboarded, setOnboarded] = useState<boolean>(true);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FeedFilter>("all");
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
      .select("id, author_id, content, image_url, video_url, media, is_reel, scope, created_at, org_id, posted_as_org")
      .is("group_id", null)
      .order("created_at", { ascending: false })
      .limit(50);
    const list = (raw ?? []) as unknown as (Omit<FeedPost, "profile" | "org"> & { org_id: string | null })[];
    const authorIds = Array.from(new Set(list.map((p) => p.author_id)));
    let profilesMap = new Map<string, ProfileLite>();
    if (authorIds.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", authorIds);
      profilesMap = new Map((profs ?? []).map((p) => [p.id, p as ProfileLite]));
    }
    const orgIds = Array.from(new Set(list.map((p) => p.org_id).filter((x): x is string => !!x)));
    let orgMap = new Map<string, NonNullable<FeedPost["org"]>>();
    if (orgIds.length) {
      const { data: orgRows } = await supabase
        .from("organizations").select("id, name, slug, avatar_url, is_official").in("id", orgIds);
      orgMap = new Map(((orgRows ?? []) as unknown as NonNullable<FeedPost["org"]>[]).map((o) => [o.id, o]));
    }
    const merged: FeedPost[] = list.map((p) => {
      const pr = profilesMap.get(p.author_id);
      return {
        ...p,
        org: p.org_id ? orgMap.get(p.org_id) ?? null : null,
        profile: pr ? { display_name: pr.display_name, username: pr.username, avatar_url: pr.avatar_url } : null,
      };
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

          <div className="sticky top-14 z-20 -mx-0 flex gap-1 border-b bg-background/95 px-3 py-2 backdrop-blur sm:top-14 sm:mx-0 sm:rounded-full sm:border sm:bg-card sm:px-1 sm:py-1">
            {([
              { id: "all", label: "All" },
              { id: "posts", label: "Posts" },
              { id: "reels", label: "Reels" },
            ] as const).map((t) => {
              const active = filter === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setFilter(t.id)}
                  className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {loading && <p className="py-6 text-center text-sm text-muted-foreground">Loading feed…</p>}
          {!loading && (() => {
            const filtered = posts.filter((p) =>
              filter === "all" ? true : filter === "reels" ? p.is_reel : !p.is_reel,
            );
            if (filtered.length === 0) {
              return (
                <div className="mx-3 rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground sm:mx-0">
                  {filter === "reels"
                    ? "No reels yet. Post a short video to start the reel feed!"
                    : filter === "posts"
                    ? "No posts yet. Share something with your community!"
                    : "No posts yet. Be the first to share an encouragement!"}
                </div>
              );
            }
            return (
              <div className="space-y-2 pb-6 sm:space-y-4">
                {filtered.map((p) => (
                  <PostCard key={p.id} post={p} currentUserId={userId} />
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    </AppLayout>
  );
}

