import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Building2, Church, MapPin } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { Avatar } from "@/components/Avatar";
import { PostCard, type FeedPost } from "@/components/PostCard";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";

type CommunityKind = "church" | "conference";
type ChurchRow = {
  id: string;
  name: string;
  location: string | null;
  conference_id: string | null;
  avatar_url: string | null;
  description: string | null;
};
type ConferenceRow = {
  id: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
};
type ProfileRow = { id: string; display_name: string; username: string; avatar_url: string | null };

export function CommunityDetail({ kind, id }: { kind: CommunityKind; id: string }) {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [church, setChurch] = useState<ChurchRow | null>(null);
  const [conference, setConference] = useState<ConferenceRow | null>(null);
  const [churches, setChurches] = useState<ChurchRow[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        navigate({ to: "/auth" });
        return;
      }
      if (active) setUserId(auth.user.id);

      let churchIds: string[] = [];
      if (kind === "church") {
        const { data, error: fetchError } = await supabase
          .from("churches")
          .select("id, name, location, conference_id, avatar_url, description")
          .eq("id", id)
          .maybeSingle();
        if (fetchError) {
          if (active) setError("This church could not be loaded. Please try again.");
        } else if (!data) {
          if (active) setNotFound(true);
        } else {
          const row = data as ChurchRow;
          churchIds = [row.id];
          if (active) setChurch(row);
          if (row.conference_id) {
            const { data: parent } = await supabase
              .from("conferences")
              .select("id, name, avatar_url, description")
              .eq("id", row.conference_id)
              .maybeSingle();
            if (active) setConference((parent as ConferenceRow | null) ?? null);
          }
        }
      } else {
        const { data, error: fetchError } = await supabase
          .from("conferences")
          .select("id, name, avatar_url, description")
          .eq("id", id)
          .maybeSingle();
        if (fetchError) {
          if (active) setError("This conference could not be loaded. Please try again.");
        } else if (!data) {
          if (active) setNotFound(true);
        } else {
          const row = data as ConferenceRow;
          if (active) setConference(row);
          const { data: churchRows, error: churchesError } = await supabase
            .from("churches")
            .select("id, name, location, conference_id, avatar_url, description")
            .eq("conference_id", row.id)
            .order("name");
          if (churchesError) {
            if (active) setError("Churches in this conference could not be loaded.");
          } else {
            const rows = (churchRows ?? []) as ChurchRow[];
            churchIds = rows.map((item) => item.id);
            if (active) setChurches(rows);
          }
        }
      }

      if (churchIds.length > 0) {
        const { data: postRows, error: postsError } = await supabase
          .from("posts")
          .select("id, author_id, content, image_url, video_url, media, is_reel, scope, created_at")
          .eq("scope", "church")
          .in("church_id", churchIds)
          .is("removed_at", null)
          .eq("is_draft", false)
          .order("created_at", { ascending: false })
          .limit(50);
        if (postsError) {
          if (active) setError("Community posts could not be loaded. Please try again.");
        } else {
          const rows = postRows ?? [];
          const authorIds = Array.from(new Set(rows.map((post) => post.author_id)));
          const { data: profileRows } = authorIds.length
            ? await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", authorIds)
            : { data: [] as ProfileRow[] };
          const profileMap = new Map((profileRows ?? []).map((profile) => [profile.id, profile as ProfileRow]));
          const feedPosts = rows.map((post) => {
            const profile = profileMap.get(post.author_id);
            return {
              ...post,
              profile: profile
                ? { display_name: profile.display_name, username: profile.username, avatar_url: profile.avatar_url }
                : null,
            };
          }) as unknown as FeedPost[];
          if (active) setPosts(feedPosts);
        }
      }

      if (active) setLoading(false);
    }

    void load();
    return () => { active = false; };
  }, [id, kind, navigate]);

  const community = kind === "church" ? church : conference;
  const title = kind === "church" ? "Church community" : "Conference community";
  const Icon = kind === "church" ? Church : Building2;
  const directory = kind === "church" ? "/churches" : "/conferences";

  return (
    <AppLayout>
      <div className="space-y-6 px-3 pb-8 sm:px-0">
        <Link to={directory} className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All {kind === "church" ? "churches" : "conferences"}
        </Link>

        {loading && <p className="py-12 text-center text-sm text-muted-foreground">Loading community…</p>}
        {!loading && error && <p role="alert" className="py-8 text-center text-sm text-destructive">{error}</p>}
        {!loading && !error && notFound && (
          <Card className="px-5 py-12 text-center">
            <Icon className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">Community not found</p>
            <p className="mt-1 text-sm text-muted-foreground">It may have been removed or is not available to your account.</p>
          </Card>
        )}

        {!loading && !error && community && (
          <>
            <header className="space-y-4 border-b border-border/50 pb-5">
              <div className="flex items-center gap-4">
                <Avatar src={community.avatar_url} name={community.name} seed={community.id} size="xl" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase text-primary">{title}</p>
                  <h1 className="break-words text-2xl font-bold">{community.name}</h1>
                  {kind === "church" && church?.location && (
                    <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" /> {church.location}
                    </p>
                  )}
                </div>
              </div>
              {kind === "church" && conference && (
                <p className="text-sm text-muted-foreground">
                  Conference: <Link to="/conferences/$id" params={{ id: conference.id }} className="font-semibold text-primary hover:underline">{conference.name}</Link>
                </p>
              )}
              {community.description && <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">{community.description}</p>}
            </header>

            {kind === "conference" && (
              <section aria-labelledby="conference-churches">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <h2 id="conference-churches" className="text-lg font-semibold">Churches</h2>
                  <span className="text-sm text-muted-foreground">{churches.length}</span>
                </div>
                {churches.length ? (
                  <div className="space-y-2">
                    {churches.map((item) => (
                      <Link key={item.id} to="/churches/$id" params={{ id: item.id }} className="block">
                        <Card className="flex items-center gap-3 p-3 transition hover:bg-accent/60">
                          <Avatar src={item.avatar_url} name={item.name} seed={item.id} size="md" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{item.name}</span>
                            {item.location && <span className="block truncate text-xs text-muted-foreground">{item.location}</span>}
                          </span>
                        </Card>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="py-5 text-sm text-muted-foreground">No churches are listed in this conference yet.</p>
                )}
              </section>
            )}

            <section aria-labelledby="community-posts" className="space-y-3">
              <h2 id="community-posts" className="text-lg font-semibold">Church posts</h2>
              {posts.length ? (
                <div className="space-y-3">
                  {posts.map((post) => userId && <PostCard key={post.id} post={post} currentUserId={userId} />)}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Posts shared with {kind === "church" ? "this church" : "churches in this conference"} will appear here.
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}
