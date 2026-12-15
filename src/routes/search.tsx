
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Input } from "@/components/ui/input";
import { Search, Users, Church, Building2, UsersRound, FileText, CalendarDays, Loader2 } from "lucide-react";

export const Route = createFileRoute("/search")({
  head: () => ({ meta: [{ title: "Search — AdventNet" }] }),
  component: GeneralSearch,
});

type Category =
  | "All"
  | "People"
  | "Churches"
  | "Conferences"
  | "Groups"
  | "Posts"
  | "Events";

type SearchItem = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  category: Category;
  image?: string | null;
};

const categories: Category[] = [
  "All", "People", "Churches", "Conferences",
  "Groups", "Posts", "Events"
];

function GeneralSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<Category>("All");
  const [results, setResults] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) navigate({ to: "/auth" });
    });
  }, [navigate]);

  async function search() {
    const term = query.trim().replace(/[%_,()]/g, " ");
    if (term.length < 2) return;

    const pattern = `%${term}%`;
    setLoading(true);
    setSearched(true);
    setResults([]);

    try {
      const [
        peopleRes,
        churchesRes,
        conferencesRes,
        groupsRes,
        postsRes,
        eventsRes,
      ] = await Promise.all([
        supabase.from("profiles")
          .select("id, display_name, username, avatar_url")
          .or(`display_name.ilike.${pattern},username.ilike.${pattern}`)
          .limit(20),

        supabase.from("churches")
          .select("id, name, location")
          .ilike("name", pattern)
          .limit(20),

        supabase.from("conferences")
          .select("id, name, description, avatar_url")
          .ilike("name", pattern)
          .limit(20),

        supabase.from("groups")
          .select("id, name, slug, description, cover_url")
          .eq("privacy", "public")
          .ilike("name", pattern)
          .limit(20),

        supabase.from("posts")
          .select("id, author_id, content, created_at")
          .eq("scope", "public")
          .ilike("content", pattern)
          .order("created_at", { ascending: false })
          .limit(20),

        supabase.from("org_events")
          .select("id, title, description, location, category")
          .eq("visibility", "public")
          .or(`title.ilike.${pattern},description.ilike.${pattern},location.ilike.${pattern}`)
          .limit(20),
      ]);

      const postAuthors = [
        ...new Set((postsRes.data ?? []).map(p => p.author_id))
      ];

      const { data: authors } = postAuthors.length
        ? await supabase.from("profiles")
            .select("id, display_name, username")
            .in("id", postAuthors)
        : { data: [] };

      const authorMap = new Map(
        (authors ?? []).map(a => [a.id, a])
      );

      const items: SearchItem[] = [
        ...(peopleRes.data ?? []).map(p => ({
          id: p.id,
          title: p.display_name,
          subtitle: `@${p.username}`,
          href: `/u/${p.username}`,
          category: "People" as Category,
          image: p.avatar_url,
        })),

        ...(churchesRes.data ?? []).map(c => ({
          id: c.id,
          title: c.name,
          subtitle: c.location || "Adventist Church",
          href: `/churches/${c.id}`,
          category: "Churches" as Category,
        })),

        ...(conferencesRes.data ?? []).map(c => ({
          id: c.id,
          title: c.name,
          subtitle: c.description || "Adventist Conference",
          href: `/conferences/${c.id}`,
          category: "Conferences" as Category,
          image: c.avatar_url,
        })),

        ...(groupsRes.data ?? []).map(g => ({
          id: g.id,
          title: g.name,
          subtitle: g.description || "Community group",
          href: `/g/${g.slug}`,
          category: "Groups" as Category,
          image: g.cover_url,
        })),

        ...(postsRes.data ?? []).map(p => {
          const author = authorMap.get(p.author_id);
          return {
            id: p.id,
            title: p.content || "Shared post",
            subtitle: `Post by ${author?.display_name || "AdventNet member"}`,
            href: author?.username
              ? `/u/${author.username}`
              : "/",
            category: "Posts" as Category,
          };
        }),

        ...(eventsRes.data ?? []).map(e => ({
          id: e.id,
          title: e.title,
          subtitle: [e.category, e.location].filter(Boolean).join(" • ") || "AdventNet event",
          href: `/events/${e.id}`,
          category: "Events" as Category,
        })),
      ];

      setResults(items);
    } catch (error) {
      console.error("AdventNet search error:", error);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  const visibleResults = active === "All"
    ? results
    : results.filter(item => item.category === active);

  const icons = {
    People: Users,
    Churches: Church,
    Conferences: Building2,
    Groups: UsersRound,
    Posts: FileText,
    Events: CalendarDays,
  };

  return (
    <AppLayout>
      <div className="space-y-5 px-3 sm:px-0">

        <div>
          <h1 className="text-2xl font-bold">Search AdventNet</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Discover people, churches, groups and everything happening in the Adventist community.
          </p>
        </div>

        <form
          onSubmit={e => {
            e.preventDefault();
            void search();
          }}
          className="flex items-center gap-2 rounded-2xl border bg-card p-2"
        >
          <Search className="ml-2 h-5 w-5 text-muted-foreground" />

          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search anything on AdventNet..."
            className="border-0 shadow-none focus-visible:ring-0"
          />

          <button
            type="submit"
            disabled={loading || query.trim().length < 2}
            className="rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Search
          </button>
        </form>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {categories.map(category => (
            <button
              key={category}
              onClick={() => setActive(category)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ${
                active === category
                  ? "grad-brand text-white"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        )}

        {!loading && !searched && (
          <div className="rounded-3xl bg-muted/40 p-8 text-center">
            <Search className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <h2 className="font-semibold">Explore AdventNet</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Search for members, churches, conferences,
              groups, posts and events.
            </p>
          </div>
        )}

        {!loading && searched && visibleResults.length === 0 && (
          <div className="rounded-2xl bg-muted/40 p-8 text-center">
            <p className="font-semibold">No results found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try another search term or category.
            </p>
          </div>
        )}

        {!loading && visibleResults.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-muted-foreground">
              {visibleResults.length} results found
            </p>

            {visibleResults.map(item => {
              const Icon = icons[item.category as keyof typeof icons];

              return (
                <Link
                  key={`${item.category}-${item.id}`}
                  to={item.href as "/"}
                  className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-sm transition hover:bg-accent"
                >
                  <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 text-primary">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Icon className="h-5 w-5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.category} · {item.subtitle}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
