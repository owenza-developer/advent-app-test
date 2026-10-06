import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Heart, MessageCircle, Share2, Bookmark, Plus, X } from "lucide-react";
import { Composer } from "@/components/Composer";
import { toast } from "sonner";

type Reel = {
  id: string;
  author_id: string;
  content: string | null;
  video_url: string | null;
  created_at: string;
  profile?: { display_name: string; username: string; avatar_url: string | null } | null;
};

export const Route = createFileRoute("/reels")({
  head: () => ({ meta: [{ title: "Reels — AdventNet" }] }),
  component: ReelsPage,
});

function ReelsPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [churchId, setChurchId] = useState<string | null>(null);
  const [reels, setReels] = useState<Reel[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setUserId(u.user.id);
      const { data: m } = await supabase.from("user_memberships").select("church_id").eq("user_id", u.user.id).maybeSingle();
      setChurchId(m?.church_id ?? null);
    })();
  }, [navigate]);

  const load = useCallback(async () => {
    // Two-step fetch: any post with a video shows here as a reel
    const { data: raw } = await supabase
      .from("posts")
      .select("id, author_id, content, video_url, created_at")
      .not("video_url", "is", null)
      .order("created_at", { ascending: false })
      .limit(30);
    const list = raw ?? [];
    const ids = Array.from(new Set(list.map((r) => r.author_id)));
    let map = new Map<string, Reel["profile"]>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", ids);
      map = new Map((profs ?? []).map((p) => [p.id, { display_name: p.display_name, username: p.username, avatar_url: p.avatar_url }]));
    }
    setReels(list.map((r) => ({ ...r, profile: map.get(r.author_id) ?? null })));
  }, []);

  useEffect(() => { if (userId) load(); }, [userId, load]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const videos = Array.from(el.querySelectorAll("video"));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const v = entry.target as HTMLVideoElement;
        if (entry.intersectionRatio > 0.6) v.play().catch(() => {});
        else v.pause();
      });
    }, { threshold: [0, 0.6, 1] });
    videos.forEach((v) => observer.observe(v));
    return () => observer.disconnect();
  }, [reels]);

  if (!userId) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;

  return (
    <div className="fixed inset-0 z-50 bg-black">
      <div ref={containerRef} className="h-dvh snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none]">
        {reels.length === 0 && (
          <div className="grid h-full place-items-center text-center text-white/70">
            <div>
              <p className="mb-4">No reels yet.</p>
              <Button onClick={() => setShowComposer(true)} variant="secondary">Create the first reel</Button>
            </div>
          </div>
        )}
        {reels.map((r) => <ReelItem key={r.id} reel={r} userId={userId} />)}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-4 text-white">
        <button
          onClick={() => navigate({ to: "/" })}
          aria-label="Close reels"
          className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-black/40"
        >
          <X className="h-5 w-5" />
        </button>
        <span className="text-lg font-semibold">Reels</span>
        <button
          onClick={() => setShowComposer(true)}
          aria-label="Create reel"
          className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-black/40"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>

      {showComposer && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4">
          <div className="w-full max-w-md">
            <div className="mb-2 flex justify-end">
              <Button size="icon" variant="secondary" onClick={() => setShowComposer(false)}><X className="h-4 w-4" /></Button>
            </div>
            <Composer userId={userId} churchId={churchId} reelMode onPosted={() => { setShowComposer(false); load(); toast.success("Reel posted"); }} />
          </div>
        </div>
      )}
    </div>
  );
}

function ReelItem({ reel, userId }: { reel: Reel; userId: string }) {
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    supabase.from("post_likes").select("user_id", { count: "exact" }).eq("post_id", reel.id).then(({ data, count }) => {
      setLikes(count ?? 0);
      setLiked((data ?? []).some((r) => r.user_id === userId));
    });
    supabase.from("saved_posts").select("post_id").eq("post_id", reel.id).eq("user_id", userId).maybeSingle()
      .then(({ data }) => setSaved(!!data));
  }, [reel.id, userId]);

  async function toggleLike() {
    if (liked) {
      setLiked(false); setLikes((c) => c - 1);
      await supabase.from("post_likes").delete().eq("post_id", reel.id).eq("user_id", userId);
    } else {
      setLiked(true); setLikes((c) => c + 1);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("post_likes") as any).insert({ post_id: reel.id, user_id: userId });
    }
  }
  async function toggleSave() {
    if (saved) { setSaved(false); await supabase.from("saved_posts").delete().eq("post_id", reel.id).eq("user_id", userId); }
    else { setSaved(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("saved_posts") as any).insert({ post_id: reel.id, user_id: userId }); }
  }
  async function share() {
    const url = `${window.location.origin}/reels`;
    try { if (navigator.share) await navigator.share({ title: "AdventNet Reel", text: reel.content ?? "", url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); } } catch { /* */ }
  }

  return (
    <div className="relative h-dvh w-full snap-start">
      {reel.video_url && <video src={reel.video_url} loop playsInline className="h-full w-full object-cover" />}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-white">
        <p className="text-sm font-semibold">{reel.profile?.display_name ?? "Member"}</p>
        {reel.content && <p className="mt-1 line-clamp-3 text-sm opacity-90">{reel.content}</p>}
      </div>
      <div className="absolute right-3 bottom-20 flex flex-col items-center gap-4 text-white">
        <button onClick={toggleLike} className="flex flex-col items-center">
          <Heart className={`h-7 w-7 ${liked ? "fill-red-500 text-red-500" : ""}`} />
          <span className="text-xs">{likes}</span>
        </button>
        <button className="flex flex-col items-center"><MessageCircle className="h-7 w-7" /></button>
        <button onClick={toggleSave}><Bookmark className={`h-7 w-7 ${saved ? "fill-current" : ""}`} /></button>
        <button onClick={share}><Share2 className="h-7 w-7" /></button>
      </div>
    </div>
  );
}
