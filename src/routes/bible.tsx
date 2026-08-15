import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bookmark, Copy, Search, Share2, Minus, Plus, ChevronLeft, ChevronRight } from "lucide-react";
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
      { title: "Bible — Read, Search & Listen | AdventNet" },
      { name: "description", content: "Browse books and chapters, search verses, bookmark passages, adjust text size and listen to the Bible — free on AdventNet." },
      { property: "og:title", content: "Bible — Read, Search & Listen | AdventNet" },
      { property: "og:description", content: "Browse, search, bookmark and listen to the Bible free on AdventNet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BiblePage,
});

const SIZE_KEY = "an.bible.size";

function BiblePage() {
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [translation, setTranslation] = useState("KJV");
  const [books, setBooks] = useState<BibleBook[]>([]);
  const [bookId, setBookId] = useState(1);
  const [chapter, setChapter] = useState(1);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [loading, setLoading] = useState(true);
  const [size, setSize] = useState(17);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  const book = useMemo(() => books.find((b) => b.bookid === bookId), [books, bookId]);

  useEffect(() => {
    const s = Number(localStorage.getItem(SIZE_KEY));
    if (s) setSize(s);
    fetchTranslations().then(setTranslations).catch(() => undefined);
    supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null));
  }, []);

  useEffect(() => { localStorage.setItem(SIZE_KEY, String(size)); }, [size]);

  // Restore where the user stopped reading (once).
  useEffect(() => {
    if (!uid || restored) return;
    (async () => {
      const { data } = await supabase
        .from("reading_positions").select("ref").eq("user_id", uid).eq("kind", "bible").maybeSingle();
      const ref = data?.ref as { translation?: string; bookId?: number; chapter?: number } | null;
      if (ref?.bookId) {
        if (ref.translation) setTranslation(ref.translation);
        setBookId(ref.bookId);
        setChapter(ref.chapter ?? 1);
      }
      setRestored(true);
    })();
  }, [uid, restored]);

  useEffect(() => {
    let alive = true;
    fetchBooks(translation).then((b) => { if (alive) setBooks(b); }).catch(() => undefined);
    return () => { alive = false; };
  }, [translation]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchChapter(translation, bookId, chapter)
      .then((v) => { if (alive) { setVerses(v); setLoading(false); } })
      .catch(() => { if (alive) { setVerses([]); setLoading(false); } });
    return () => { alive = false; };
  }, [translation, bookId, chapter]);

  // Save reading position.
  useEffect(() => {
    if (!uid || !restored) return;
    supabase.from("reading_positions").upsert({
      user_id: uid, kind: "bible", ref: { translation, bookId, chapter }, updated_at: new Date().toISOString(),
    }).then(() => undefined);
  }, [uid, restored, translation, bookId, chapter]);

  const chapterText = () =>
    `${book?.name ?? ""} ${chapter}\n\n` + verses.map((v) => `${v.verse}. ${v.text}`).join(" ");

  async function saveVerse(v: BibleVerse) {
    if (!uid) { toast.error("Sign in to save verses"); return; }
    const { error } = await supabase.from("saved_verses").insert({
      user_id: uid, translation, book_id: bookId, book_name: book?.name ?? String(bookId),
      chapter, verse_start: v.verse, text: v.text,
    });
    if (error) toast.error("Could not save verse");
    else toast.success("Verse saved");
  }

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) { setHits(null); return; }
    try {
      setHits(await searchBible(translation, query.trim()));
    } catch { toast.error("Search unavailable offline"); }
  }

  const langs = useMemo(() => {
    const m = new Map<string, Translation[]>();
    for (const t of translations) {
      const arr = m.get(t.language) ?? [];
      arr.push(t);
      m.set(t.language, arr);
    }
    return Array.from(m.entries());
  }, [translations]);

  return (
    <AppLayout>
      <div className="space-y-3 px-4 pb-6 sm:px-0">
        <h1 className="text-xl font-semibold">Bible</h1>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Translation"
            value={translation}
            onChange={(e) => { setTranslation(e.target.value); setHits(null); }}
            className="h-9 rounded-full bg-muted px-3 text-xs font-semibold"
          >
            {langs.length === 0 && <option value={translation}>{translation}</option>}
            {langs.map(([lang, ts]) => (
              <optgroup key={lang} label={lang}>
                {ts.map((t) => <option key={t.short_name} value={t.short_name}>{t.short_name} — {t.full_name}</option>)}
              </optgroup>
            ))}
          </select>

          <select
            aria-label="Book"
            value={bookId}
            onChange={(e) => { setBookId(Number(e.target.value)); setChapter(1); setHits(null); }}
            className="h-9 rounded-full bg-muted px-3 text-xs font-semibold"
          >
            {books.map((b) => <option key={b.bookid} value={b.bookid}>{b.name}</option>)}
          </select>

          <select
            aria-label="Chapter"
            value={chapter}
            onChange={(e) => { setChapter(Number(e.target.value)); setHits(null); }}
            className="h-9 rounded-full bg-muted px-3 text-xs font-semibold"
          >
            {Array.from({ length: book?.chapters ?? 1 }, (_, i) => i + 1).map((c) => (
              <option key={c} value={c}>Chapter {c}</option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <button aria-label="Decrease text size" onClick={() => setSize((s) => Math.max(13, s - 1))}
              className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Minus className="h-4 w-4" /></button>
            <button aria-label="Increase text size" onClick={() => setSize((s) => Math.min(28, s + 1))}
              className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"><Plus className="h-4 w-4" /></button>
          </div>
        </div>

        <form onSubmit={runSearch} className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-full bg-muted px-3">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search words or verses"
              aria-label="Search the Bible"
              className="h-10 w-full bg-transparent text-sm outline-none"
            />
          </div>
          <button type="submit" className="h-10 rounded-full grad-brand px-4 text-sm font-semibold text-white">Search</button>
        </form>

        {hits && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">{hits.length} results</p>
              <button onClick={() => setHits(null)} className="text-sm font-semibold text-primary">Back to reading</button>
            </div>
            {hits.map((h, i) => (
              <button
                key={`${h.book}-${h.chapter}-${h.verse}-${i}`}
                onClick={() => { setBookId(h.book); setChapter(h.chapter); setHits(null); }}
                className="block w-full rounded-2xl bg-card p-3 text-left soft-shadow"
              >
                <span className="text-xs font-semibold text-primary">
                  {books.find((b) => b.bookid === h.book)?.name ?? `Book ${h.book}`} {h.chapter}:{h.verse}
                </span>
                <span className="mt-1 block text-sm">{h.text}</span>
              </button>
            ))}
          </div>
        )}

        {!hits && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button aria-label="Previous chapter" disabled={chapter <= 1}
                  onClick={() => setChapter((c) => Math.max(1, c - 1))}
                  className="grid h-9 w-9 place-items-center rounded-full bg-muted disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                <span className="text-sm font-semibold">{book?.name} {chapter}</span>
                <button aria-label="Next chapter" disabled={chapter >= (book?.chapters ?? 1)}
                  onClick={() => setChapter((c) => Math.min(book?.chapters ?? 1, c + 1))}
                  className="grid h-9 w-9 place-items-center rounded-full bg-muted disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
              </div>
              <ReadAloud text={chapterText} label="Listen to this chapter" />
            </div>

            <div className="rounded-2xl bg-card p-4 soft-shadow">
              {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
              {!loading && verses.length === 0 && <p className="text-sm text-muted-foreground">Chapter unavailable offline.</p>}
              <div className="space-y-3" style={{ fontSize: size, lineHeight: 1.7 }}>
                {verses.map((v) => (
                  <p key={v.verse} className="group">
                    <span className="mr-1 align-super text-[0.7em] font-bold text-primary">{v.verse}</span>
                    {v.text}
                    <span className="ml-2 inline-flex gap-1 align-middle opacity-60">
                      <button aria-label="Save verse" onClick={() => saveVerse(v)}
                        className="grid h-7 w-7 place-items-center rounded-full hover:bg-accent"><Bookmark className="h-3.5 w-3.5" /></button>
                      <button aria-label="Copy verse" onClick={() => copyText(`${book?.name} ${chapter}:${v.verse} — ${v.text}`)}
                        className="grid h-7 w-7 place-items-center rounded-full hover:bg-accent"><Copy className="h-3.5 w-3.5" /></button>
                      <button aria-label="Share verse"
                        onClick={() => shareContent({ title: `${book?.name} ${chapter}:${v.verse}`, text: `${book?.name} ${chapter}:${v.verse} — ${v.text}` })}
                        className="grid h-7 w-7 place-items-center rounded-full hover:bg-accent"><Share2 className="h-3.5 w-3.5" /></button>
                    </span>
                  </p>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
