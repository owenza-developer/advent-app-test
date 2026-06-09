import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Heart, MessageCircle, Globe2, Church, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type FeedPost = {
  id: string;
  author_id: string;
  content: string | null;
  image_url: string | null;
  scope: "public" | "church" | "department";
  created_at: string;
  profile?: { display_name: string; avatar_url: string | null } | null;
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
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Array<{ id: string; content: string; created_at: string; author_id: string; profile?: { display_name: string } | null }>>([]);
  const [newComment, setNewComment] = useState("");

  useEffect(() => {
    supabase.from("post_likes").select("user_id", { count: "exact" }).eq("post_id", post.id).then(({ data, count }) => {
      setLikes(count ?? 0);
      setLiked((data ?? []).some((r) => r.user_id === currentUserId));
    });
  }, [post.id, currentUserId]);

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
    <Card className="p-3">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15 font-semibold text-primary">
          {initial}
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
      </div>
      {post.image_url && (
        <img src={post.image_url} alt="" className="mt-3 w-full rounded-md object-cover" />
      )}
      <div className="mt-2 flex items-center gap-1 border-t pt-2 text-sm">
        <Button variant="ghost" size="sm" onClick={toggleLike} className={liked ? "text-primary" : ""}>
          <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} /> {likes || ""}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { setShowComments((v) => !v); if (!showComments) loadComments(); }}>
          <MessageCircle className="h-4 w-4" /> Comment
        </Button>
      </div>
      {showComments && (
        <div className="mt-2 space-y-2 border-t pt-2">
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
