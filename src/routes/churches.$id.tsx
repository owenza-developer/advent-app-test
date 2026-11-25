import { createFileRoute } from "@tanstack/react-router";
import { CommunityDetail } from "@/components/CommunityDetail";

export const Route = createFileRoute("/churches/$id")({
  head: () => ({
    meta: [
      { title: "Church community — AdventNet" },
      { name: "description", content: "Visit an Adventist church community on AdventNet and browse posts shared with its members." },
      { property: "og:title", content: "Church community — AdventNet" },
      { property: "og:description", content: "Visit an Adventist church community on AdventNet and browse posts shared with its members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChurchDetailPage,
});

function ChurchDetailPage() {
  const { id } = Route.useParams();
  return <CommunityDetail kind="church" id={id} />;
}