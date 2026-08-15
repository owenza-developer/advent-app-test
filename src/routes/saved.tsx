import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Copy, Share2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { PostCard, type FeedPost } from "@/components/PostCard";
import { ReadAloud } from "@/components/ReadAloud";
import { copyText, shareContent } from "@/lib/share";

export const Route = createFileRoute("/saved")({
  head: () => ({
    meta: [
      { title: "Saved — Posts, Verses & Hymns | AdventNet" },
      { name: "description", content: "Your saved AdventNet posts, saved Bible verses and favourite hymns in one place." },
      { property: "og:title", content: "Saved — Posts, Verses & Hymns | AdventNet" },
      { property: "og:description", content: "Your saved posts, verses and favourite hymns." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SavedPage,
});

type SavedVerse = {
  id: string; translation: string; book_name: string; chapter: number;
  verse_start: number; verse_end: number | null; text: string;
};
type FavHymn = { id: string; number: number; title: string; lyrics: string };

type Tab = "posts" | "verses" | "hymns";

function SavedPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("posts");
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [verses, setVerses] = useState<SavedVerse[]>([]);
  const [hymns, setHymns] = useState<FavHymn[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      const uid = u.user.id;
      setUserId(uid);

      const { data: saved } = await supabase.from("saved_posts").select("post_id, created_at").eq("user_id", uid).order("created_at", { ascending: false });
      const ids = (saved ?? []).map((r) => r.post_id);
      if (ids.length) {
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
      }

      const { data: sv } = await supabase
        .from("saved_verses")
        .select("id, translation, book_name, chapter, verse_start, verse_end, text")
        .eq("user_id", uid).order("created_at", { ascending: false });
      setVerses((sv ?? []) as SavedVerse[]);

      const { data: fav } = await supabase.from("hymn_favorites").select("hymn_id").eq("user_id", uid).order("created_at", { ascending: false });
      const hymnIds = (fav ?? []).map((r) => r.hymn_id);
      if (hymnIds.length) {
        const { data: hs } = await supabase.from("hymns").select("id, number, title, lyrics").in("id", hymnIds);
        setHymns((hs ?? []) as FavHymn[]);
      }

      setLoading(false);
    })();
  }, [navigate]);

  async function removeVerse(id: string) {
    await supabase.from("saved_verses").delete().eq("id", id);
    setVerses((v) => v.filter((x) => x.id !== id));
  }

  async function removeHymn(id: string) {
    if (!userId) return;
    await supabase.from("hymn_favorites").delete().eq("user_id", userId).eq("hymn_id", id);
    setHymns((h) => h.filter((x) => x.id !== id));
  }

  if (!userId) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;

  const tabs: { id: Tab; label: string }[] = [
    { id: "posts", label: `Posts${posts.length ? ` (${posts.length})` : ""}` },
    { id: "verses", label: `Verses${verses.length ? ` (${verses.length})` : ""}` },
    { id: "hymns", label: `Hymns${hymns.length ? ` (${hymns.length})` : ""}` },
  ];

  return (
    <AppLayout>
      <div className="space-y-3">
        <h1 className="px-4 text-xl font-semibold sm:px-0">Saved</h1>

        <div className="flex gap-2 px-4 sm:px-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`h-9 rounded-full px-4 text-xs font-semibold ${
                tab === t.id ? "grad-brand text-white" : "bg-muted text-muted-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading && <p className="px-4 text-sm text-muted-foreground sm:px-0">Loading…</p>}

        {!loading && tab === "posts" && (
          posts.length === 0 ? (
            <div className="mx-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground sm:mx-0">
              Posts you save will appear here.
            </div>
          ) : posts.map((p) => <PostCard key={p.id} post={p} currentUserId={userId} />)
        )}

        {!loading && tab === "verses" && (
          <div className="space-y-2 px-4 sm:px-0">
            {verses.length === 0 && (
              <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                Verses you save from the Bible will appear here.
              </div>
            )}
            {verses.map((v) => {
              const ref = `${v.book_name} ${v.chapter}:${v.verse_start}${v.verse_end ? `-${v.verse_end}` : ""}`;
              const body = `${ref} (${v.translation}) — ${v.text}`;
              return (
                <div key={v.id} className="rounded-2xl bg-card p-3 soft-shadow">
                  <p className="text-xs font-semibold text-primary">{ref} · {v.translation}</p>
                  <p className="mt-1 leading-7">{v.text}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <ReadAloud text={body} showSpeed={false} />
                    <button aria-label="Copy verse" onClick={() => copyText(body)}
                      className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Copy className="h-4 w-4" /></button>
                    <button aria-label="Share verse" onClick={() => shareContent({ title: ref, text: body })}
                      className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Share2 className="h-4 w-4" /></button>
                    <button aria-label="Remove saved verse" onClick={() => removeVerse(v.id)}
                      className="grid h-9 w-9 place-items-center rounded-full bg-muted text-destructive hover:bg-accent"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!loading && tab === "hymns" && (
          <div className="space-y-2 px-4 sm:px-0">
            {hymns.length === 0 && (
              <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                Hymns you favourite will appear here.
              </div>
            )}
            {hymns.map((h) => {
              const body = `${h.number}. ${h.title}\n\n${h.lyrics}`;
              return (
                <div key={h.id} className="rounded-2xl bg-card p-3 soft-shadow">
                  <p className="font-semibold">{h.number}. {h.title}</p>
                  <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-muted-foreground">{h.lyrics}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <ReadAloud text={body} showSpeed={false} />
                    <button aria-label="Copy hymn" onClick={() => copyText(body)}
                      className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Copy className="h-4 w-4" /></button>
                    <button aria-label="Share hymn" onClick={() => shareContent({ title: h.title, text: body })}
                      className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Share2 className="h-4 w-4" /></button>
                    <button aria-label="Remove favourite hymn" onClick={() => removeHymn(h.id)}
                      className="grid h-9 w-9 place-items-center rounded-full bg-muted text-destructive hover:bg-accent"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
