import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Music4, Bookmark } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";

export const Route = createFileRoute("/resources")({
  head: () => ({
    meta: [
      { title: "Resources — Bible, Hymns & More | AdventNet" },
      { name: "description", content: "Free Bible reading, multi-language hymns and saved spiritual resources for the Adventist community." },
      { property: "og:title", content: "Resources — Bible, Hymns & More | AdventNet" },
      { property: "og:description", content: "Free Bible reading, multi-language hymns and saved spiritual resources." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResourcesPage,
});

const items = [
  { to: "/bible", icon: BookOpen, title: "Bible", desc: "Read, search, bookmark and listen — always free." },
  { to: "/hymns", icon: Music4, title: "Hymns", desc: "Hymn collections in multiple languages." },
  { to: "/saved", icon: Bookmark, title: "Saved", desc: "Your saved posts, verses and favourite hymns." },
] as const;

function ResourcesPage() {
  return (
    <AppLayout>
      <div className="space-y-3 px-4 sm:px-0">
        <h1 className="text-xl font-semibold">Resources</h1>
        <div className="grid gap-3">
          {items.map((i) => (
            <Link
              key={i.to}
              to={i.to}
              className="flex items-center gap-3 rounded-2xl bg-card p-4 soft-shadow lift"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl grad-brand text-white">
                <i.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{i.title}</span>
                <span className="block text-sm text-muted-foreground">{i.desc}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
