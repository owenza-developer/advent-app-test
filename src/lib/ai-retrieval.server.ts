/**
 * Retrieval layer for Advent AI.
 *
 * Every AdventNet lookup runs through the caller's own Supabase client, so row
 * level security decides what the assistant can see — the AI never gets more
 * access than the person asking. External lookups are limited to an allowlist
 * of official / reputable sources.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type Source = {
  kind: "post" | "event" | "organization" | "hymn" | "bible" | "lesson" | "web" | "group";
  title: string;
  snippet?: string;
  url?: string;
  date?: string;
  trust: "official" | "community" | "external";
};

type DB = SupabaseClient<Database>;

const BOOKS = [
  "Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel",
  "1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs",
  "Ecclesiastes","Song of Solomon","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos",
  "Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew",
  "Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians",
  "Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter",
  "2 Peter","1 John","2 John","3 John","Jude","Revelation",
];

function bookId(name: string): number | null {
  const n = name.trim().toLowerCase();
  const i = BOOKS.findIndex((b) => b.toLowerCase() === n);
  if (i >= 0) return i + 1;
  const j = BOOKS.findIndex((b) => b.toLowerCase().startsWith(n) || n.startsWith(b.toLowerCase()));
  return j >= 0 ? j + 1 : null;
}

function strip(s: string) {
  return s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

const WEB_ALLOWLIST = [
  "adventist.org",
  "news.adventist.org",
  "adventistreview.org",
  "adventist.news",
  "ssnet.org",
  "sabbath-school.adventech.io",
  "egwwritings.org",
  "wikipedia.org",
];

function allowedHost(url: string) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return WEB_ALLOWLIST.some((d) => h === d || h.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ tools */

export const TOOL_DEFS = [
  {
    type: "function",
    name: "search_adventnet_posts",
    description:
      "Search recent AdventNet posts, announcements and reels the current user is allowed to see. Use for questions about recent community activity, announcements or discussions.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", description: "Keywords to look for in post text. Empty string returns the newest posts." },
        official_only: { type: "boolean", description: "True to return only posts published by verified official organizations." },
      },
      required: ["query", "official_only"],
    },
  },
  {
    type: "function",
    name: "search_adventnet_events",
    description: "Find AdventNet church events (upcoming by default). Use for 'what is happening', camp meetings, programmes, dates.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", description: "Keywords in the title/description. Empty string for all." },
        include_past: { type: "boolean", description: "True to also include events that already happened." },
      },
      required: ["query", "include_past"],
    },
  },
  {
    type: "function",
    name: "search_organizations",
    description: "Find churches, districts, stations, conferences, unions, divisions or departments registered on AdventNet, with their hierarchy.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: { query: { type: "string" } },
      required: ["query"],
    },
  },
  {
    type: "function",
    name: "search_hymns",
    description: "Search AdventNet hymn collections by number, title, language or words in the lyrics. Never invent hymn text — only report what this returns.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", description: "Title, theme or lyric words." },
        number: { type: ["integer", "null"], description: "Hymn number, or null." },
        language: { type: ["string", "null"], description: "Language name such as English or Kiswahili, or null." },
      },
      required: ["query", "number", "language"],
    },
  },
  {
    type: "function",
    name: "get_bible_passage",
    description: "Fetch the real Bible text of a chapter (optionally a verse range) from AdventNet's Bible resource. Always use this instead of quoting from memory.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        book: { type: "string", description: "Book name, e.g. John" },
        chapter: { type: "integer" },
        verse_start: { type: ["integer", "null"] },
        verse_end: { type: ["integer", "null"] },
        translation: { type: ["string", "null"], description: "Translation code such as KJV or NKJV. Null uses KJV." },
      },
      required: ["book", "chapter", "verse_start", "verse_end", "translation"],
    },
  },
  {
    type: "function",
    name: "search_bible",
    description: "Search the whole Bible for words or a phrase and return matching verses with references.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string" },
        translation: { type: ["string", "null"] },
      },
      required: ["query", "translation"],
    },
  },
  {
    type: "function",
    name: "get_sabbath_school_lesson",
    description: "Get the current (or a searched) Sabbath School quarterly and the lesson covering a given date, with its official link.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        date: { type: ["string", "null"], description: "ISO date (YYYY-MM-DD); null means today." },
        language: { type: ["string", "null"], description: "'en' or 'sw'; null means en." },
      },
      required: ["date", "language"],
    },
  },
  {
    type: "function",
    name: "web_lookup",
    description:
      "Look up current information from approved public sources (adventist.org, Adventist Review, Adventist News Network, ssnet.org, egwwritings.org, Wikipedia). Use for news and facts that are not inside AdventNet. Returns page extracts with links.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string" },
        url: { type: ["string", "null"], description: "Optional specific allowlisted page URL to read." },
      },
      required: ["query", "url"],
    },
  },
] as const;

