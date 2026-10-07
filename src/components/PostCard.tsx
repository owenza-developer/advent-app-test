import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { MessageCircle, Globe2, Church, Users, Bookmark, Share2, MoreHorizontal, Pencil, Trash2, Flag } from "lucide-react";
import { ReactionBar } from "@/components/ReactionBar";
import { reportContent } from "@/lib/report";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Avatar } from "@/components/Avatar";
import { usePresence } from "@/lib/usePresence";
import { OfficialBadge } from "@/components/OfficialBadge";


export type FeedPost = {
  id: string;
  author_id: string;
  content: string | null;
  image_url: string | null;
  video_url?: string | null;
  is_reel?: boolean;
  media?: unknown;
  scope: "public" | "church" | "department";
  created_at: string;
  posted_as_org?: boolean | null;
  org?: { id: string; name: string; slug: string; avatar_url: string | null; is_official: boolean } | null;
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

type MediaItem = { url: string; kind: "image" | "video" };

function MediaCarousel({ post }: { post: FeedPost }) {
  const [active, setActive] = useState(0);
  let items: MediaItem[] = Array.isArray(post.media) ? (post.media as MediaItem[]).filter((m) => m?.url) : [];
  if (!items.length) {
    if (post.image_url) items = [{ url: post.image_url, kind: "image" }];
    else if (post.video_url) items = [{ url: post.video_url, kind: "video" }];
  }
  if (!items.length) return null;
  return (
    <div className="relative w-full bg-black">
      <div
        className="flex aspect-[4/5] w-full snap-x snap-mandatory overflow-x-auto sm:aspect-square [scrollbar-width:none]"
        onScroll={(e) => {
          const el = e.currentTarget;
          setActive(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {items.map((m, i) => (
          <div key={i} className="h-full w-full shrink-0 snap-center">
            {m.kind === "video"
              ? <video src={m.url} controls playsInline className="h-full w-full object-cover" />
              : <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover" />}
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <>
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
            {active + 1}/{items.length}
          </span>
          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1">
            {items.map((_, i) => (
              <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === active ? "bg-white" : "bg-white/50"}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function PostCard({ post, currentUserId }: { post: FeedPost; currentUserId: string }) {
  const [saved, setSaved] = useState(false);
  const [following, setFollowing] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [commentCount, setCommentCount] = useState(0);
  const [content, setContent] = useState(post.content);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.content ?? "");
  const [deleted, setDeleted] = useState(false);

  const isOwn = post.author_id === currentUserId;
  const authorHref = post.profile?.username ? `/u/${post.profile.username}` : null;

  useEffect(() => {
    supabase.from("post_comments").select("id", { count: "exact", head: true }).eq("post_id", post.id).then(({ count }) => setCommentCount(count ?? 0));
    supabase.from("saved_posts").select("post_id").eq("post_id", post.id).eq("user_id", currentUserId).maybeSingle()
      .then(({ data }) => setSaved(!!data));
    if (!isOwn) {
      supabase.from("follows").select("id").eq("follower_id", currentUserId).eq("target_type", "user").eq("target_id", post.author_id).maybeSingle()
        .then(({ data }) => setFollowing(!!data));
    }
  }, [post.id, post.author_id, currentUserId, isOwn]);

  async function saveEdit() {
    const next = draft.trim();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("posts") as any).update({ content: next }).eq("id", post.id);
    if (error) return toast.error(error.message);
    setContent(next);
    setEditing(false);
    toast.success("Post updated");
  }

  async function removePost() {
    const { error } = await supabase.from("posts").delete().eq("id", post.id);
    if (error) return toast.error(error.message);
    setDeleted(true);
    toast.success("Post deleted");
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

  const { isOnline } = usePresence(currentUserId);
  const asOrg = !!post.posted_as_org && !!post.org;
  const AvatarBox = asOrg ? (
    <Avatar src={post.org?.avatar_url} name={post.org?.name} seed={post.org?.id} size="md" />
  ) : (
    <Avatar
      src={post.profile?.avatar_url}
      name={post.profile?.display_name}
      seed={post.author_id}
      size="md"
      online={isOnline(post.author_id)}
    />
  );

  const scopeLabel = post.scope === "public" ? "Public" : post.scope === "church" ? "Church" : "Department";

  if (deleted) return null;

  return (
    <article className="bg-card sm:rounded-2xl sm:soft-shadow">
      {/* header */}
      <div className="flex items-center gap-3 px-3 py-2.5">
        {asOrg ? (
          <Link to="/org/$slug" params={{ slug: post.org!.slug }}>{AvatarBox}</Link>
        ) : authorHref ? <Link to={authorHref}>{AvatarBox}</Link> : AvatarBox}
        <div className="min-w-0 flex-1 leading-tight">
          {asOrg ? (
            <Link to="/org/$slug" params={{ slug: post.org!.slug }} className="flex items-center gap-1 truncate text-sm font-semibold hover:underline">
              <span className="truncate">{post.org!.name}</span>
              {post.org!.is_official && <OfficialBadge />}
            </Link>
          ) : authorHref ? (
            <Link to={authorHref} className="block truncate text-sm font-semibold hover:underline">
              {post.profile?.display_name ?? "Member"}
            </Link>
          ) : (
            <span className="block truncate text-sm font-semibold">{post.profile?.display_name ?? "Member"}</span>
          )}
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            {asOrg ? <>Official account · {timeAgo(post.created_at)}</> : <><ScopeIcon scope={post.scope} /> {scopeLabel} · {timeAgo(post.created_at)}</>}
          </span>
        </div>
        {!asOrg && !isOwn && (
          <button
            onClick={toggleFollow}
            className={`text-sm font-semibold ${following ? "text-muted-foreground" : "text-primary"}`}
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
        {isOwn && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="Post options" className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-accent">
              <MoreHorizontal className="h-5 w-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-2xl border-border/40 soft-shadow">
              <DropdownMenuItem onClick={() => { setDraft(content ?? ""); setEditing(true); }}>
                <Pencil className="mr-2 h-4 w-4" /> Edit post
              </DropdownMenuItem>
              <DropdownMenuItem onClick={removePost} className="text-destructive focus:text-destructive">
                <Trash2 className="mr-2 h-4 w-4" /> Delete post
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {!isOwn && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="Post options" className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-accent">
              <MoreHorizontal className="h-5 w-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-2xl border-border/40 soft-shadow">
              <DropdownMenuItem onClick={() => reportContent(post.is_reel ? "reel" : "post", post.id, post.author_id)}>
                <Flag className="mr-2 h-4 w-4" /> Report
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

      </div>


      {/* media — swipeable carousel like Instagram */}
      <MediaCarousel post={post} />

      {/* actions */}
      <div className="flex items-center gap-4 px-3 pt-2.5">
        <ReactionBar postId={post.id} currentUserId={currentUserId} />
        <button
          aria-label="Comment"
          onClick={() => { setShowComments((v) => !v); if (!showComments) loadComments(); }}
        >
          <MessageCircle className="h-6 w-6" />
        </button>
        <button onClick={share} aria-label="Share"><Share2 className="h-6 w-6" /></button>
        <button onClick={toggleSave} aria-label="Save" className={`ml-auto ${saved ? "text-primary" : ""}`}>
          <Bookmark className={`h-6 w-6 ${saved ? "fill-current" : ""}`} />
        </button>
      </div>

      {/* caption */}
      <div className="space-y-1 px-3 pb-3 pt-2 text-sm">
        {editing ? (
          <div className="space-y-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full rounded-xl bg-muted/70 p-3 text-sm outline-none"
              rows={3}
            />
            <div className="flex gap-2">
              <button onClick={saveEdit} className="text-sm font-semibold text-primary">Save</button>
              <button onClick={() => { setEditing(false); setDraft(content ?? ""); }} className="text-sm text-muted-foreground">Cancel</button>
            </div>
          </div>
        ) : null}

        {!editing && content && (
          <p className="whitespace-pre-wrap">
            <span className="mr-1.5 font-semibold">{asOrg ? post.org!.name : (post.profile?.username ?? post.profile?.display_name ?? "Member")}</span>
            {content}
          </p>
        )}
        {commentCount > 0 && (
          <button
            className="text-sm text-muted-foreground"
            onClick={() => { setShowComments((v) => !v); if (!showComments) loadComments(); }}
          >
            View all {commentCount} comments
          </button>
        )}
      </div>

      {showComments && (
        <div className="space-y-2 px-3 pb-3">
          {comments.length === 0 && <p className="text-xs text-muted-foreground">Be the first to comment.</p>}
          {comments.map((c) => {
            const href = c.profile?.username ? `/u/${c.profile.username}` : null;
            const av = (
              <Avatar
                src={c.profile?.avatar_url}
                name={c.profile?.display_name}
                seed={c.author_id}
                size="sm"
                online={isOnline(c.author_id)}
              />
            );
            return (
              <div key={c.id} className="flex gap-2">
                {href ? <Link to={href}>{av}</Link> : av}
                <div className="min-w-0 flex-1 text-sm">
                  {href ? (
                    <Link to={href} className="font-semibold hover:underline">{c.profile?.display_name ?? "Member"}</Link>
                  ) : (
                    <span className="font-semibold">{c.profile?.display_name ?? "Member"}</span>
                  )}
                  <span className="ml-2 text-[11px] text-muted-foreground">{timeAgo(c.created_at)}</span>
                  <p className="whitespace-pre-wrap break-words">{c.content}</p>
                </div>
              </div>
            );
          })}
          <div className="flex items-center gap-2 rounded-full bg-muted px-3 py-1.5">
            <input
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Add a comment…"
              onKeyDown={(e) => { if (e.key === "Enter") addComment(); }}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <button onClick={addComment} className="text-sm font-semibold text-primary disabled:opacity-40" disabled={!newComment.trim()}>
              Post
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

