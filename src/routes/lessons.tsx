import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Copy, Minus, Plus, Share2 } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { ReadAloud } from "@/components/ReadAloud";
import { supabase } from "@/integrations/supabase/client";
import { copyText, shareContent } from "@/lib/share";
import {
  SS_LANGUAGES, getDay, getLesson, listLessons, listQuarterlies, toPlainText,
  type Lesson, type LessonDay, type Quarterly,
} from "@/lib/lessons";

export const Route = createFileRoute("/lessons")({
  head: () => ({
    meta: [
      { title: "Sabbath School Lessons — current and past quarters | AdventNet" },
      { name: "description", content: "Study the current Sabbath School quarter plus the full archive of past quarters, with memory verses, reading progress and read-aloud." },
      { property: "og:title", content: "Sabbath School Lessons | AdventNet" },
      { property: "og:description", content: "Current and archived Sabbath School quarters with daily study and read-aloud." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LessonsPage,
});

function LessonsPage() {
  const [lang, setLang] = useState("en");
  const [quarterlies, setQuarterlies] = useState<Quarterly[]>([]);
  const [quarterly, setQuarterly] = useState<Quarterly | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [days, setDays] = useState<LessonDay[]>([]);
  const [memory, setMemory] = useState<string>("");
  const [day, setDay] = useState<LessonDay | null>(null);
  const [content, setContent] = useState("");
  const [fontSize, setFontSize] = useState(17);
  const [busy, setBusy] = useState(false);
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);

  useEffect(() => {
    let alive = true;
    setBusy(true); setQuarterly(null); setLesson(null); setDay(null);
    listQuarterlies(lang)
      .then((q) => { if (alive) setQuarterlies(q); })
      .catch(() => { if (alive) { setQuarterlies([]); toast.error("Lessons unavailable — check your connection"); } })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [lang]);

  async function openQuarterly(q: Quarterly) {
    setBusy(true); setQuarterly(q); setLesson(null); setDay(null);
    try { setLessons(await listLessons(lang, q.id)); }
    catch { toast.error("Could not load lessons"); setLessons([]); }
    finally { setBusy(false); }
  }

  async function openLesson(l: Lesson) {
    if (!quarterly) return;
    setBusy(true); setLesson(l); setDay(null);
    try {
      const detail = await getLesson(lang, quarterly.id, l.index ?? l.id);
      setDays(detail.days ?? []);
      setMemory(detail.lesson?.memory_verse ?? "");
    } catch { toast.error("Could not load this lesson"); setDays([]); }
    finally { setBusy(false); }
  }

  async function openDay(d: LessonDay) {
    if (!quarterly || !lesson) return;
    setBusy(true); setDay(d); setContent("");
    try {
      const html = await getDay(lang, quarterly.id, lesson.index ?? lesson.id, d.index ?? d.id);
      setContent(html);
      if (uid) {
        void supabase.from("reading_positions").upsert(
          { user_id: uid, kind: "lesson", ref: { lang, quarterly: quarterly.id, lesson: lesson.index ?? lesson.id, day: d.index ?? d.id, title: `${lesson.title} — ${d.title}` }, updated_at: new Date().toISOString() },
          { onConflict: "user_id,kind" },
        );
      }
    } catch { toast.error("Could not load this day"); }
    finally { setBusy(false); }
  }

  const plain = () => toPlainText(content);

  return (
    <AppLayout>
      <div className="space-y-3 px-4 pb-6 sm:px-0">
        <div className="flex items-center gap-2">
          {(quarterly || lesson || day) && (
            <button
              aria-label="Back"
              onClick={() => (day ? setDay(null) : lesson ? setLesson(null) : setQuarterly(null))}
              className="grid h-9 w-9 place-items-center rounded-full bg-muted"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <h1 className="text-xl font-bold tracking-tight">Sabbath School</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Free</span>
          <select
            aria-label="Lesson language"
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="ml-auto h-9 rounded-full bg-muted px-3 text-xs font-semibold"
          >
            {SS_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </div>

        {busy && <p className="text-sm text-muted-foreground">Loading…</p>}

        {!quarterly && (
          <div className="space-y-2">
            {quarterlies.map((q, i) => (
              <button key={q.id} onClick={() => void openQuarterly(q)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left soft-shadow">
                {q.cover && <img src={q.cover} alt="" loading="lazy" className="h-16 w-12 rounded-lg object-cover" />}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{q.title}</span>
                    {i === 0 && <span className="rounded-full grad-brand px-2 py-0.5 text-[10px] font-bold text-white">Current</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">{q.human_date}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {quarterly && !lesson && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">{quarterly.title}</h2>
            {lessons.map((l) => (
              <button key={l.id} onClick={() => void openLesson(l)} className="block w-full rounded-2xl bg-card p-3 text-left soft-shadow">
                <div className="text-sm font-semibold">{l.index?.split("-").pop()}. {l.title}</div>
                <div className="text-xs text-muted-foreground">{l.start_date} – {l.end_date}</div>
              </button>
            ))}
          </div>
        )}

        {lesson && !day && (
          <div className="space-y-2">
            <h2 className="text-base font-bold">{lesson.title}</h2>
            {memory && (
              <div className="rounded-2xl bg-card p-3 soft-shadow">
                <div className="mb-1 text-xs font-semibold text-primary">Memory verse</div>
                <p className="text-sm">{toPlainText(memory)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <ReadAloud text={() => toPlainText(memory)} showSpeed={false} />
                  <button aria-label="Copy memory verse" onClick={() => void copyText(toPlainText(memory))} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Copy className="h-4 w-4" /></button>
                </div>
              </div>
            )}
            {days.map((d) => (
              <button key={d.id} onClick={() => void openDay(d)} className="block w-full rounded-2xl bg-card p-3 text-left soft-shadow">
                <div className="text-sm font-semibold">{d.title}</div>
                <div className="text-xs text-muted-foreground">{d.date}</div>
              </button>
            ))}
          </div>
        )}

        {day && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card p-2 soft-shadow">
              <ReadAloud text={plain} label="Listen to this study" />
              <div className="flex items-center gap-1">
                <button aria-label="Decrease text size" onClick={() => setFontSize((s) => Math.max(13, s - 1))} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Minus className="h-4 w-4" /></button>
                <span className="w-8 text-center text-xs font-semibold">{fontSize}</span>
                <button aria-label="Increase text size" onClick={() => setFontSize((s) => Math.min(28, s + 1))} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Plus className="h-4 w-4" /></button>
                <button aria-label="Copy study" onClick={() => void copyText(plain())} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Copy className="h-4 w-4" /></button>
                <button aria-label="Share study" onClick={() => void shareContent({ title: `${lesson?.title} — ${day.title}`, text: plain().slice(0, 400) })} className="grid h-9 w-9 place-items-center rounded-full bg-muted"><Share2 className="h-4 w-4" /></button>
              </div>
            </div>
            <article
              className="prose prose-sm dark:prose-invert max-w-none rounded-2xl bg-card p-4 leading-relaxed soft-shadow"
              style={{ fontSize }}
              dangerouslySetInnerHTML={{ __html: content }}
            />
          </>
        )}
      </div>
    </AppLayout>
  );
}