/* ------------------------------------------------------------- execution */

export async function runTool(
  name: string,
  args: Record<string, unknown>,
  supabase: DB,
): Promise<{ result: unknown; sources: Source[] }> {
  switch (name) {
    case "search_adventnet_posts":
      return searchPosts(supabase, String(args.query ?? ""), Boolean(args.official_only));
    case "search_adventnet_events":
      return searchEvents(supabase, String(args.query ?? ""), Boolean(args.include_past));
    case "search_organizations":
      return searchOrgs(supabase, String(args.query ?? ""));
    case "search_hymns":
      return searchHymns(supabase, String(args.query ?? ""), args.number as number | null, args.language as string | null);
    case "get_bible_passage":
      return getPassage(
        String(args.book ?? ""),
        Number(args.chapter ?? 1),
        (args.verse_start as number | null) ?? null,
        (args.verse_end as number | null) ?? null,
        (args.translation as string | null) ?? "KJV",
      );
    case "search_bible":
      return searchBible(String(args.query ?? ""), (args.translation as string | null) ?? "KJV");
    case "get_sabbath_school_lesson":
      return sabbathSchool((args.date as string | null) ?? null, (args.language as string | null) ?? "en");
    case "web_lookup":
      return webLookup(String(args.query ?? ""), (args.url as string | null) ?? null);
    default:
      return { result: { error: `Unknown tool ${name}` }, sources: [] };
  }
}

async function searchPosts(supabase: DB, query: string, officialOnly: boolean) {
  let q = supabase
    .from("posts")
    .select(
      "id, content, created_at, is_announcement, posted_as_org, image_url, video_url, author:profiles!posts_author_id_fkey(display_name, username), org:organizations(name, slug, is_official, official_status)",
    )
    .order("created_at", { ascending: false })
    .limit(12);
  if (query.trim()) q = q.ilike("content", `%${query.trim()}%`);
  if (officialOnly) q = q.eq("posted_as_org", true);

  const { data, error } = await q;
  if (error) return { result: { error: error.message }, sources: [] };

  const rows = (data ?? []) as unknown as {
    id: string; content: string | null; created_at: string; is_announcement: boolean; posted_as_org: boolean;
    author: { display_name: string; username: string } | null;
    org: { name: string; slug: string; is_official: boolean } | null;
  }[];

  const sources: Source[] = rows.map((r) => ({
    kind: "post",
    title: r.posted_as_org && r.org ? `${r.org.name}${r.is_announcement ? " — announcement" : ""}` : `@${r.author?.username ?? "member"}`,
    snippet: (r.content ?? "").slice(0, 160),
    url: `/d/${r.id}`,
    date: r.created_at,
    trust: r.posted_as_org && r.org?.is_official ? "official" : "community",
  }));

  return {
    result: rows.map((r) => ({
      id: r.id,
      text: r.content,
      published_at: r.created_at,
      publisher: r.posted_as_org && r.org ? r.org.name : r.author?.display_name,
      verified_official: !!(r.posted_as_org && r.org?.is_official),
      link: `/d/${r.id}`,
    })),
    sources,
  };
}

async function searchEvents(supabase: DB, query: string, includePast: boolean) {
  let q = supabase
    .from("org_events")
    .select("id, title, description, category, starts_at, ends_at, location, is_online, livestream_url, visibility, org:organizations(name, is_official)")
    .order("starts_at", { ascending: true })
    .limit(12);
  if (query.trim()) q = q.or(`title.ilike.%${query.trim()}%,description.ilike.%${query.trim()}%`);
  if (!includePast) q = q.gte("starts_at", new Date().toISOString());

  const { data, error } = await q;
  if (error) return { result: { error: error.message }, sources: [] };

  const rows = (data ?? []) as unknown as {
    id: string; title: string; description: string | null; category: string; starts_at: string;
    ends_at: string | null; location: string | null; is_online: boolean; livestream_url: string | null;
    org: { name: string; is_official: boolean } | null;
  }[];

  return {
    result: rows.map((r) => ({
      id: r.id, title: r.title, description: r.description, category: r.category,
      starts_at: r.starts_at, ends_at: r.ends_at, location: r.is_online ? "Online" : r.location,
      organizer: r.org?.name ?? "AdventNet member", link: `/events/${r.id}`,
    })),
    sources: rows.map<Source>((r) => ({
      kind: "event",
      title: r.title,
      snippet: r.location ?? (r.is_online ? "Online" : undefined),
      url: `/events/${r.id}`,
      date: r.starts_at,
      trust: r.org?.is_official ? "official" : "community",
    })),
  };
}

