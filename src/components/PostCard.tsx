import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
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

type Comment = {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  profile?: { display_name: string; username: string; avatar_url: string | null } | null;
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
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [commentCount, setCommentCount] = useState(0);

  const isOwn = post.author_id === currentUserId;
  const authorHref = post.profile?.username ? `/u/${post.profile.username}` : null;

  useEffect(() => {
    supabase.from("post_likes").select("user_id", { count: "exact" }).eq("post_id", post.id).then(({ data, count }) => {
      setLikes(count ?? 0);
      setLiked((data ?? []).some((r) => r.user_id === currentUserId));
    });
    supabase.from("post_comments").select("id", { count: "exact", head: true }).eq("post_id", post.id).then(({ count }) => setCommentCount(count ?? 0));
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
    try {
      if (navigator.share) await navigator.share({ title: "AdventNet post", text: post.content ?? "", url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch { /* */ }
  }

  async function loadComments() {
    const { data: raw } = await supabase
      .from("post_comments")
      .select("id, content, created_at, author_id")
      .eq("post_id", post.id)
      .order("created_at", { ascending: true });
    const list = raw ?? [];
    const ids = Array.from(new Set(list.map((c) => c.author_id)));
    let map = new Map<string, Comment["profile"]>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", ids);
      map = new Map((profs ?? []).map((p) => [p.id, { display_name: p.display_name, username: p.username, avatar_url: p.avatar_url }]));
    }
    setComments(list.map((c) => ({ ...c, profile: map.get(c.author_id) ?? null })));
    setCommentCount(list.length);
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
  const AvatarBox = (
    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 font-semibold text-primary">
      {post.profile?.avatar_url ? <img src={post.profile.avatar_url} alt="" className="h-full w-full object-cover" /> : initial}
    </div>
  );

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-start gap-3 p-3">
        {authorHref ? <Link to={authorHref}>{AvatarBox}</Link> : AvatarBox}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            {authorHref ? (
              <Link to={authorHref} className="truncate font-medium hover:underline">{post.profile?.display_name ?? "Member"}</Link>
            ) : (
              <span className="truncate font-medium">{post.profile?.display_name ?? "Member"}</span>
            )}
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
      {post.image_url && <img src={post.image_url} alt="" className="w-full object-cover" />}
      {post.video_url && <video src={post.video_url} controls playsInline className="w-full bg-black" />}
      <div className="flex items-center gap-1 border-t px-2 py-1 text-sm">
        <Button variant="ghost" size="sm" onClick={toggleLike} className={liked ? "text-primary" : ""}>
          <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} /> {likes || ""}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { setShowComments((v) => !v); if (!showComments) loadComments(); }}>
          <MessageCircle className="h-4 w-4" /> {commentCount || "Comment"}
        </Button>
        <Button variant="ghost" size="sm" onClick={share}>
          <Share2 className="h-4 w-4" /> Share
        </Button>
        <Button variant="ghost" size="sm" onClick={toggleSave} className={`ml-auto ${saved ? "text-primary" : ""}`}>
          <Bookmark className={`h-4 w-4 ${saved ? "fill-current" : ""}`} />
        </Button>
      </div>
      {showComments && (
        <div className="space-y-2 border-t bg-muted/30 p-3">
          {comments.length === 0 && <p className="text-center text-xs text-muted-foreground">Be the first to comment.</p>}
          {comments.map((c) => {
            const href = c.profile?.username ? `/u/${c.profile.username}` : null;
            const ini = (c.profile?.display_name ?? "?").charAt(0).toUpperCase();
            return (
              <div key={c.id} className="flex gap-2">
                {href ? (
                  <Link to={href} className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-xs font-semibold text-primary">
                    {c.profile?.avatar_url ? <img src={c.profile.avatar_url} alt="" className="h-full w-full object-cover" /> : ini}
                  </Link>
                ) : (
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{ini}</div>
                )}
                <div className="min-w-0 flex-1 rounded-2xl bg-card px-3 py-2 text-sm shadow-sm">
                  {href ? (
                    <Link to={href} className="font-medium hover:underline">{c.profile?.display_name ?? "Member"}</Link>
                  ) : (
                    <span className="font-medium">{c.profile?.display_name ?? "Member"}</span>
                  )}
                  <span className="ml-2 text-[10px] text-muted-foreground">{timeAgo(c.created_at)}</span>
                  <p className="mt-0.5 whitespace-pre-wrap">{c.content}</p>
                </div>
              </div>
            );
          })}
          <div className="flex gap-2 pt-1">
            <Input value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Write a comment…"
              onKeyDown={(e) => { if (e.key === "Enter") addComment(); }} />
            <Button size="sm" onClick={addComment}>Send</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
