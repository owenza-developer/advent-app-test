export const EVENT_CATEGORIES = [
  "Youth",
  "Pathfinder",
  "Adventurer",
  "Health",
  "Worship",
  "Music",
  "Community Service",
  "Camp Meeting",
  "Conference Session",
  "Evangelism",
  "Education",
  "Family Life",
  "Women's Ministries",
  "Men's Ministries",
  "Sabbath School",
  "General",
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const VISIBILITY_LEVELS: { value: string; label: string }[] = [
  { value: "church", label: "Church" },
  { value: "district", label: "District" },
  { value: "station", label: "Station" },
  { value: "conference", label: "Conference" },
  { value: "union", label: "Union" },
  { value: "division", label: "Division" },
  { value: "gc", label: "General Conference" },
  { value: "public", label: "Public" },
];

export type EventRow = {
  id: string;
  org_id: string | null;
  created_by: string | null;
  title: string;
  description: string | null;
  location: string | null;
  address: string | null;
  starts_at: string;
  ends_at: string | null;
  banner_url: string | null;
  category: string;
  visibility: string;
  is_online: boolean;
  livestream_url: string | null;
  latitude: number | null;
  longitude: number | null;
  price_cents: number;
  capacity: number | null;
  contact_email: string | null;
  contact_phone: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schedule: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  speakers: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  gallery: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resources: any;
  created_at: string;
};

export function countdown(startsAt: string): string {
  const ms = new Date(startsAt).getTime() - Date.now();
  if (ms <= 0) return "Happening now";
  const mins = Math.floor(ms / 60000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  if (days > 0) return `In ${days}d ${hours}h`;
  if (hours > 0) return `In ${hours}h ${mins % 60}m`;
  return `In ${mins}m`;
}

/** Builds a Google Calendar "add event" link. */
export function calendarLink(e: { title: string; description?: string | null; location?: string | null; starts_at: string; ends_at?: string | null }) {
  const pad = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${pad(start)}/${pad(end)}`,
    details: e.description ?? "",
    location: e.location ?? "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