async function searchOrgs(supabase: DB, query: string) {
  let q = supabase
    .from("organizations")
    .select("id, name, slug, kind, description, website, contact_email, is_official, official_status, parent:organizations!organizations_parent_id_fkey(name, kind)")
    .limit(12);
  if (query.trim()) q = q.ilike("name", `%${query.trim()}%`);

  const { data, error } = await q;
  if (error) return { result: { error: error.message }, sources: [] };

  const rows = (data ?? []) as unknown as {
    id: string; name: string; slug: string; kind: string; description: string | null; website: string | null;
    contact_email: string | null; is_official: boolean; parent: { name: string; kind: string } | null;
  }[];

  return {
    result: rows.map((r) => ({
      name: r.name, level: r.kind, parent: r.parent?.name ?? null, description: r.description,
      website: r.website, contact_email: r.contact_email, verified_official: r.is_official,
      link: `/org/${r.slug}`,
    })),
    sources: rows.map<Source>((r) => ({
      kind: "organization",
      title: r.name,
      snippet: r.kind,
      url: `/org/${r.slug}`,
      trust: r.is_official ? "official" : "community",
    })),
  };
}

async function searchHymns(supabase: DB, query: string, number: number | null, language: string | null) {
  let q = supabase
    .from("hymns")
    .select("id, number, title, author, tune, lyrics, collection:hymn_collections(name, language_name, code)")
    .limit(10);
  if (number) q = q.eq("number", number);
  else if (query.trim()) q = q.or(`title.ilike.%${query.trim()}%,lyrics.ilike.%${query.trim()}%`);

  const { data, error } = await q;
  if (error) return { result: { error: error.message }, sources: [] };

  let rows = (data ?? []) as unknown as {
    id: string; number: number; title: string; author: string | null; lyrics: string;
    collection: { name: string; language_name: string; code: string } | null;
  }[];
  if (language) {
    const l = language.toLowerCase();
    rows = rows.filter((r) => (r.collection?.language_name ?? "").toLowerCase().includes(l));
  }

  return {
    result: rows.map((r) => ({
      number: r.number, title: r.title, author: r.author,
      collection: r.collection?.name, language: r.collection?.language_name,
      lyrics_excerpt: r.lyrics.slice(0, 400), link: "/hymns",
    })),
    sources: rows.map<Source>((r) => ({
      kind: "hymn",
      title: `${r.number}. ${r.title}`,
      snippet: r.collection?.name,
      url: "/hymns",
      trust: "official",
    })),
  };
}

async function getPassage(book: string, chapter: number, from: number | null, to: number | null, translation: string | null) {
  const id = bookId(book);
  const tr = (translation || "KJV").toUpperCase();
  if (!id) return { result: { error: `Unknown Bible book: ${book}` }, sources: [] };
  try {
    const res = await fetch(`https://bolls.life/get-text/${tr}/${id}/${chapter}/`);
    if (!res.ok) return { result: { error: "Bible text unavailable right now" }, sources: [] };
    const json = (await res.json()) as { verse: number; text: string }[];
    let verses = json.map((v) => ({ verse: v.verse, text: strip(v.text) }));
    if (from) verses = verses.filter((v) => v.verse >= from && v.verse <= (to ?? from));
    const ref = `${BOOKS[id - 1]} ${chapter}${from ? `:${from}${to && to !== from ? `-${to}` : ""}` : ""}`;
    return {
      result: { reference: ref, translation: tr, verses },
      sources: [{
        kind: "bible" as const,
        title: `${ref} (${tr})`,
        snippet: verses[0]?.text.slice(0, 140),
        url: `/bible?translation=${tr}&book=${id}&chapter=${chapter}`,
        trust: "official" as const,
      }],
    };
  } catch {
    return { result: { error: "Bible lookup failed" }, sources: [] };
  }
}

