import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Copy, Heart, Search, Share2 } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { ReadAloud } from "@/components/ReadAloud";
import { supabase } from "@/integrations/supabase/client";
import { copyText, shareContent } from "@/lib/share";

export const Route = createFileRoute("/hymns")({
  head: () => ({
    meta: [
      { title: "Hymns — multilingual hymnals | AdventNet" },
      { name: "description", content: "Search hymns by number, title or words, favourite them, share, copy and listen with read-aloud." },
      { property: "og:title", content: "Hymns — multilingual hymnals | AdventNet" },
      { property: "og:description", content: "Hymnals in several languages with search, favourites and read-aloud." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HymnsPage,
});

type Collection = { id: string; code: string; name: string; language: string; language_name: string };
type Hymn = { id: string; number: number; title: string; lyrics: string; author: string | null; tune: string | null; collection_id: string };

function HymnsPage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionId, setCollectionId] = useState<string>("");
  const [hymns, setHymns] = useState<Hymn[]>([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Hymn | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: cols } = await supabase
        .from("hymn_collections").select("id, code, name, language, language_name").order("sort_order");
      setCollections(cols ?? []);
      if (cols?.length) setCollectionId(cols[0].id);
      const { data: u } = await supabase.auth.getUser();
      setUid(u.user?.id ?? null);
      if (u.user) {
        const { data: f } = await supabase.from("hymn_favorites").select("hymn_id").eq("user_id", u.user.id);
        setFavs(new Set((f ?? []).map((r) => r.hymn_id)));
      }
    })();
  }, []);

  useEffect(() => {
    if (!collectionId) return;
    let alive = true;
    setLoading(true);
    supabase
      .from("hymns").select("id, number, title, lyrics, author, tune, collection_id")
      .eq("collection_id", collectionId).order("number")
      .then(({ data }) => { if (alive) { setHymns(data ?? []); setLoading(false); } });
    return () => { alive = false; };
  }, [collectionId]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return hymns;
    return hymns.filter((h) =>
      String(h.number) === s || h.title.toLowerCase().includes(s) || h.lyrics.toLowerCase().includes(s));
  }, [hymns, q]);

  const collection = collections.find((c) => c.id === collectionId);

  async function toggleFav(h: Hymn) {
    if (!uid) { toast.error("Sign in to favourite hymns"); return; }
    const next = new Set(favs);
    if (favs.has(h.id)) {
      next.delete(h.id);
      await supabase.from("hymn_favorites").delete().eq("user_id", uid).eq("hymn_id", h.id);
    } else {
      next.add(h.id);
      await supabase.from("hymn_favorites").insert({ user_id: uid, hymn_id: h.id });
    }
    setFavs(next);
  }

  const hymnText = (h: Hymn) => `${h.number}. ${h.title}\n\n${h.lyrics}`;

  if (open) {
    return (
      <AppLayout>
        <div className="space-y-3 px-4 pb-6 sm:px-0">
          <button onClick={() => setOpen(null)} className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground">
            <ArrowLeft className="h-4 w-4" /> All hymns
          </button>
          <h1 className="text-xl font-bold tracking-tight">{open.number}. {open.title}</h1>
          {(open.author || open.tune) && (
            <p className="text-xs text-muted-foreground">{[open.author, open.tune].filter(Boolean).join(" · ")}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-2 soft-shadow">
            <ReadAloud text={() => hymnText(open)} lang={collection?.language} label="Listen to this hymn" />
            <div className="ml-auto flex items-center gap-1">
              <button aria-label="Favourite hymn" onClick={() => void toggleFav(open)} className="grid h-9 w-9 place-items-center rounded-full bg-muted">
                <Heart className={`h-4 w-4 ${favs.has(open.id) ? "fill-red-500 text-red-500" : ""}`} />
              </button>
              <button aria-label="Copy hymn" onClick={() => void copyText(hymnText(open))} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Copy className="h-4 w-4" /></button>
              <button aria-label="Share hymn" onClick={() => void shareContent({ title: open.title, text: hymnText(open) })} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Share2 className="h-4 w-4" /></button>
            </div>
          </div>
          <article className="whitespace-pre-wrap rounded-2xl bg-card p-4 leading-relaxed soft-shadow">{open.lyrics}</article>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-3 px-4 pb-6 sm:px-0">
        <h1 className="text-xl font-bold tracking-tight">Hymns</h1>
        <div className="flex flex-wrap gap-2">
          {collections.map((c) => (
            <button
              key={c.id}
              onClick={() => setCollectionId(c.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                c.id === collectionId ? "grad-brand text-white" : "bg-muted text-muted-foreground"
              }`}
            >
              {c.name} · {c.language_name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-full bg-muted px-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by number, title or words"
            aria-label="Search hymns"
            className="h-10 flex-1 bg-transparent text-sm outline-none"
          />
        </div>

        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && filtered.length === 0 && (
          <p className="rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground soft-shadow">No hymns matched.</p>
        )}
        <div className="space-y-2">
          {filtered.map((h) => (
            <div key={h.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 soft-shadow">
              <button onClick={() => setOpen(h)} className="flex-1 text-left">
                <div className="text-sm font-semibold">{h.number}. {h.title}</div>
                <div className="line-clamp-1 text-xs text-muted-foreground">{h.lyrics.split("\n")[0]}</div>
              </button>
              <button aria-label={`Favourite hymn ${h.number}`} onClick={() => void toggleFav(h)}>
                <Heart className={`h-5 w-5 ${favs.has(h.id) ? "fill-red-500 text-red-500" : "text-muted-foreground"}`} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
