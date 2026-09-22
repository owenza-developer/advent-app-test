import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Copy, Heart, Search, Share2, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { ReadAloud } from "@/components/ReadAloud";
import { supabase } from "@/integrations/supabase/client";
import { copyText, shareContent } from "@/lib/share";

export const Route = createFileRoute("/hymns")({
  head: () => ({
    meta: [
      { title: "Hymns — Multi-language Hymnals | AdventNet" },
      { name: "description", content: "Search hymns by number, title or words, favourite them, share, copy and listen with read-aloud." },
      { property: "og:title", content: "Hymns — Multi-language Hymnals | AdventNet" },
      { property: "og:description", content: "Search, favourite, share and listen to hymns in multiple languages." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HymnsPage,
});

type Collection = { id: string; name: string; language: string; language_name: string };
type Hymn = { id: string; number: number; title: string; lyrics: string; author: string | null; tune: string | null };

function HymnsPage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionId, setCollectionId] = useState<string>("");
  const [hymns, setHymns] = useState<Hymn[]>([]);
  const [open, setOpen] = useState<Hymn | null>(null);
  const [q, setQ] = useState("");
  const [uid, setUid] = useState<string | null>(null);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null));
    supabase.from("hymn_collections").select("id, name, language, language_name").order("sort_order")
      .then(({ data }) => {
        const list = (data ?? []) as Collection[];
        setCollections(list);
        if (list[0]) setCollectionId(list[0].id);
        if (!list.length) setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!uid) return;
    supabase.from("hymn_favorites").select("hymn_id").eq("user_id", uid)
      .then(({ data }) => setFavs(new Set((data ?? []).map((r) => r.hymn_id))));
  }, [uid]);

  async function openHymn(h: Hymn) {
    setOpen(h);
    if (!uid) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.from("hymn_recent") as any).upsert(
      { user_id: uid, hymn_id: h.id, viewed_at: new Date().toISOString() },
      { onConflict: "user_id,hymn_id" },
    );
  }

  useEffect(() => {
    if (!collectionId) return;
    setLoading(true);
    supabase.from("hymns").select("id, number, title, lyrics, author, tune").eq("collection_id", collectionId).order("number")
      .then(({ data }) => { setHymns((data ?? []) as Hymn[]); setLoading(false); });
  }, [collectionId]);

  const collection = collections.find((c) => c.id === collectionId);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return hymns;
    return hymns.filter((h) =>
      String(h.number) === term ||
      h.title.toLowerCase().includes(term) ||
      h.lyrics.toLowerCase().includes(term),
    );
  }, [hymns, q]);

  async function toggleFav(h: Hymn) {
    if (!uid) { toast.error("Sign in to save favourites"); return; }
    if (favs.has(h.id)) {
      await supabase.from("hymn_favorites").delete().eq("user_id", uid).eq("hymn_id", h.id);
      setFavs((s) => { const n = new Set(s); n.delete(h.id); return n; });
    } else {
      await supabase.from("hymn_favorites").insert({ user_id: uid, hymn_id: h.id });
      setFavs((s) => new Set(s).add(h.id));
      toast.success("Added to favourites");
    }
  }

  if (open) {
    const body = `${open.number}. ${open.title}\n\n${open.lyrics}`;
    return (
      <AppLayout>
        <div className="space-y-3 px-4 pb-6 sm:px-0">
          <button onClick={() => setOpen(null)} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
            <ChevronLeft className="h-4 w-4" /> All hymns
          </button>
          <div className="rounded-2xl bg-card p-4 soft-shadow">
            <h1 className="text-lg font-semibold">{open.number}. {open.title}</h1>
            {(open.author || open.tune) && (
              <p className="mt-0.5 text-xs text-muted-foreground">{[open.author, open.tune].filter(Boolean).join(" · ")}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <ReadAloud text={body} lang={collection?.language} label="Listen to this hymn" />
              <button onClick={() => toggleFav(open)} aria-label="Favourite hymn"
                className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent">
                <Heart className={`h-4 w-4 ${favs.has(open.id) ? "fill-rose-500 text-rose-500" : ""}`} />
              </button>
              <button onClick={() => copyText(body)} aria-label="Copy hymn"
                className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Copy className="h-4 w-4" /></button>
              <button onClick={() => shareContent({ title: open.title, text: body })} aria-label="Share hymn"
                className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Share2 className="h-4 w-4" /></button>
            </div>
            <p className="mt-4 whitespace-pre-line leading-7">{open.lyrics}</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-3 px-4 pb-6 sm:px-0">
        <h1 className="text-xl font-semibold">Hymns</h1>

        <div className="flex flex-wrap gap-2">
          {collections.map((c) => (
            <button
              key={c.id}
              onClick={() => setCollectionId(c.id)}
              className={`h-9 rounded-full px-3 text-xs font-semibold ${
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
            className="h-10 w-full bg-transparent text-sm outline-none"
          />
        </div>

        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && filtered.length === 0 && (
          <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hymns found.</div>
        )}

        <div className="space-y-2">
          {filtered.map((h) => (
            <div key={h.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 soft-shadow">
              <button onClick={() => openHymn(h)} className="min-w-0 flex-1 text-left">
                <span className="block truncate font-semibold">{h.number}. {h.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{h.lyrics.split("\n")[0]}</span>
              </button>
              <button onClick={() => toggleFav(h)} aria-label="Favourite hymn"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-accent">
                <Heart className={`h-4 w-4 ${favs.has(h.id) ? "fill-rose-500 text-rose-500" : "text-muted-foreground"}`} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
