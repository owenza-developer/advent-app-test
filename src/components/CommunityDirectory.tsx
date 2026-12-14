
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Building2,
  Church,
  ChevronRight,
  MapPin,
  Search,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Avatar } from "@/components/Avatar";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type DirectoryKind = "churches" | "conferences";

type ChurchRow = {
  id: string;
  name: string;
  location: string | null;
  conference_id: string | null;
  avatar_url: string | null;
};

type ConferenceRow = {
  id: string;
  name: string;
  avatar_url: string | null;
};

type DirectoryRow = {
  id: string;
  name: string;
  avatar_url: string | null;
  location?: string | null;
  conference_id?: string | null;
  conference_name?: string | null;
  church_count?: number;
};

export function CommunityDirectory({
  kind,
}: {
  kind: DirectoryKind;
}) {
  const navigate = useNavigate();

  const [rows, setRows] = useState<DirectoryRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadCommunities() {
      setLoading(true);
      setError(null);

      try {
        const { data: auth, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;

        if (!auth.user) {
          navigate({ to: "/auth" });
          return;
        }

        if (kind === "churches") {
          const { data: churches, error: churchError } =
            await supabase
              .from("churches")
              .select(
                "id, name, location, conference_id, avatar_url"
              )
              .order("name")
              .limit(500);

          if (churchError) throw churchError;

          const items = (churches ?? []) as ChurchRow[];

          const conferenceIds = Array.from(
            new Set(
              items
                .map((church) => church.conference_id)
                .filter((id): id is string => Boolean(id))
            )
          );

          let conferenceNames = new Map<string, string>();

          if (conferenceIds.length > 0) {
            const { data: conferences, error: conferenceError } =
              await supabase
                .from("conferences")
                .select("id, name")
                .in("id", conferenceIds);

            if (conferenceError) throw conferenceError;

            conferenceNames = new Map(
              (conferences ?? []).map((conference) => [
                conference.id,
                conference.name,
              ])
            );
          }

          if (active) {
            setRows(
              items.map((church) => ({
                ...church,
                conference_name: church.conference_id
                  ? conferenceNames.get(church.conference_id) ?? null
                  : null,
              }))
            );
          }
        } else {
          const [
            { data: conferences, error: conferenceError },
            { data: churches, error: churchError },
          ] = await Promise.all([
            supabase
              .from("conferences")
              .select("id, name, avatar_url")
              .order("name")
              .limit(500),

            supabase
              .from("churches")
              .select("id, conference_id")
              .limit(1000),
          ]);

          if (conferenceError) throw conferenceError;
          if (churchError) throw churchError;

          const counts = new Map<string, number>();

          churches?.forEach((church) => {
            if (church.conference_id) {
              counts.set(
                church.conference_id,
                (counts.get(church.conference_id) ?? 0) + 1
              );
            }
          });

          if (active) {
            setRows(
              ((conferences ?? []) as ConferenceRow[]).map(
                (conference) => ({
                  ...conference,
                  church_count: counts.get(conference.id) ?? 0,
                })
              )
            );
          }
        }
      } catch (err) {
        console.error("Community directory error:", err);

        if (active) {
          setError(
            "Communities could not be loaded. Please try again."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadCommunities();

    return () => {
      active = false;
    };
  }, [kind, navigate]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return rows;

    return rows.filter((row) =>
      [
        row.name,
        row.location,
        row.conference_name,
      ].some((value) =>
        value?.toLowerCase().includes(term)
      )
    );
  }, [rows, search]);

  const title =
    kind === "churches" ? "Churches" : "Conferences";

  const Icon =
    kind === "churches" ? Church : Building2;

  return (
    <AppLayout>
      <div className="space-y-5 px-3 pb-8 sm:px-0">

        <header className="space-y-1">
          <p className="text-xs font-semibold uppercase text-primary">
            AdventNet communities
          </p>

          <div className="flex items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">
                {title}
              </h1>

              <p className="text-sm text-muted-foreground">
                Find your church family and stay connected.
              </p>
            </div>

            <Icon
              className="mb-1 h-7 w-7 text-primary"
              aria-hidden="true"
            />
          </div>
        </header>

        <nav
          aria-label="Community type"
          className="flex gap-2"
        >
          <Link
            to="/churches"
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              kind === "churches"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Churches
          </Link>

          <Link
            to="/conferences"
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              kind === "conferences"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Conferences
          </Link>
        </nav>

        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder={
              kind === "churches"
                ? "Search churches or conferences"
                : "Search conferences"
            }
            aria-label={`Search ${title.toLowerCase()}`}
            className="h-11 rounded-full border-0 bg-card pl-10 shadow-sm"
          />
        </label>

        {loading && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Loading communities...
          </p>
        )}

        {!loading && error && (
          <p
            role="alert"
            className="py-10 text-center text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {!loading && !error && filtered.length === 0 && (
          <Card className="px-5 py-12 text-center">
            <Icon className="mx-auto h-8 w-8 text-muted-foreground" />

            <p className="mt-3 font-semibold">
              {rows.length
                ? "No matches"
                : `No ${title.toLowerCase()} yet`}
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              {rows.length
                ? "Try a different name or location."
                : "Registered communities will appear here."}
            </p>
          </Card>
        )}

        <div className="space-y-2">
          {filtered.map((row) => {
            const content = (
              <Card className="flex items-center gap-3 p-3 transition hover:bg-accent/60">
                <Avatar
                  src={row.avatar_url}
                  name={row.name}
                  seed={row.id}
                  size="lg"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {row.name}
                  </p>

                  {kind === "churches" ? (
                    <div className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                      {row.location && (
                        <>
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {row.location}
                          </span>
                        </>
                      )}

                      {row.conference_name && (
                        <span className="truncate">
                          {row.location ? "· " : ""}
                          {row.conference_name}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {row.church_count ?? 0} churches
                    </p>
                  )}
                </div>

                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Card>
            );

            return kind === "churches" ? (
              <Link
                key={row.id}
                to="/churches/$id"
                params={{ id: row.id }}
                className="block"
              >
                {content}
              </Link>
            ) : (
              <Link
                key={row.id}
                to="/conferences/$id"
                params={{ id: row.id }}
                className="block"
              >
                {content}
              </Link>
            );
          })}
        </div>

      </div>
    </AppLayout>
  );
}
