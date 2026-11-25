import { createFileRoute } from "@tanstack/react-router";
import { CommunityDirectory } from "@/components/CommunityDirectory";

export const Route = createFileRoute("/conferences")({
  head: () => ({
    meta: [
      { title: "Conference communities — AdventNet" },
      { name: "description", content: "Browse Adventist conferences and find the churches and community posts connected to each one." },
      { property: "og:title", content: "Conference communities — AdventNet" },
      { property: "og:description", content: "Browse Adventist conferences and find the churches and community posts connected to each one." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConferencesPage,
});

function ConferencesPage() {
  return <CommunityDirectory kind="conferences" />;
}