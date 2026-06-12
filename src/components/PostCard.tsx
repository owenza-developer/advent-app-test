import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Heart, MessageCircle, Globe2, Church, Users, Bookmark, Share2, UserPlus, UserCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type FeedPost = {
  id: string;
  author_id: string;
  content: string | null;
  image_url: string | null;
  video_url?: string | null;
  is_reel?: boolean;
  scope: "public" | "church" | "department";
  created_at: string;
  profile?: { display_name: string; username?: string; avatar_url: string | null } | null;
};

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function ScopeIcon({ scope }: { scope: FeedPost["scope"] }) {
  if (scope === "public") return <Globe2 className="h-3 w-3" />;
  if (scope === "church") return <Church className="h-3 w-3" />;
  return <Users className="h-3 w-3" />;
}

export function PostCard({ post, currentUserId }: { post: FeedPost; currentUserId: string }) {
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [following, setFollowing] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Array<{ id: string; content: string; created_at: string; author_id: string; profile?: { display_name: string } | null }>>([]);
  const [newComment, setNewComment] = useState("");

  const isOwn = post.author_id === currentUserId;

  useEffect(() => {
    supabase.from("post_likes").select("user_id", { count: "exact" }).eq("post_id", post.id).then(({ data, count }) => {
      setLikes(count ?? 0);
      setLiked((data ?? []).some((r) => r.user_id === currentUserId));
    });
    supabase.from("saved_posts").select("post_id").eq("post_id", post.id).eq("user_id", currentUserId).maybeSingle()
      .then(({ data }) => setSaved(!!data));
    if (!isOwn) {
      supabase.from("follows").select("id").eq("follower_id", currentUserId).eq("target_type", "user").eq("target_id", post.author_id).maybeSingle()
        .then(({ data }) => setFollowing(!!data));
    }
  }, [post.id, post.author_id, currentUserId, isOwn]);

  async function toggleLike() {
    if (liked) {
      setLiked(false); setLikes((c) => c - 1);
      await supabase.from("post_likes").delete().eq("post_id", post.id).eq("user_id", currentUserId);
    } else {
      setLiked(true); setLikes((c) => c + 1);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("post_likes") as any).insert({ post_id: post.id, user_id: currentUserId });
    }
  }

  async function toggleSave() {
    if (saved) {
      setSaved(false);
      await supabase.from("saved_posts").delete().eq("post_id", post.id).eq("user_id", currentUserId);
      toast.success("Removed from saved");
    } else {
      setSaved(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("saved_posts") as any).insert({ post_id: post.id, user_id: currentUserId });
      toast.success("Saved");
    }
  }

  async function toggleFollow() {
    if (following) {
      setFollowing(false);
      await supabase.from("follows").delete().eq("follower_id", currentUserId).eq("target_type", "user").eq("target_id", post.author_id);
    } else {
      setFollowing(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("follows") as any).insert({ follower_id: currentUserId, target_type: "user", target_id: post.author_id });
      toast.success(`Following ${post.profile?.display_name ?? "member"}`);
    }
  }

  async function share() {
    const url = `${window.location.origin}/?post=${post.id}`;
    const shareData = { title: "Advent post", text: post.content ?? "Check this out on Advent", url };
    try {
      if (navigator.share) await navigator.share(shareData);
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch { /* user cancelled */ }
  }

  async function loadComments() {
    const { data } = await supabase
      .from("post_comments")
      .select("id, content, created_at, author_id, profile:profiles(display_name)")
      .eq("post_id", post.id)
      .order("created_at", { ascending: true });
    setComments((data ?? []) as never);
  }

  async function addComment() {
    if (!newComment.trim()) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("post_comments") as any).insert({
      post_id: post.id, author_id: currentUserId, content: newComment.trim(),
    });
    if (error) return toast.error(error.message);
    setNewComment("");
    loadComments();
  }

  const initial = (post.profile?.display_name ?? "?").charAt(0).toUpperCase();

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-start gap-3 p-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 font-semibold text-primary">
          {post.profile?.avatar_url ? <img src={post.profile.avatar_url} alt="" className="h-full w-full object-cover" /> : initial}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate font-medium">{post.profile?.display_name ?? "Member"}</span>
            <span className="text-xs text-muted-foreground">{timeAgo(post.created_at)}</span>
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              <ScopeIcon scope={post.scope} /> {post.scope}
            </span>
          </div>
          {post.content && <p className="mt-1 whitespace-pre-wrap text-sm">{post.content}</p>}
        </div>
        {!isOwn && (
          <Button variant={following ? "secondary" : "outline"} size="sm" onClick={toggleFollow} className="h-7 px-2 text-xs">
            {following ? <><UserCheck className="mr-1 h-3 w-3" />Following</> : <><UserPlus className="mr-1 h-3 w-3" />Follow</>}
          </Button>
        )}
      </div>
      {post.image_url && (
        <img src={post.image_url} alt="" className="w-full object-cover" />
      )}
      {post.video_url && (
        <video src={post.video_url} controls playsInline className="w-full bg-black" />
      )}
      <div className="flex items-center gap-1 border-t px-2 py-1 text-sm">
        <Button variant="ghost" size="sm" onClick={toggleLike} className={liked ? "text-primary" : ""}>
          <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} /> {likes || ""}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { setShowComments((v) => !v); if (!showComments) loadComments(); }}>
          <MessageCircle className="h-4 w-4" /> Comment
        </Button>
        <Button variant="ghost" size="sm" onClick={share}>
          <Share2 className="h-4 w-4" /> Share
        </Button>
        <Button variant="ghost" size="sm" onClick={toggleSave} className={`ml-auto ${saved ? "text-primary" : ""}`}>
          <Bookmark className={`h-4 w-4 ${saved ? "fill-current" : ""}`} />
        </Button>
      </div>
      {showComments && (
        <div className="space-y-2 border-t p-3">
          {comments.map((c) => (
            <div key={c.id} className="rounded-md bg-muted px-3 py-2 text-sm">
              <span className="font-medium">{c.profile?.display_name ?? "Member"}: </span>
              {c.content}
            </div>
          ))}
          <div className="flex gap-2">
            <Input value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Write a comment…"
              onKeyDown={(e) => { if (e.key === "Enter") addComment(); }} />
            <Button size="sm" onClick={addComment}>Send</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
