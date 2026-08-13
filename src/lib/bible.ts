/** Free Bible content (bolls.life) with local caching for low-data / offline reading. */
export type BibleBook = { bookid: number; name: string; chapters: number };
export type BibleVerse = { verse: number; text: string };
export type Translation = { short_name: string; full_name: string; language: string };

const API = "https://bolls.life";
const CACHE_PREFIX = "an.bible.";

export const FALLBACK_TRANSLATIONS: Translation[] = [
  { short_name: "KJV", full_name: "King James Version", language: "English" },
  { short_name: "NKJV", full_name: "New King James Version", language: "English" },
  { short_name: "WEB", full_name: "World English Bible", language: "English" },
  { short_name: "ASV", full_name: "American Standard Version", language: "English" },
  { short_name: "YLT", full_name: "Young's Literal Translation", language: "English" },
  { short_name: "RVR60", full_name: "Reina Valera 1960", language: "Español" },
  { short_name: "LSG", full_name: "Louis Segond", language: "Français" },
  { short_name: "LUT", full_name: "Luther Bibel", language: "Deutsch" },
];

function readCache<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}

function writeCache(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value)); } catch { /* quota */ }
}

export function stripHtml(s: string) {
  return s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

export async function fetchTranslations(): Promise<Translation[]> {
  const cached = readCache<Translation[]>("translations");
  if (cached?.length) return cached;
  try {
    const res = await fetch(`${API}/static/bolls/app/views/languages.json`);
    const json = (await res.json()) as { language: string; translations: { short_name: string; full_name: string }[] }[];
    const list = json.flatMap((l) => l.translations.map((t) => ({ ...t, language: l.language })));
    if (list.length) { writeCache("translations", list); return list; }
  } catch { /* offline */ }
  return FALLBACK_TRANSLATIONS;
}

export async function fetchBooks(translation: string): Promise<BibleBook[]> {
  const key = `books.${translation}`;
  const cached = readCache<BibleBook[]>(key);
  if (cached?.length) return cached;
  const res = await fetch(`${API}/get-books/${translation}/`);
  const json = (await res.json()) as BibleBook[];
  writeCache(key, json);
  return json;
}

export async function fetchChapter(translation: string, bookid: number, chapter: number): Promise<BibleVerse[]> {
  const key = `ch.${translation}.${bookid}.${chapter}`;
  const cached = readCache<BibleVerse[]>(key);
  if (cached?.length) return cached;
  const res = await fetch(`${API}/get-text/${translation}/${bookid}/${chapter}/`);
  const json = (await res.json()) as { verse: number; text: string }[];
  const verses = json.map((v) => ({ verse: v.verse, text: stripHtml(v.text) }));
  writeCache(key, verses);
  return verses;
}

export type SearchHit = { book: number; chapter: number; verse: number; text: string };

export async function searchBible(translation: string, query: string, limit = 60): Promise<SearchHit[]> {
  const res = await fetch(`${API}/v2/find/${translation}?search=${encodeURIComponent(query)}&match_case=false&match_whole=false&limit=${limit}`);
  const json = (await res.json()) as unknown;
  const rows = Array.isArray(json) ? json : ((json as { results?: unknown[] }).results ?? []);
  return (rows as { book: number; chapter: number; verse: number; text: string }[]).map((r) => ({
    book: r.book, chapter: r.chapter, verse: r.verse, text: stripHtml(r.text),
  }));
}
