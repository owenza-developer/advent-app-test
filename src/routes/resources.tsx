import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Music, GraduationCap, HelpCircle } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";

export const Route = createFileRoute("/resources")({
  head: () => ({
    meta: [
      { title: "Resources — Bible, Hymns & Lessons | AdventNet" },
      { name: "description", content: "Free Bible, hymnals in many languages, Sabbath School lessons and Bible quizzes, all in AdventNet." },
      { property: "og:title", content: "Resources — Bible, Hymns & Lessons | AdventNet" },
      { property: "og:description", content: "Free Bible, hymnals in many languages, Sabbath School lessons and Bible quizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResourcesPage,
});

const items = [
  { to: "/bible", icon: BookOpen, title: "Bible", desc: "Read, search, bookmark and listen — free, in many languages." },
  { to: "/hymns", icon: Music, title: "Hymns", desc: "Hymnals in several languages with search, favourites and read-aloud." },
  { to: "/lessons", icon: GraduationCap, title: "Sabbath School", desc: "Current and past quarters, daily study and memory verses." },
  { to: "/quiz", icon: HelpCircle, title: "Bible Quiz", desc: "Daily and topical quizzes with scores and explanations." },
] as const;

function ResourcesPage() {
  return (
    <AppLayout>
      <div className="space-y-3 px-4 sm:px-0">
        <h1 className="text-xl font-bold tracking-tight">Resources</h1>
        <p className="text-sm text-muted-foreground">Spiritual resources, always free.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((i) => (
            <Link
              key={i.to}
              to={i.to}
              className="rounded-2xl bg-card p-4 soft-shadow lift transition-transform hover:scale-[1.01]"
            >
              <div className="mb-2 grid h-10 w-10 place-items-center rounded-2xl grad-brand text-white">
                <i.icon className="h-5 w-5" />
              </div>
              <div className="font-semibold">{i.title}</div>
              <div className="text-xs text-muted-foreground">{i.desc}</div>
            </Link>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