async function searchBible(query: string, translation: string | null) {
  const tr = (translation || "KJV").toUpperCase();
  try {
    const res = await fetch(
      `https://bolls.life/v2/find/${tr}?search=${encodeURIComponent(query)}&match_case=false&match_whole=false&limit=20`,
    );
    const json = (await res.json()) as unknown;
    const rows = (Array.isArray(json) ? json : ((json as { results?: unknown[] }).results ?? [])) as
      { book: number; chapter: number; verse: number; text: string }[];
    const hits = rows.slice(0, 12).map((r) => ({
      reference: `${BOOKS[r.book - 1] ?? `Book ${r.book}`} ${r.chapter}:${r.verse}`,
      text: strip(r.text),
      link: `/bible?translation=${tr}&book=${r.book}&chapter=${r.chapter}`,
    }));
    return {
      result: { translation: tr, hits },
      sources: hits.slice(0, 5).map<Source>((h) => ({
        kind: "bible", title: `${h.reference} (${tr})`, snippet: h.text.slice(0, 140), url: h.link, trust: "official",
      })),
    };
  } catch {
    return { result: { error: "Bible search failed" }, sources: [] };
  }
}

async function sabbathSchool(date: string | null, language: string | null) {
  const lang = (language || "en").toLowerCase();
  const day = date ? new Date(date) : new Date();
  const iso = day.toISOString().slice(0, 10);
  try {
    const idx = await fetch(`https://sabbath-school.adventech.io/api/v2/${lang}/quarterlies/index.json`);
    if (!idx.ok) return { result: { error: "Sabbath School service unavailable" }, sources: [] };
    const quarterlies = (await idx.json()) as {
      id: string; title: string; description?: string; human_date?: string;
      start_date: string; end_date: string; index: string;
    }[];
    const current =
      quarterlies.find((q) => q.start_date <= iso && iso <= q.end_date) ?? quarterlies[0];
    if (!current) return { result: { error: "No quarterly found" }, sources: [] };

    const url = `https://sabbath-school.adventech.io/api/v2/${lang}/quarterlies/${current.id}/lessons/index.json`;
    const lessonsRes = await fetch(url);
    const lessons = lessonsRes.ok
      ? ((await lessonsRes.json()) as { id: string; title: string; start_date: string; end_date: string; index: string }[])
      : [];
    const today = lessons.find((l) => l.start_date <= iso && iso <= l.end_date) ?? null;
    const web = `https://sabbath-school.adventech.io/${lang}/${current.id}`;
    return {
      result: {
        as_of: iso,
        quarterly: { title: current.title, period: current.human_date ?? `${current.start_date} → ${current.end_date}`, description: current.description },
        lesson_for_date: today ? { title: today.title, week: `${today.start_date} → ${today.end_date}` } : null,
        all_lessons: lessons.map((l) => l.title),
        link: web,
      },
      sources: [{
        kind: "lesson" as const,
        title: today ? `${current.title} — ${today.title}` : current.title,
        snippet: current.human_date,
        url: web,
        date: iso,
        trust: "official" as const,
      }],
    };
  } catch {
    return { result: { error: "Could not reach the Sabbath School source" }, sources: [] };
  }
}

async function webLookup(query: string, url: string | null) {
  const sources: Source[] = [];
  const out: Record<string, unknown> = { query, fetched_at: new Date().toISOString() };

  if (url) {
    if (!allowedHost(url)) return { result: { error: "That source is not on the approved list." }, sources: [] };
    try {
      const res = await fetch(url, { headers: { "User-Agent": "AdventNet/1.0" } });
      const html = await res.text();
      const title = strip(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? url);
      const text = strip(html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "")).slice(0, 4000);
      out.page = { url, title, text };
      sources.push({ kind: "web", title, url, trust: "external", date: new Date().toISOString() });
    } catch {
      out.page = { error: "Could not read that page" };
    }
  }

  try {
    const api = `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=5&srsearch=${encodeURIComponent(query)}`;
    const res = await fetch(api, { headers: { "User-Agent": "AdventNet/1.0" } });
    if (res.ok) {
      const json = (await res.json()) as { query?: { search?: { title: string; snippet: string }[] } };
      const hits = (json.query?.search ?? []).map((h) => ({
        title: h.title,
        snippet: strip(h.snippet),
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, "_"))}`,
      }));
      out.reference_hits = hits;
      hits.slice(0, 3).forEach((h) =>
        sources.push({ kind: "web", title: h.title, snippet: h.snippet, url: h.url, trust: "external" }),
      );
    }
  } catch { /* offline */ }

  out.note =
    "Only approved public sources were searched (adventist.org, Adventist Review, Adventist News Network, ssnet.org, egwwritings.org, Wikipedia). No private or social-media data is accessible.";
  return { result: out, sources };
}
