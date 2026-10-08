import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MessageSquarePlus, Pencil, Trash2, BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/advent-ai")({
  head: () => ({
    meta: [
      { title: "Advent AI — Your SDA Study Companion" },
      { name: "description", content: "Ask Advent AI about the Bible, the 28 Fundamental Beliefs, EGW writings, and Adventist life." },
      { property: "og:title", content: "Advent AI — AdventNet" },
      { property: "og:description", content: "Saved conversations with your Adventist study companion." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdventAIHome,
});

type Conv = { id: string; title: string; updated_at: string };

export async function createConversation() {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await supabase.from("ai_conversations").insert({ user_id: u.user.id }).select("id").single();
  if (error) { toast.error(error.message); return null; }
  return data.id as string;
}

function AdventAIHome() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [convs, setConvs] = useState<Conv[] | null>(null);

  async function load() {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { navigate({ to: "/auth" }); return; }
    const { data } = await supabase.from("ai_conversations").select("id, title, updated_at").order("updated_at", { ascending: false });
    setConvs((data ?? []) as Conv[]);
  }

  useEffect(() => { if (pathname === "/advent-ai") load(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  if (pathname !== "/advent-ai") return <Outlet />;

  async function startNew() {
    const id = await createConversation();
    if (id) navigate({ to: "/advent-ai/$id", params: { id } });
  }
  async function rename(c: Conv) {
    const title = window.prompt("Rename conversation", c.title)?.trim();
    if (!title) return;
    const { error } = await supabase.from("ai_conversations").update({ title }).eq("id", c.id);
    if (error) return toast.error(error.message);
    load();
  }
  async function remove(c: Conv) {
    if (!window.confirm(`Delete "${c.title}"?`)) return;
    const { error } = await supabase.from("ai_conversations").delete().eq("id", c.id);
    if (error) return toast.error(error.message);
    load();
  }

  return (
    <AppLayout>
      <div className="space-y-3 px-4 pb-8 sm:px-0">
        <div className="flex items-center gap-3 rounded-2xl bg-card p-4 soft-shadow">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary"><BookOpen className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <h1 className="font-semibold">Advent AI</h1>
            <p className="text-xs text-muted-foreground">Your conversations are saved to your account</p>
          </div>
          <Button onClick={startNew} className="rounded-xl"><MessageSquarePlus className="mr-1 h-4 w-4" /> New</Button>
        </div>
        {convs === null && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
        {convs?.length === 0 && (
          <div className="rounded-2xl bg-muted/50 p-8 text-center text-sm text-muted-foreground">
            No conversations yet. Tap <span className="font-medium">New</span> to start one.
          </div>
        )}
        <ul className="space-y-1">
          {convs?.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-xl bg-card px-3 py-2 soft-shadow">
              <Link to="/advent-ai/$id" params={{ id: c.id }} className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{c.title}</p>
                <p className="text-xs text-muted-foreground">{new Date(c.updated_at).toLocaleString()}</p>
              </Link>
              <button aria-label="Rename" onClick={() => rename(c)} className="p-2 text-muted-foreground"><Pencil className="h-4 w-4" /></button>
              <button aria-label="Delete" onClick={() => remove(c)} className="p-2 text-muted-foreground"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      </div>
    </AppLayout>
  );
}
