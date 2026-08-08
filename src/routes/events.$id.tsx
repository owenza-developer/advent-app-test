import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft, CalendarDays, MapPin, Users, Share2, Video, Mail, Phone,
  CalendarPlus, QrCode, Ticket, Download,
} from "lucide-react";
import { toast } from "sonner";
import { calendarLink, countdown, type EventRow } from "@/lib/events";

export const Route = createFileRoute("/events/$id")({
  head: () => ({
    meta: [
      { title: "Event — AdventNet" },
      { name: "description", content: "Event details, schedule, speakers and RSVP on AdventNet." },
      { property: "og:title", content: "Event — AdventNet" },
      { property: "og:description", content: "Event details, schedule, speakers and RSVP on AdventNet." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EventDetail,
});

type Attendee = { user_id: string; status: string; display_name: string; avatar_url: string | null };

export default function EventDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [event, setEvent] = useState<EventRow | null>(null);
  const [orgName, setOrgName] = useState<string | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);

      const { data } = await supabase.from("org_events").select("*").eq("id", id).maybeSingle();
      if (!data) { navigate({ to: "/events" }); return; }
      const ev = data as unknown as EventRow;
      setEvent(ev);
      if (ev.org_id) {
        const { data: org } = await supabase.from("organizations").select("name").eq("id", ev.org_id).maybeSingle();
        setOrgName(org?.name ?? null);
      }
      await loadAttendees(u.user.id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function loadAttendees(uid: string) {
    const { data: rs } = await supabase.from("event_rsvps").select("user_id, status").eq("event_id", id);
    const rows = (rs ?? []) as Array<{ user_id: string; status: string }>;
    setStatus(rows.find((r) => r.user_id === uid)?.status ?? null);
    const ids = rows.map((r) => r.user_id);
    let profs: Array<{ id: string; display_name: string; avatar_url: string | null }> = [];
    if (ids.length) {
      const { data } = await supabase.from("profiles").select("id, display_name, avatar_url").in("id", ids);
      profs = (data ?? []) as typeof profs;
    }
    const map = new Map(profs.map((p) => [p.id, p]));
    setAttendees(rows.map((r) => ({
      user_id: r.user_id,
      status: r.status,
      display_name: map.get(r.user_id)?.display_name ?? "Member",
      avatar_url: map.get(r.user_id)?.avatar_url ?? null,
    })));
  }

  async function setRsvp(next: "going" | "interested" | "not_going") {
    if (!me) return;
    const value = status === next ? null : next;
    if (value === null) {
      await supabase.from("event_rsvps").delete().eq("event_id", id).eq("user_id", me);
    } else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("event_rsvps") as any).upsert(
        { event_id: id, user_id: me, status: value },
        { onConflict: "event_id,user_id" },
      );
      if (error) return toast.error(error.message);
    }
    setStatus(value);
    loadAttendees(me);
  }

  async function share() {
    if (!event) return;
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: event.title, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch { /* dismissed */ }
  }

  if (!event) return <AppLayout><p className="p-8 text-center text-sm text-muted-foreground">Loading event…</p></AppLayout>;

  const going = attendees.filter((a) => a.status === "going");
  const interested = attendees.filter((a) => a.status === "interested");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const schedule: Array<any> = Array.isArray(event.schedule) ? event.schedule : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speakers: Array<any> = Array.isArray(event.speakers) ? event.speakers : [];
  const gallery: string[] = Array.isArray(event.gallery) ? event.gallery : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const resources: Array<any> = Array.isArray(event.resources) ? event.resources : [];
  const isOrganizer = me === event.created_by;
  const mapUrl = event.latitude && event.longitude
    ? `https://www.google.com/maps/search/?api=1&query=${event.latitude},${event.longitude}`
    : event.location
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`
      : null;

  return (
    <AppLayout>
      <article className="space-y-4 px-3 pb-6 sm:px-0">
        <div className="flex items-center gap-2">
          <Link to="/events" className="grid h-9 w-9 place-items-center rounded-full hover:bg-accent" aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <p className="text-sm font-semibold text-muted-foreground">Event</p>
        </div>

        <div className="overflow-hidden rounded-3xl bg-card soft-shadow">
          <div className="relative aspect-[16/9] w-full bg-muted">
            {event.banner_url
              ? <img src={event.banner_url} alt={event.title} className="h-full w-full object-cover" />
              : <div className="grid h-full w-full place-items-center grad-brand text-white"><CalendarDays className="h-10 w-10" /></div>}
            <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
              {countdown(event.starts_at)}
            </span>
          </div>

          <div className="space-y-2 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              {event.category} · {event.visibility === "gc" ? "General Conference" : event.visibility}
            </p>
            <h1 className="text-xl font-bold leading-tight">{event.title}</h1>
            {orgName && <p className="text-sm text-muted-foreground">Organized by {orgName}</p>}
            <p className="text-sm text-muted-foreground">
              {new Date(event.starts_at).toLocaleString()} {event.ends_at ? `– ${new Date(event.ends_at).toLocaleString()}` : ""}
            </p>
            {event.location && (
              <p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" /> {event.location}</p>
            )}
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <Users className="h-4 w-4" /> {going.length} going · {interested.length} interested
            </p>
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <Ticket className="h-4 w-4" /> {event.price_cents > 0 ? `Registration ${(event.price_cents / 100).toFixed(2)}` : "Free entry"}
            </p>

            <div className="flex flex-wrap gap-2 pt-2">
              {(["going", "interested", "not_going"] as const).map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={status === s ? "default" : "outline"}
                  className={`rounded-full ${status === s ? "grad-brand text-white" : ""}`}
                  onClick={() => setRsvp(s)}
                >
                  {s === "going" ? "Going" : s === "interested" ? "Interested" : "Not going"}
                </Button>
              ))}
              <Button size="sm" variant="ghost" className="rounded-full" onClick={share}><Share2 className="mr-1 h-4 w-4" /> Share</Button>
              <a href={calendarLink(event)} target="_blank" rel="noreferrer">
                <Button size="sm" variant="ghost" className="rounded-full"><CalendarPlus className="mr-1 h-4 w-4" /> Add to calendar</Button>
              </a>
            </div>
          </div>
        </div>

        {event.description && (
          <section className="rounded-2xl bg-card p-4 soft-shadow">
            <h2 className="mb-1 text-sm font-bold">About</h2>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{event.description}</p>
          </section>
        )}

        {schedule.length > 0 && (
          <section className="rounded-2xl bg-card p-4 soft-shadow">
            <h2 className="mb-2 text-sm font-bold">Programme</h2>
            <ul className="space-y-2">
              {schedule.map((s, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="w-20 shrink-0 font-semibold text-primary">{s.time ?? ""}</span>
                  <span className="text-muted-foreground">{s.title ?? String(s)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {speakers.length > 0 && (
          <section className="rounded-2xl bg-card p-4 soft-shadow">
            <h2 className="mb-2 text-sm font-bold">Speakers</h2>
            <div className="flex gap-4 overflow-x-auto">
              {speakers.map((sp, i) => (
                <div key={i} className="w-20 shrink-0 text-center">
                  <Avatar src={sp.avatar_url} name={sp.name} seed={sp.name} size="lg" />
                  <p className="mt-1 truncate text-xs font-medium">{sp.name}</p>
                  {sp.role && <p className="truncate text-[10px] text-muted-foreground">{sp.role}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {(event.livestream_url || mapUrl) && (
          <section className="flex flex-wrap gap-2">
            {event.livestream_url && (
              <a href={event.livestream_url} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline" className="rounded-full"><Video className="mr-1 h-4 w-4" /> Watch livestream</Button>
              </a>
            )}
            {mapUrl && (
              <a href={mapUrl} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline" className="rounded-full"><MapPin className="mr-1 h-4 w-4" /> Venue map</Button>
              </a>
            )}
          </section>
        )}

        {gallery.length > 0 && (
          <section className="rounded-2xl bg-card p-4 soft-shadow">
            <h2 className="mb-2 text-sm font-bold">Gallery</h2>
            <div className="grid grid-cols-3 gap-1">
              {gallery.map((g, i) => <img key={i} src={g} alt="" className="aspect-square w-full rounded-lg object-cover" />)}
            </div>
          </section>
        )}

        {resources.length > 0 && (
          <section className="rounded-2xl bg-card p-4 soft-shadow">
            <h2 className="mb-2 text-sm font-bold">Resources</h2>
            <ul className="space-y-1">
              {resources.map((r, i) => (
                <li key={i}>
                  <a href={r.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-primary">
                    <Download className="h-4 w-4" /> {r.label ?? r.url}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-2xl bg-card p-4 soft-shadow">
          <h2 className="mb-2 text-sm font-bold">Who's coming</h2>
          {going.length === 0 && <p className="text-sm text-muted-foreground">Be the first to RSVP.</p>}
          <div className="flex flex-wrap gap-3">
            {going.map((a) => (
              <div key={a.user_id} className="w-16 text-center">
                <Avatar src={a.avatar_url} name={a.display_name} seed={a.user_id} size="md" />
                <p className="truncate text-[10px] text-muted-foreground">{a.display_name}</p>
              </div>
            ))}
          </div>
        </section>

        {(event.contact_email || event.contact_phone) && (
          <section className="rounded-2xl bg-card p-4 soft-shadow">
            <h2 className="mb-2 text-sm font-bold">Contact</h2>
            {event.contact_email && (
              <a href={`mailto:${event.contact_email}`} className="flex items-center gap-2 text-sm text-primary"><Mail className="h-4 w-4" /> {event.contact_email}</a>
            )}
            {event.contact_phone && (
              <a href={`tel:${event.contact_phone}`} className="flex items-center gap-2 text-sm text-primary"><Phone className="h-4 w-4" /> {event.contact_phone}</a>
            )}
          </section>
        )}

        <section className="rounded-2xl bg-card p-4 soft-shadow">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold">Check-in</h2>
            <Button size="sm" variant="ghost" className="ml-auto rounded-full" onClick={() => setShowQr((v) => !v)}>
              <QrCode className="mr-1 h-4 w-4" /> {showQr ? "Hide" : "Show"} QR
            </Button>
          </div>
          {showQr && (
            <div className="mt-3 flex flex-col items-center gap-2">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`${typeof window !== "undefined" ? window.location.origin : ""}/events/${id}?checkin=${me ?? ""}`)}`}
                alt="Check-in QR code"
                className="rounded-xl bg-white p-2"
                width={200}
                height={200}
              />
              <p className="text-center text-xs text-muted-foreground">Show this at the venue desk for check-in.</p>
            </div>
          )}
          {isOrganizer && (
            <p className="mt-3 text-xs text-muted-foreground">
              Organizer analytics: {going.length} going · {interested.length} interested · {attendees.length} total responses.
            </p>
          )}
        </section>
      </article>
    </AppLayout>
  );
}
