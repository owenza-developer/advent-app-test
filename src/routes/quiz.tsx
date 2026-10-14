import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { pickQuestions, type QuizQuestion } from "@/lib/quizQuestions";
import { Trophy, Timer, Check, X, RotateCcw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/quiz")({
  head: () => ({
    meta: [
      { title: "Bible Game — Test Your Scripture Knowledge | AdventNet" },
      { name: "description", content: "Play the AdventNet Bible game: timed scripture questions, three difficulty levels and a community leaderboard." },
      { property: "og:title", content: "Bible Game — AdventNet" },
      { property: "og:description", content: "Timed Bible questions with verse references and a community leaderboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuizPage,
});

type Difficulty = "easy" | "medium" | "hard";
type LeaderRow = { user_id: string; score: number; total: number; duration_seconds: number; name: string };
type Mode = "ranked" | "practice";
type Period = "day" | "week" | "month" | "year" | "all" | "following";
const PERIODS: { id: Period; label: string }[] = [
  { id: "day", label: "Today" }, { id: "week", label: "Week" }, { id: "month", label: "Month" },
  { id: "year", label: "Year" }, { id: "all", label: "All time" }, { id: "following", label: "Following" },
];
type Stats = { games: number; best: number; accuracy: number; streak: number; rank: number | null; points: number; history: { score: number; total: number; difficulty: string; mode: string; created_at: string }[] };
function since(p: Period) {
  const d = new Date();
  if (p === "day") d.setHours(0, 0, 0, 0);
  else if (p === "week") d.setDate(d.getDate() - 7);
  else if (p === "month") d.setMonth(d.getMonth() - 1);
  else if (p === "year") d.setFullYear(d.getFullYear() - 1);
  else return null;
  return d.toISOString();
}
const LEVEL_POINTS = { easy: 1, medium: 2, hard: 3 } as const;
type Usage = { plus: boolean; limit: number; used: number; remaining: number; resets_at: string };
function limitMessage(u: Usage) {
  if (!u.plus) return `You've used your ${u.limit} free Bible game questions for today. AdventNet Plus gives up to 50 questions per day.`;
  const t = new Date(u.resets_at).toLocaleString("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit", weekday: "short" });
  return `You've used today's ${u.limit} questions. Your allowance resets ${t} (Nairobi time).`;
}

const PER_QUESTION_SECONDS = 20;

function QuizPage() {
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PER_QUESTION_SECONDS);
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(false);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const savedRef = useRef(false);
  const [mode, setMode] = useState<Mode>("ranked");
  const [period, setPeriod] = useState<Period>("week");
  const [stats, setStats] = useState<Stats | null>(null);
  const [scope, setScope] = useState<"all" | "church" | "conference">("all");
  const [scopeNote, setScopeNote] = useState<string | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const sessionRef = useRef("");

  const current = questions?.[index] ?? null;

  const loadBoard = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const me = u.user?.id;
    let q = supabase.from("quiz_scores").select("user_id, score, total, duration_seconds, difficulty").eq("mode", "ranked").limit(1000);
    const from = since(period);
    if (from) q = q.gte("created_at", from);
    if (period === "following" && me) {
      const { data: f } = await supabase.from("follows").select("target_id").eq("follower_id", me).eq("target_type", "user");
      q = q.in("user_id", [me, ...(f ?? []).map((r) => r.target_id)]);
    }
    if (scope !== "all") {
      if (!me) { setBoard([]); setScopeNote("Sign in to see local rankings."); return; }
      const col = `${scope}_id` as "church_id" | "district_id" | "conference_id";
      const { data: mem } = await supabase.from("user_memberships").select(col).eq("user_id", me).maybeSingle();
      const val = (mem as Record<string, string | null> | null)?.[col];
      if (!val) { setBoard([]); setScopeNote(`Join a ${scope} in your profile to see its ranking.`); return; }
      const { data: peers } = await supabase.from("user_memberships").select("user_id").eq(col, val);
      q = q.in("user_id", (peers ?? []).map((p) => p.user_id));
    }
    setScopeNote(null);
    const { data } = await q;
    // Ranking: total points = correct answers x level weight, ties broken by speed.
    const agg = new Map<string, { points: number; secs: number; score: number; total: number }>();
    for (const r of (data ?? []) as { user_id: string; score: number; total: number; duration_seconds: number; difficulty: string }[]) {
      const a = agg.get(r.user_id) ?? { points: 0, secs: 0, score: 0, total: 0 };
      a.points += r.score * (LEVEL_POINTS[r.difficulty as Difficulty] ?? 1);
      a.secs += r.duration_seconds; a.score += r.score; a.total += r.total;
      agg.set(r.user_id, a);
    }
    const sorted = [...agg.entries()].sort((x, y) => y[1].points - x[1].points || x[1].secs - y[1].secs);
    const top = sorted.slice(0, 10);
    const ids = top.map(([id]) => id);
    let names = new Map<string, string>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name").in("id", ids);
      names = new Map((profs ?? []).map((p) => [p.id, p.display_name]));
    }
    setBoard(top.map(([id, a]) => ({ user_id: id, score: a.points, total: a.total, duration_seconds: a.secs, name: names.get(id) ?? "Someone" })));

    if (me) {
      const { data: mine } = await supabase.from("quiz_scores").select("score, total, difficulty, mode, created_at").eq("user_id", me).order("created_at", { ascending: false }).limit(200);
      const rows = mine ?? [];
      const ranked = rows.filter((r) => r.mode === "ranked");
      const days = new Set(rows.map((r) => new Date(r.created_at).toDateString()));
      let streak = 0; const d = new Date();
      while (days.has(d.toDateString())) { streak++; d.setDate(d.getDate() - 1); }
      const sumS = ranked.reduce((n, r) => n + r.score, 0), sumT = ranked.reduce((n, r) => n + r.total, 0);
      const pos = sorted.findIndex(([id]) => id === me);
      setStats({
        games: rows.length,
        best: ranked.reduce((m, r) => Math.max(m, r.score), 0),
        accuracy: sumT ? Math.round((sumS / sumT) * 100) : 0,
        streak, rank: pos >= 0 ? pos + 1 : null,
        points: agg.get(me)?.points ?? 0,
        history: rows.slice(0, 8),
      });
    }
  }, [period, scope]);

  useEffect(() => { loadBoard(); }, [loadBoard]);

  const finish = useCallback(
    async (finalScore: number, total: number, seconds: number) => {
      setDone(true);
      if (savedRef.current) return;
      savedRef.current = true;
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { error } = mode === "ranked"
        ? await supabase.rpc("submit_ranked_quiz", { _category: "bible", _difficulty: difficulty, _score: finalScore, _total: total, _duration: seconds })
        : await supabase.from("quiz_scores").insert({ user_id: u.user.id, category: "bible", difficulty, score: finalScore, total, duration_seconds: seconds, mode: "practice" });
      if (error) toast.error(error.message || "Could not save your score");
      else loadBoard();
    },
    [difficulty, loadBoard, mode],
  );

  const next = useCallback(
    (gained: number) => {
      if (!questions) return;
      const newScore = score + gained;
      setScore(newScore);
      if (index + 1 >= questions.length) {
        finish(newScore, questions.length, elapsed);
      } else {
        setIndex((i) => i + 1);
        setPicked(null);
        setSecondsLeft(PER_QUESTION_SECONDS);
      }
    },
    [questions, score, index, elapsed, finish],
  );

  // countdown
  useEffect(() => {
    if (!questions || done || picked !== null) return;
    const t = setInterval(() => {
      setElapsed((e) => e + 1);
      setSecondsLeft((s) => {
        if (s <= 1) { setPicked(-1); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [questions, done, picked]);

  // Count each answered question against the server-side daily allowance (once per question).
  useEffect(() => {
    if (picked === null || !current) return;
    supabase.rpc("consume_usage", { _kind: "quiz", _item_key: `${sessionRef.current}:${index}` })
      .then(({ data }) => { if (data) setUsage(data as unknown as Usage); });
  }, [picked, current, index]);

  // auto-advance after an answer is locked in
  useEffect(() => {
    if (picked === null || done || !current) return;
    const gained = picked === current.answer ? 1 : 0;
    const t = setTimeout(() => {
      if (usage && usage.remaining <= 0 && questions && index + 1 < questions.length) {
        const newScore = score + gained;
        setScore(newScore);
        finish(newScore, index + 1, elapsed);
        return;
      }
      next(gained);
    }, 1200);
    return () => clearTimeout(t);
  }, [picked, done, current, next, usage, questions, index, score, finish, elapsed]);

  const loadUsage = useCallback(async () => {
    const { data } = await supabase.rpc("usage_status", { _kind: "quiz" });
    if (data) setUsage(data as unknown as Usage);
    return data as unknown as Usage | null;
  }, []);
  useEffect(() => { loadUsage(); }, [loadUsage]);

  async function start(d: Difficulty) {
    const u = await loadUsage();
    if (!u) { toast.error("Sign in to play the Bible game."); return; }
    if (u.remaining <= 0) { toast.error(limitMessage(u)); return; }
    savedRef.current = false;
    sessionRef.current = crypto.randomUUID();
    setDifficulty(d);
    setQuestions(pickQuestions(d, Math.min(10, u.remaining)));
    setIndex(0);
    setPicked(null);
    setScore(0);
    setElapsed(0);
    setSecondsLeft(PER_QUESTION_SECONDS);
    setDone(false);
  }

  function reset() {
    setQuestions(null);
    setDone(false);
  }

  const percent = useMemo(
    () => (questions?.length ? Math.round((score / questions.length) * 100) : 0),
    [score, questions],
  );

  return (
    <AppLayout>
      <div className="space-y-4 px-4 pb-8 sm:px-0">
        <div className="rounded-3xl grad-brand p-5 text-white soft-shadow">
          <h1 className="text-xl font-bold">Bible Game</h1>
          <p className="mt-1 text-sm text-white/85">
            Ten timed questions. Every answer shows the verse so you can check it yourself.
          </p>
        </div>

        {!questions && (
          <div className="space-y-3">
            <div className="flex gap-1 rounded-2xl bg-muted/60 p-1">
              {(["ranked", "practice"] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={`flex-1 rounded-xl py-2 text-sm font-medium capitalize ${mode === m ? "bg-card soft-shadow" : "text-muted-foreground"}`}>
                  {m === "ranked" ? "🏆 Ranked" : "📖 Practice"}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {mode === "ranked" ? "Ranked games count toward leaderboards (one per minute). Hard questions earn 3 points, medium 2, easy 1." : "Practice games are saved to your history but never affect rankings."}
            </p>
            {stats && (
              <div className="rounded-2xl bg-card p-4 soft-shadow">
                <div className="grid grid-cols-3 gap-3 text-center text-sm">
                  <div><p className="text-lg font-bold">{stats.rank ? `#${stats.rank}` : "—"}</p><p className="text-xs text-muted-foreground">Rank</p></div>
                  <div><p className="text-lg font-bold">{stats.points}</p><p className="text-xs text-muted-foreground">Points</p></div>
                  <div><p className="text-lg font-bold">{stats.accuracy}%</p><p className="text-xs text-muted-foreground">Accuracy</p></div>
                  <div><p className="text-lg font-bold">{stats.best}</p><p className="text-xs text-muted-foreground">Best</p></div>
                  <div><p className="text-lg font-bold">{stats.games}</p><p className="text-xs text-muted-foreground">Games</p></div>
                  <div><p className="text-lg font-bold">🔥 {stats.streak}</p><p className="text-xs text-muted-foreground">Day streak</p></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[
                    { ok: stats.games >= 1, label: "🎯 First game" },
                    { ok: stats.games >= 10, label: "📚 10 games" },
                    { ok: stats.best >= 10, label: "💯 Perfect score" },
                    { ok: stats.streak >= 3, label: "🔥 3-day streak" },
                    { ok: stats.streak >= 7, label: "⭐ 7-day streak" },
                    { ok: stats.points >= 100, label: "🏅 100 points" },
                  ].map((b) => (
                    <span key={b.label} className={`rounded-full px-2.5 py-1 text-[11px] ${b.ok ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground opacity-50"}`}>{b.label}</span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Level: {stats.points >= 300 ? "Scholar" : stats.points >= 100 ? "Disciple" : stats.points >= 30 ? "Learner" : "Beginner"}
                  {stats.accuracy >= 80 && stats.games >= 3 ? " · Ready for a harder level!" : ""}
                </p>
                {stats.history.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                    {stats.history.map((h, i) => (
                      <li key={i} className="flex justify-between"><span className="capitalize">{h.difficulty} · {h.mode}</span><span>{h.score}/{h.total} · {new Date(h.created_at).toLocaleDateString()}</span></li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-3">
              {(["easy", "medium", "hard"] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => start(d)}
                  className="rounded-2xl bg-card p-4 text-left soft-shadow lift"
                >
                  <span className="block font-semibold capitalize">{d}</span>
                  <span className="block text-xs text-muted-foreground">
                    {d === "easy" ? "Well-known stories" : d === "medium" ? "A little deeper" : "For serious students"}
                  </span>
                </button>
              ))}
            </div>

            <div className="rounded-2xl bg-card p-4 soft-shadow">
              <div className="mb-3 flex items-center gap-2 font-semibold">
                <Trophy className="h-4 w-4 text-primary" /> Leaderboard
              </div>
              <div className="mb-3 flex gap-1 overflow-x-auto">
                {PERIODS.map((p) => (
                  <button key={p.id} onClick={() => setPeriod(p.id)} className={`shrink-0 rounded-full px-3 py-1 text-xs ${period === p.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{p.label}</button>
                ))}
              </div>
              <div className="mb-3 flex gap-1 overflow-x-auto">
                {(["all", "church", "district", "conference"] as const).map((s) => (
                  <button key={s} onClick={() => setScope(s)} className={`shrink-0 rounded-full px-3 py-1 text-xs capitalize ${scope === s ? "grad-brand text-white" : "bg-muted text-muted-foreground"}`}>{s === "all" ? "Everyone" : `My ${s}`}</button>
                ))}
              </div>
              {scopeNote && <p className="text-sm text-muted-foreground">{scopeNote}</p>}
              {!scopeNote && board.length === 0 && <p className="text-sm text-muted-foreground">No scores yet — be the first!</p>}
              <ol className="space-y-2">
                {board.map((r, i) => (
                  <li key={`${r.user_id}-${i}`} className="flex items-center justify-between text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
                        {i + 1}
                      </span>
                      <span className="truncate">{r.name}</span>
                    </span>
                    <span className="text-muted-foreground">
                      {r.score} pts
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {questions && !done && current && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Question {index + 1} of {questions.length}</span>
              <span className="flex items-center gap-1">
                <Timer className="h-4 w-4" /> {secondsLeft}s
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full grad-brand transition-all"
                style={{ width: `${((index + (picked !== null ? 1 : 0)) / questions.length) * 100}%` }}
              />
            </div>

            <div className="rounded-2xl bg-card p-4 soft-shadow">
              <p className="text-base font-semibold">{current.q}</p>
              <div className="mt-3 space-y-2">
                {current.options.map((opt, i) => {
                  const locked = picked !== null;
                  const isAnswer = i === current.answer;
                  const isPicked = i === picked;
                  const tone = !locked
                    ? "bg-muted/60 hover:bg-accent"
                    : isAnswer
                    ? "bg-emerald-500/15 text-emerald-600"
                    : isPicked
                    ? "bg-destructive/15 text-destructive"
                    : "bg-muted/40 text-muted-foreground";
                  return (
                    <button
                      key={opt}
                      disabled={locked}
                      onClick={() => setPicked(i)}
                      className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm transition ${tone}`}
                    >
                      <span>{opt}</span>
                      {locked && isAnswer && <Check className="h-4 w-4" />}
                      {locked && isPicked && !isAnswer && <X className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <p className="mt-3 text-xs text-muted-foreground">Reference: {current.reference}</p>
              )}
            </div>
          </div>
        )}

        {done && questions && (
          <div className="space-y-3 rounded-2xl bg-card p-6 text-center soft-shadow">
            <Trophy className="mx-auto h-10 w-10 text-primary" />
            <p className="text-2xl font-bold">{score}/{questions.length}</p>
            <p className="text-sm text-muted-foreground">
              {percent}% correct in {elapsed}s · {difficulty}
            </p>
            <div className="flex gap-2">
              <Button onClick={() => start(difficulty)} className="h-11 flex-1 rounded-xl grad-brand border-0 text-white">
                <RotateCcw className="mr-2 h-4 w-4" /> Play again
              </Button>
              <Button variant="secondary" onClick={reset} className="h-11 flex-1 rounded-xl">
                Change level
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
