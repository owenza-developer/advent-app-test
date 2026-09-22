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

  const current = questions?.[index] ?? null;

  const loadBoard = useCallback(async () => {
    const { data } = await supabase
      .from("quiz_scores")
      .select("user_id, score, total, duration_seconds")
      .eq("category", "bible")
      .order("score", { ascending: false })
      .order("duration_seconds", { ascending: true })
      .limit(10);
    const rows = (data ?? []) as Omit<LeaderRow, "name">[];
    const ids = Array.from(new Set(rows.map((r) => r.user_id)));
    let names = new Map<string, string>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name").in("id", ids);
      names = new Map((profs ?? []).map((p) => [p.id, p.display_name]));
    }
    setBoard(rows.map((r) => ({ ...r, name: names.get(r.user_id) ?? "Someone" })));
  }, []);

  useEffect(() => { loadBoard(); }, [loadBoard]);

  const finish = useCallback(
    async (finalScore: number, total: number, seconds: number) => {
      setDone(true);
      if (savedRef.current) return;
      savedRef.current = true;
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { error } = await supabase.from("quiz_scores").insert({
        user_id: u.user.id,
        category: "bible",
        difficulty,
        score: finalScore,
        total,
        duration_seconds: seconds,
      });
      if (error) toast.error("Could not save your score");
      else loadBoard();
    },
    [difficulty, loadBoard],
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

  // auto-advance after an answer is locked in
  useEffect(() => {
    if (picked === null || done || !current) return;
    const gained = picked === current.answer ? 1 : 0;
    const t = setTimeout(() => next(gained), 1200);
    return () => clearTimeout(t);
  }, [picked, done, current, next]);

  function start(d: Difficulty) {
    savedRef.current = false;
    setDifficulty(d);
    setQuestions(pickQuestions(d, 10));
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
              {board.length === 0 && <p className="text-sm text-muted-foreground">No scores yet — be the first!</p>}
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
                      {r.score}/{r.total} · {r.duration_seconds}s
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
