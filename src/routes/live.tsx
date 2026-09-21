import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { createLivestream } from "@/lib/live.functions";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Radio, Plus, Users } from "lucide-react";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "Live — AdventNet" },
      { name: "description", content: "Watch and host live worship, sermons and Bible studies across the Adventist family." },
      { property: "og:title", content: "Live — AdventNet" },
      { property: "og:description", content: "Watch and host live worship, sermons and Bible studies across the Adventist family." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LivePage,
});

type Stream = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  visibility: string;
  host_id: string;
  scheduled_at: string | null;
  started_at: string | null;
  cover_url: string | null;
};

function LivePage() {
  const navigate = useNavigate();
  const create = useServerFn(createLivestream);
  const [streams, setStreams] = useState<Stream[]>([]);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "members" | "unlisted">("public");
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("livestreams")
      .select("id, title, description, status, visibility, host_id, scheduled_at, started_at, cover_url")
      .in("status", ["live", "scheduled"])
      .order("started_at", { ascending: false, nullsFirst: false })
      .limit(50);
    setStreams((data ?? []) as Stream[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const ch = supabase
      .channel("live-index")
      .on("postgres_changes", { event: "*", schema: "public", table: "livestreams" }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  async function startStream(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await create({ data: { title, description: description || undefined, visibility, startNow: true } });
      navigate({ to: "/live/$id", params: { id: res.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start the broadcast");
    } finally {
      setBusy(false);
    }
  }

  const live = streams.filter((s) => s.status === "live");
  const upcoming = streams.filter((s) => s.status === "scheduled");

  return (
    <AppLayout>
      <div className="space-y-4 px-3 sm:px-0">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Live</h1>
          <Button
            onClick={() => setOpenForm((v) => !v)}
            className="ml-auto rounded-full grad-brand border-0 text-white lift hover:opacity-95"
          >
            <Plus className="mr-1.5 h-4 w-4" /> Go live
          </Button>
        </div>

        {openForm && (
          <form onSubmit={startStream} className="space-y-3 rounded-2xl bg-card p-4 soft-shadow">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Broadcast title"
              minLength={3}
              required
              className="h-11 rounded-xl border-0 bg-muted/70"
            />
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this broadcast about? (optional)"
              className="rounded-xl border-0 bg-muted/70"
            />
            <div className="flex gap-1 rounded-full bg-muted p-1 text-xs">
              {([
                { id: "public", label: "Public" },
                { id: "members", label: "Members" },
                { id: "unlisted", label: "Unlisted" },
              ] as const).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVisibility(v.id)}
                  className={`flex-1 rounded-full py-1.5 font-semibold transition ${
                    visibility === v.id ? "bg-card soft-shadow" : "text-muted-foreground"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <Button disabled={busy} type="submit" className="h-11 w-full rounded-xl grad-brand border-0 text-white">
              {busy ? "Starting…" : "Start broadcasting"}
            </Button>
          </form>
        )}

        {loading && <p className="py-6 text-center text-sm text-muted-foreground">Loading broadcasts…</p>}

        {!loading && live.length === 0 && upcoming.length === 0 && (
          <div className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
            Nothing is live right now. Start a broadcast and invite your church family.
          </div>
        )}

        {live.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">Live now</h2>
            {live.map((s) => <StreamRow key={s.id} s={s} />)}
          </section>
        )}

        {upcoming.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">Upcoming</h2>
            {upcoming.map((s) => <StreamRow key={s.id} s={s} />)}
          </section>
        )}
      </div>
    </AppLayout>
  );
}

function StreamRow({ s }: { s: Stream }) {
  return (
    <Link
      to="/live/$id"
      params={{ id: s.id }}
      className="flex items-center gap-3 rounded-2xl bg-card p-3 soft-shadow transition hover:bg-accent/40"
    >
      <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl grad-brand text-white">
        {s.cover_url ? <img src={s.cover_url} alt="" className="h-full w-full object-cover" /> : <Radio className="h-5 w-5" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{s.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {s.status === "live" ? "Live now" : s.scheduled_at ? new Date(s.scheduled_at).toLocaleString() : "Scheduled"}
          {" · "}{s.visibility}
        </p>
      </div>
      {s.status === "live" && (
        <span className="flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
          <Users className="h-3 w-3" /> LIVE
        </span>
      )}
    </Link>
  );
}
