import { useEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export type ReactionType = { code: string; label: string; emoji: string; sort_order: number };

let cache: ReactionType[] | null = null;
export function useReactionTypes() {
  const [types, setTypes] = useState<ReactionType[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    supabase
      .from("reaction_types")
      .select("code, label, emoji, sort_order")
      .eq("active", true)
      .order("sort_order")
      .then(({ data }) => {
        cache = (data ?? []) as ReactionType[];
        setTypes(cache);
      });
  }, []);
  return types;
}

export function ReactionBar({
  postId,
  currentUserId,
  onOpenReactors,
}: {
  postId: string;
  currentUserId: string;
  onOpenReactors?: () => void;
}) {
  const types = useReactionTypes();
  const [mine, setMine] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function load() {
    const { data } = await supabase.from("post_reactions").select("user_id, type").eq("post_id", postId);
    const rows = data ?? [];
    const next: Record<string, number> = {};
    for (const r of rows) next[r.type] = (next[r.type] ?? 0) + 1;
    setCounts(next);
    setMine(rows.find((r) => r.user_id === currentUserId)?.type ?? null);
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [postId, currentUserId]);

  async function react(code: string | null) {
    setOpen(false);
    const previous = mine;
    setMine(code);
    setCounts((c) => {
      const n = { ...c };
      if (previous) n[previous] = Math.max(0, (n[previous] ?? 1) - 1);
      if (code) n[code] = (n[code] ?? 0) + 1;
      return n;
    });
    if (!code) {
      await supabase.from("post_reactions").delete().eq("post_id", postId).eq("user_id", currentUserId);
      await supabase.from("post_likes").delete().eq("post_id", postId).eq("user_id", currentUserId);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.from("post_reactions") as any).upsert(
      { post_id: postId, user_id: currentUserId, type: code },
      { onConflict: "post_id,user_id" },
    );
  }

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const top = Object.entries(counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const mineType = types.find((t) => t.code === mine);

  function startHold() {
    hold.current = setTimeout(() => setOpen(true), 280);
  }
  function endHold() {
    if (hold.current) clearTimeout(hold.current);
    hold.current = null;
  }

  return (
    <div className="flex items-center gap-3">
      <div className="relative">
        {open && (
          <>
            <button className="fixed inset-0 z-30 cursor-default" aria-label="Close reactions" onClick={() => setOpen(false)} />
            <div className="absolute bottom-9 left-0 z-40 flex items-center gap-1 rounded-full bg-card px-2 py-1.5 soft-shadow">
              {types.map((t) => (
                <button
                  key={t.code}
                  onClick={() => react(t.code === mine ? null : t.code)}
                  title={t.label}
                  aria-label={t.label}
                  className={`grid h-9 w-9 place-items-center rounded-full text-xl transition-transform hover:scale-125 ${
                    mine === t.code ? "bg-accent" : ""
                  }`}
                >
                  {t.emoji}
                </button>
              ))}
            </div>
          </>
        )}
        <button
          aria-label={mineType ? mineType.label : "React"}
          onClick={() => react(mine ? null : "like")}
          onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}
          onTouchStart={startHold}
          onTouchEnd={endHold}
          onMouseDown={startHold}
          onMouseUp={endHold}
          onMouseLeave={endHold}
          className="flex items-center gap-1.5 text-sm font-semibold"
        >
          {mineType ? (
            <span className="text-2xl leading-none">{mineType.emoji}</span>
          ) : (
            <Heart className="h-6 w-6" />
          )}
        </button>
      </div>

      {total > 0 && (
        <button onClick={onOpenReactors} className="flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          <span className="flex -space-x-1">
            {top.map(([code]) => (
              <span key={code} className="text-base leading-none">{types.find((t) => t.code === code)?.emoji ?? "👍"}</span>
            ))}
          </span>
          <span className="font-semibold text-foreground">{total}</span>
        </button>
      )}
    </div>
  );
}
