import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bookmark, Copy, Loader2, Minus, Plus, Search, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { ReadAloud } from "@/components/ReadAloud";
import { supabase } from "@/integrations/supabase/client";
import { copyText, shareContent } from "@/lib/share";
import {
  fetchBooks, fetchChapter, fetchTranslations, searchBible,
  type BibleBook, type BibleVerse, type SearchHit, type Translation,
} from "@/lib/bible";

export const Route = createFileRoute("/bible")({
  head: () => ({
    meta: [
      { title: "Bible — read, search and listen | AdventNet" },
      { name: "description", content: "Browse books and chapters, search verses, bookmark passages, adjust text size and listen to the Bible. Free in AdventNet." },
      { property: "og:title", content: "Bible — read, search and listen | AdventNet" },
      { property: "og:description", content: "Browse, search, bookmark and listen to the Bible for free." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BiblePage,
});

const PREF_KEY = "an.bible.prefs";

function BiblePage() {
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [translation, setTranslation] = useState("KJV");
  const [books, setBooks] = useState<BibleBook[]>([]);
  const [bookId, setBookId] = useState(1);
  const [chapter, setChapter] = useState(1);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [loading, setLoading] = useState(true);
  const [fontSize, setFontSize] = useState(17);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  const book = useMemo(() => books.find((b) => b.bookid === bookId), [books, bookId]);

  // Preferences + last reading position (local first, then account)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        const p = JSON.parse(raw) as { translation?: string; bookId?: number; chapter?: number; fontSize?: number };
        if (p.translation) setTranslation(p.translation);
        if (p.bookId) setBookId(p.bookId);
        if (p.chapter) setChapter(p.chapter);
        if (p.fontSize) setFontSize(p.fontSize);
      }
    } catch { /* ignore */ }
    setRestored(true);

    supabase.auth.getUser().then(async ({ data }) => {
      const id = data.user?.id ?? null;
      setUid(id);
      if (!id) return;
      const { data: pos } = await supabase
        .from("reading_positions").select("ref").eq("user_id", id).eq("kind", "bible").maybeSingle();
      const ref = pos?.ref as { translation?: string; bookId?: number; chapter?: number } | null;
      if (ref?.bookId) {
        if (ref.translation) setTranslation(ref.translation);
        setBookId(ref.bookId);
        setChapter(ref.chapter ?? 1);
      }
    });
  }, []);

  useEffect(() => { fetchTranslations().then(setTranslations).catch(() => undefined); }, []);

  useEffect(() => {
    let alive = true;
    fetchBooks(translation).then((b) => { if (alive) setBooks(b); }).catch(() => undefined);
    return () => { alive = false; };
  }, [translation]);

  useEffect(() => {
    if (!restored) return;
    let alive = true;
    setLoading(true);
    fetchChapter(translation, bookId, chapter)
      .then((v) => { if (alive) setVerses(v); })
      .catch(() => { if (alive) setVerses([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [translation, bookId, chapter, restored]);

  // Persist position
  useEffect(() => {
    if (!restored) return;
    try { localStorage.setItem(PREF_KEY, JSON.stringify({ translation, bookId, chapter, fontSize })); } catch { /* ignore */ }
    if (!uid) return;
    const t = setTimeout(() => {
      void supabase.from("reading_positions").upsert(
        { user_id: uid, kind: "bible", ref: { translation, bookId, chapter }, updated_at: new Date().toISOString() },
        { onConflict: "user_id,kind" },
      );
    }, 800);
    return () => clearTimeout(t);
  }, [translation, bookId, chapter, fontSize, uid, restored]);

  const runSearch = useCallback(async () => {
    if (!query.trim()) { setHits(null); return; }
    setSearching(true);
    try { setHits(await searchBible(translation, query.trim())); }
    catch { toast.error("Search failed — check your connection"); }
    finally { setSearching(false); }
  }, [query, translation]);

  const ref = (v?: number) => `${book?.name ?? ""} ${chapter}${v ? `:${v}` : ""} (${translation})`;
  const chapterText = () => `${ref()}\n\n${verses.map((v) => `${v.verse}. ${v.text}`).join(" ")}`;

  async function saveVerse(v: BibleVerse) {
    if (!uid) { toast.error("Sign in to save verses"); return; }
    const { error } = await supabase.from("saved_verses").insert({
      user_id: uid, translation, book_id: bookId, book_name: book?.name ?? "", chapter,
      verse_start: v.verse, text: v.text,
    });
    if (error) toast.error("Could not save"); else toast.success("Saved to your verses");
  }

  return (
    <AppLayout>
      <div className="space-y-3 px-4 pb-6 sm:px-0">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Bible</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Free</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Translation"
            value={translation}
            onChange={(e) => { setTranslation(e.target.value); setHits(null); }}
            className="h-9 max-w-[45%] rounded-full bg-muted px-3 text-xs font-semibold"
          >
            {(translations.length ? translations : [{ short_name: translation, full_name: translation, language: "" }]).map((t) => (
              <option key={t.short_name} value={t.short_name}>{t.short_name} — {t.language}</option>
            ))}
          </select>
          <select
            aria-label="Book"
            value={bookId}
            onChange={(e) => { setBookId(Number(e.target.value)); setChapter(1); }}
            className="h-9 max-w-[35%] rounded-full bg-muted px-3 text-xs font-semibold"
          >
            {books.map((b) => <option key={b.bookid} value={b.bookid}>{b.name}</option>)}
          </select>
          <select
            aria-label="Chapter"
            value={chapter}
            onChange={(e) => setChapter(Number(e.target.value))}
            className="h-9 rounded-full bg-muted px-3 text-xs font-semibold"
          >
            {Array.from({ length: book?.chapters ?? 1 }, (_, i) => i + 1).map((c) => (
              <option key={c} value={c}>Ch {c}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-full bg-muted px-3">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void runSearch(); }}
              placeholder="Search a word or verse"
              aria-label="Search the Bible"
              className="h-10 flex-1 bg-transparent text-sm outline-none"
            />
            {query && (
              <button aria-label="Clear search" onClick={() => { setQuery(""); setHits(null); }}>
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            )}
          </div>
          <button
            onClick={() => void runSearch()}
            className="h-10 rounded-full grad-brand px-4 text-xs font-semibold text-white"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
          </button>
        </div>

        {hits ? (
          <div className="space-y-2">
            <div className="text-xs text-muted-foreground">{hits.length} result(s) for “{query}”</div>
            {hits.map((h, i) => (
              <button
                key={`${h.book}-${h.chapter}-${h.verse}-${i}`}
                onClick={() => { setBookId(h.book); setChapter(h.chapter); setHits(null); }}
                className="block w-full rounded-2xl bg-card p-3 text-left soft-shadow"
              >
                <div className="text-xs font-semibold text-primary">
                  {books.find((b) => b.bookid === h.book)?.name ?? `Book ${h.book}`} {h.chapter}:{h.verse}
                </div>
                <div className="text-sm text-muted-foreground">{h.text}</div>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card p-2 soft-shadow">
              <ReadAloud text={chapterText} label="Listen to this chapter" />
              <div className="flex items-center gap-1">
                <button aria-label="Decrease text size" onClick={() => setFontSize((s) => Math.max(13, s - 1))} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Minus className="h-4 w-4" /></button>
                <span className="w-8 text-center text-xs font-semibold">{fontSize}</span>
                <button aria-label="Increase text size" onClick={() => setFontSize((s) => Math.min(28, s + 1))} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Plus className="h-4 w-4" /></button>
                <button aria-label="Copy chapter" onClick={() => void copyText(chapterText())} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Copy className="h-4 w-4" /></button>
                <button aria-label="Share chapter" onClick={() => void shareContent({ title: ref(), text: chapterText() })} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Share2 className="h-4 w-4" /></button>
              </div>
            </div>

            <article className="rounded-2xl bg-card p-4 soft-shadow">
              <h2 className="mb-3 text-lg font-bold">{book?.name} {chapter}</h2>
              {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
              <div className="space-y-2" style={{ fontSize }}>
                {verses.map((v) => (
                  <p key={v.verse} className="group leading-relaxed">
                    <span className="mr-1 align-super text-[10px] font-bold text-primary">{v.verse}</span>
                    {v.text}
                    <span className="ml-1 inline-flex gap-1 align-middle opacity-60">
                      <button aria-label={`Save ${ref(v.verse)}`} onClick={() => void saveVerse(v)}><Bookmark className="h-3.5 w-3.5" /></button>
                      <button aria-label={`Copy ${ref(v.verse)}`} onClick={() => void copyText(`"${v.text}" — ${ref(v.verse)}`)}><Copy className="h-3.5 w-3.5" /></button>
                      <button aria-label={`Share ${ref(v.verse)}`} onClick={() => void shareContent({ title: ref(v.verse), text: `"${v.text}" — ${ref(v.verse)}` })}><Share2 className="h-3.5 w-3.5" /></button>
                    </span>
                  </p>
                ))}
              </div>
              <div className="mt-4 flex justify-between">
                <button
                  disabled={chapter <= 1}
                  onClick={() => setChapter((c) => Math.max(1, c - 1))}
                  className="rounded-full bg-muted px-4 py-2 text-xs font-semibold disabled:opacity-40"
                >Previous</button>
                <button
                  disabled={chapter >= (book?.chapters ?? 1)}
                  onClick={() => setChapter((c) => c + 1)}
                  className="rounded-full bg-muted px-4 py-2 text-xs font-semibold disabled:opacity-40"
                >Next</button>
              </div>
            </article>
          </>
        )}
      </div>
    </AppLayout>
  );
}
