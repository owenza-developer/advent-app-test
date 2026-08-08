import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CalendarPlus, CalendarDays, MapPin, Users, Search, Share2, Check, Star, X } from "lucide-react";
import { toast } from "sonner";
import { uploadImage } from "@/lib/uploadImage";
import { EVENT_CATEGORIES, VISIBILITY_LEVELS, countdown, type EventRow } from "@/lib/events";

export const Route = createFileRoute("/events")({
  head: () => ({
    meta: [
      { title: "Events — AdventNet" },
      { name: "description", content: "Discover, create and RSVP to Adventist church events from local church to General Conference." },
      { property: "og:title", content: "Events — AdventNet" },
      { property: "og:description", content: "Discover, create and RSVP to Adventist church events." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EventsHub,
});

type Org = { id: string; name: string; kind: string };

function fmt(d: string) {
  return new Date(d).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function EventsHub() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [me, setMe] = useState<string | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [mine, setMine] = useState<Map<string, string>>(new Map());
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const [leaderOrgs, setLeaderOrgs] = useState<Org[]>([]);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (uid: string) => {
    const { data } = await supabase
      .from("org_events")
      .select("*")
      .order("starts_at", { ascending: true })
      .limit(200);
    const list = ((data ?? []) as unknown as EventRow[]).filter(
      (e) => new Date(e.ends_at ?? e.starts_at).getTime() > Date.now() - 1000 * 60 * 60 * 12,
    );
    setEvents(list);

    const { data: rsvps } = await supabase.from("event_rsvps").select("event_id, user_id, status");
    const c = new Map<string, number>();
    const m = new Map<string, string>();
    ((rsvps ?? []) as Array<{ event_id: string; user_id: string; status: string }>).forEach((r) => {
      if (r.status === "going") c.set(r.event_id, (c.get(r.event_id) ?? 0) + 1);
      if (r.user_id === uid) m.set(r.event_id, r.status);
    });
    setCounts(c);
    setMine(m);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (pathname !== "/events") return;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      await load(u.user.id);
      const { data: mem } = await supabase
        .from("organization_members")
        .select("org_id, role, organizations(id, name, kind)")
        .eq("user_id", u.user.id)
        .in("role", ["admin", "moderator"]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setLeaderOrgs(((mem ?? []) as any[]).map((r) => r.organizations).filter(Boolean) as Org[]);
    })();
  }, [pathname, navigate, load]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return events.filter((e) => {
      if (cat !== "All" && e.category !== cat) return false;
      if (!term) return true;
      return [e.title, e.description, e.location, e.category].some((v) => (v ?? "").toLowerCase().includes(term));
    });
  }, [events, q, cat]);

  const featured = filtered[0];
  const rest = filtered.slice(1);

  async function rsvp(eventId: string, status: "going" | "interested" | "not_going") {
    if (!me) return;
    const current = mine.get(eventId);
    const next = current === status ? null : status;
    if (next === null) {
      await supabase.from("event_rsvps").delete().eq("event_id", eventId).eq("user_id", me);
    } else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("event_rsvps") as any).upsert(
        { event_id: eventId, user_id: me, status: next },
        { onConflict: "event_id,user_id" },
      );
    }
    setMine((prev) => {
      const map = new Map(prev);
      if (next) map.set(eventId, next); else map.delete(eventId);
      return map;
    });
    setCounts((prev) => {
      const map = new Map(prev);
      const base = map.get(eventId) ?? 0;
      const wasGoing = current === "going";
      const isGoing = next === "going";
      map.set(eventId, Math.max(0, base + (isGoing ? 1 : 0) - (wasGoing ? 1 : 0)));
      return map;
    });
  }

  async function share(e: EventRow) {
    const url = `${window.location.origin}/events/${e.id}`;
    try {
      if (navigator.share) await navigator.share({ title: e.title, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch { /* dismissed */ }
  }

  if (pathname !== "/events") return <Outlet />;

  return (
    <AppLayout>
      <div className="space-y-4 px-3 sm:px-0">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Events</h1>
          {(
            <Button size="sm" className="ml-auto rounded-full grad-brand text-white" onClick={() => setCreating(true)}>
              <CalendarPlus className="mr-1 h-4 w-4" /> Create
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-full bg-muted px-3 py-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(ev) => setQ(ev.target.value)}
            placeholder="Search events, venues, departments…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
          {["All", ...EVENT_CATEGORIES].map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                cat === c ? "grad-brand text-white soft-shadow" : "bg-muted text-muted-foreground"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {loading && <p className="py-10 text-center text-sm text-muted-foreground">Loading events…</p>}

        {!loading && filtered.length === 0 && (
          <div className="rounded-3xl bg-muted/50 p-10 text-center text-sm text-muted-foreground">
            No upcoming events yet.
          </div>
        )}

        {featured && (
          <Link to="/events/$id" params={{ id: featured.id }} className="block overflow-hidden rounded-3xl bg-card soft-shadow lift">
            <div className="relative aspect-[16/9] w-full bg-muted">
              {featured.banner_url ? (
                <img src={featured.banner_url} alt={featured.title} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center grad-brand text-white">
                  <CalendarDays className="h-10 w-10 opacity-80" />
                </div>
              )}
              <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                <Star className="mr-1 inline h-3 w-3" /> Featured
              </span>
              <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold text-white">
                {countdown(featured.starts_at)}
              </span>
            </div>
            <div className="space-y-1.5 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">{featured.category}</p>
              <h2 className="text-lg font-bold leading-tight">{featured.title}</h2>
              <p className="text-sm text-muted-foreground">{fmt(featured.starts_at)}</p>
              {featured.location && (
                <p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-3.5 w-3.5" /> {featured.location}</p>
              )}
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <Users className="h-3.5 w-3.5" /> {counts.get(featured.id) ?? 0} going
              </p>
              <div className="flex gap-2 pt-2">
                <Button
                  size="sm"
                  className={`rounded-full ${mine.get(featured.id) === "going" ? "grad-brand text-white" : ""}`}
                  variant={mine.get(featured.id) === "going" ? "default" : "outline"}
                  onClick={(ev) => { ev.preventDefault(); rsvp(featured.id, "going"); }}
                >
                  {mine.get(featured.id) === "going" ? <><Check className="mr-1 h-4 w-4" /> Going</> : "RSVP"}
                </Button>
                <Button size="sm" variant="ghost" className="rounded-full" onClick={(ev) => { ev.preventDefault(); share(featured); }}>
                  <Share2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Link>
        )}

        <div className="space-y-3">
          {rest.map((e) => (
            <Link key={e.id} to="/events/$id" params={{ id: e.id }} className="flex gap-3 rounded-2xl bg-card p-3 soft-shadow lift">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                {e.banner_url ? (
                  <img src={e.banner_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center grad-brand text-white"><CalendarDays className="h-6 w-6" /></div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">{e.category}</p>
                <p className="truncate text-sm font-semibold">{e.title}</p>
                <p className="truncate text-xs text-muted-foreground">{fmt(e.starts_at)}</p>
                {e.location && <p className="truncate text-xs text-muted-foreground">{e.location}</p>}
                <div className="mt-1.5 flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={mine.get(e.id) === "going" ? "default" : "outline"}
                    className={`h-7 rounded-full px-3 text-xs ${mine.get(e.id) === "going" ? "grad-brand text-white" : ""}`}
                    onClick={(ev) => { ev.preventDefault(); rsvp(e.id, "going"); }}
                  >
                    {mine.get(e.id) === "going" ? "Going" : "RSVP"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className={`h-7 rounded-full px-3 text-xs ${mine.get(e.id) === "interested" ? "text-primary" : ""}`}
                    onClick={(ev) => { ev.preventDefault(); rsvp(e.id, "interested"); }}
                  >
                    Interested
                  </Button>
                  <span className="ml-auto text-xs text-muted-foreground">{counts.get(e.id) ?? 0} going</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {creating && me && (
        <CreateEventSheet
          orgs={leaderOrgs}
          userId={me}
          onClose={() => setCreating(false)}
          onCreated={() => { setCreating(false); load(me); }}
        />
      )}
    </AppLayout>
  );
}

function CreateEventSheet({
  orgs, userId, onClose, onCreated,
}: { orgs: Org[]; userId: string; onClose: () => void; onCreated: () => void }) {
  const [orgId, setOrgId] = useState(orgs[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(EVENT_CATEGORIES[0]);
  const [visibility, setVisibility] = useState("public");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [location, setLocation] = useState("");
  const [livestream, setLivestream] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [priceKsh, setPriceKsh] = useState("");
  const [banner, setBanner] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!title.trim() || !startsAt) return toast.error("Add a title and start date");
    setSaving(true);
    try {
      let banner_url: string | null = null;
      if (banner) banner_url = await uploadImage(banner, "events");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("org_events") as any).insert({
        org_id: orgId || null,
        created_by: userId,
        title: title.trim(),
        description: description.trim() || null,
        category,
        visibility,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: endsAt ? new Date(endsAt).toISOString() : null,
        location: location.trim() || null,
        livestream_url: livestream.trim() || null,
        contact_email: contactEmail.trim() || null,
        price_cents: priceKsh ? Math.round(Number(priceKsh) * 100) : 0,
        banner_url,
      });
      if (error) throw error;
      toast.success("Event published");
      onCreated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create event");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm sm:items-center sm:justify-center">
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-card p-4 sm:max-w-lg sm:rounded-3xl">
        <div className="mb-3 flex items-center">
          <h2 className="text-base font-bold">Create event</h2>
          <button onClick={onClose} className="ml-auto grid h-8 w-8 place-items-center rounded-full hover:bg-accent" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-semibold text-muted-foreground">Organizing body
            <select value={orgId} onChange={(e) => setOrgId(e.target.value)} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none">
              <option value="">Personal / public event</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name} · {o.kind}</option>)}
            </select>
          </label>

          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event title" className="rounded-xl" />
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="rounded-xl" rows={3} />

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-semibold text-muted-foreground">Department
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none">
                {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-muted-foreground">Visible to
              <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none">
                {VISIBILITY_LEVELS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-semibold text-muted-foreground">Starts
              <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none" />
            </label>
            <label className="block text-xs font-semibold text-muted-foreground">Ends
              <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none" />
            </label>
          </div>

          <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Venue / location" className="rounded-xl" />
          <Input value={livestream} onChange={(e) => setLivestream(e.target.value)} placeholder="Livestream link (optional)" className="rounded-xl" />
          <Input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="Contact email (optional)" className="rounded-xl" />
          <Input value={priceKsh} onChange={(e) => setPriceKsh(e.target.value)} placeholder="Registration fee (0 = free)" inputMode="decimal" className="rounded-xl" />

          <label className="block text-xs font-semibold text-muted-foreground">Banner image
            <input type="file" accept="image/*" onChange={(e) => setBanner(e.target.files?.[0] ?? null)} className="mt-1 w-full text-sm" />
          </label>

          <Button onClick={submit} disabled={saving} className="w-full rounded-full grad-brand text-white">
            {saving ? "Publishing…" : "Publish event"}
          </Button>
        </div>
      </div>
    </div>
  );
}
