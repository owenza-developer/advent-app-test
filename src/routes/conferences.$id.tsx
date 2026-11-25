import { createFileRoute } from "@tanstack/react-router";
import { CommunityDetail } from "@/components/CommunityDetail";

export const Route = createFileRoute("/conferences/$id")({
  head: () => ({
    meta: [
      { title: "Conference community — AdventNet" },
      { name: "description", content: "Visit an Adventist conference community, explore its churches, and browse church posts." },
      { property: "og:title", content: "Conference community — AdventNet" },
      { property: "og:description", content: "Visit an Adventist conference community, explore its churches, and browse church posts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConferenceDetailPage,
});

function ConferenceDetailPage() {
  const { id } = Route.useParams();
  return <CommunityDetail kind="conference" id={id} />;
}