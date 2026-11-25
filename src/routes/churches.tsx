import { createFileRoute } from "@tanstack/react-router";
import { CommunityDirectory } from "@/components/CommunityDirectory";

export const Route = createFileRoute("/churches")({
  head: () => ({
    meta: [
      { title: "Church communities — AdventNet" },
      { name: "description", content: "Discover Adventist church communities, view their details, and connect through church posts." },
      { property: "og:title", content: "Church communities — AdventNet" },
      { property: "og:description", content: "Discover Adventist church communities, view their details, and connect through church posts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChurchesPage,
});

function ChurchesPage() {
  return <CommunityDirectory kind="churches" />;
}