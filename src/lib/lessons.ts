/** Free Sabbath School lesson content (Adventech open API) with local caching. */
const API = "https://sabbath-school.adventech.io/api/v2";
const CACHE = "an.ss.";

export type Quarterly = {
  id: string; title: string; description?: string; human_date?: string;
  start_date?: string; end_date?: string; cover?: string; quarterly_name?: string; year?: number;
};
export type Lesson = { id: string; title: string; start_date?: string; end_date?: string; index: string; cover?: string };
export type LessonDay = { id: string; title: string; date?: string; index: string };
export type LessonDetail = { lesson: Lesson & { memory_verse?: string }; days: LessonDay[] };

function read<T>(k: string): T | null {
  if (typeof window === "undefined") return null;
  try { const r = localStorage.getItem(CACHE + k); return r ? (JSON.parse(r) as T) : null; } catch { return null; }
}
function write(k: string, v: unknown) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(CACHE + k, JSON.stringify(v)); } catch { /* quota */ }
}

async function getJson<T>(path: string, key: string): Promise<T> {
  const cached = read<T>(key);
  if (cached) return cached;
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error("Content unavailable");
  const json = (await res.json()) as T;
  write(key, json);
  return json;
}

export const SS_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "sw", label: "Kiswahili" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "pt", label: "Português" },
] as const;

export function listQuarterlies(lang: string) {
  return getJson<Quarterly[]>(`/${lang}/quarterlies/index.json`, `q.${lang}`);
}

export function listLessons(lang: string, quarterly: string) {
  return getJson<{ lessons: Lesson[] } | Lesson[]>(`/${lang}/quarterlies/${quarterly}/index.json`, `l.${lang}.${quarterly}`)
    .then((d) => (Array.isArray(d) ? d : d.lessons ?? []));
}

export function getLesson(lang: string, quarterly: string, lesson: string) {
  return getJson<LessonDetail>(`/${lang}/quarterlies/${quarterly}/lessons/${lesson}/index.json`, `ld.${lang}.${quarterly}.${lesson}`);
}

export function getDay(lang: string, quarterly: string, lesson: string, day: string) {
  return getJson<{ content?: string }>(
    `/${lang}/quarterlies/${quarterly}/lessons/${lesson}/days/${day}/read/index.json`,
    `dd.${lang}.${quarterly}.${lesson}.${day}`,
  ).then((d) => d.content ?? "");
}

export function toPlainText(markup: string) {
  return markup
    .replace(/<[^>]*>/g, " ")
    .replace(/[#*_>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
