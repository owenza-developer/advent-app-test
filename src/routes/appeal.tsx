import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/appeal")({
  head: () => ({
    meta: [
      { title: "Account status & appeals — AdventNet" },
      { name: "description", content: "See your AdventNet account standing and appeal a moderation decision." },
      { property: "og:title", content: "Account status & appeals — AdventNet" },
      { property: "og:description", content: "Review your account standing and submit an appeal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AppealPage,
});

type Standing = { status: string; suspended_until: string | null; disabled_features: string[]; warnings_count: number; reason: string | null };
type Action = { id: string; action: string; reason: string | null; created_at: string };
type Appeal = { id: string; message: string; status: string; decision: string | null; decision_note: string | null; created_at: string };

function AppealPage() {
  const navigate = useNavigate();
  const [uid, setUid] = useState<string | null>(null);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [actions, setActions] = useState<Action[]>([]);
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [msg, setMsg] = useState("");

  async function load(id: string) {
    const [{ data: s }, { data: a }, { data: ap }] = await Promise.all([
      supabase.from("user_moderation").select("status, suspended_until, disabled_features, warnings_count, reason").eq("user_id", id).maybeSingle(),
      supabase.from("moderation_actions").select("id, action, reason, created_at").eq("user_id", id).order("created_at", { ascending: false }),
      supabase.from("moderation_appeals").select("*").eq("user_id", id).order("created_at", { ascending: false }),
    ]);
    setStanding(s as Standing | null); setActions((a ?? []) as Action[]); setAppeals((ap ?? []) as Appeal[]);
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { navigate({ to: "/auth" }); return; }
      setUid(data.user.id); load(data.user.id);
    });
  }, [navigate]);

  async function submit() {
    if (!uid || !msg.trim()) return;
    const { error } = await supabase.from("moderation_appeals").insert({ user_id: uid, message: msg.trim(), action_id: actions[0]?.id ?? null });
    if (error) return toast.error(error.message);
    toast.success("Appeal submitted"); setMsg(""); load(uid);
  }

  const status = standing?.status ?? "active";
  const pending = appeals.some((a) => a.status === "pending");

  return (
    <div className="mx-auto min-h-dvh max-w-lg space-y-4 p-4">
      <div className="rounded-3xl bg-card p-5 soft-shadow">
        <ShieldAlert className="h-7 w-7 text-primary" />
        <h1 className="mt-2 text-xl font-bold">Account status: <span className="capitalize">{status}</span></h1>
        {standing?.suspended_until && <p className="text-sm text-muted-foreground">Until {new Date(standing.suspended_until).toLocaleString()}</p>}
        {standing?.reason && <p className="mt-2 text-sm">Reason: {standing.reason}</p>}
        {!!standing?.disabled_features?.length && <p className="text-sm text-muted-foreground">Disabled: {standing.disabled_features.join(", ")}</p>}
        <p className="text-xs text-muted-foreground">Warnings: {standing?.warnings_count ?? 0}</p>
        {status === "active" && <Link to="/" className="mt-3 inline-block text-sm font-semibold text-primary">Back to home →</Link>}
      </div>

      {status !== "active" || actions.length ? (
        <div className="space-y-2 rounded-3xl bg-card p-5 soft-shadow">
          <p className="font-semibold">Appeal a decision</p>
          {pending ? <p className="text-sm text-muted-foreground">Your appeal is being reviewed.</p> : (
            <>
              <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={4} placeholder="Explain why this decision should be reviewed…" className="rounded-xl border-0 bg-muted/70" />
              <Button onClick={submit} className="w-full rounded-xl grad-brand text-white">Submit appeal</Button>
            </>
          )}
          {appeals.map((a) => (
            <div key={a.id} className="rounded-2xl bg-muted/60 p-3 text-sm">
              <p className="text-xs uppercase text-muted-foreground">{a.status}{a.decision ? ` · ${a.decision}` : ""}</p>
              <p>{a.message}</p>
              {a.decision_note && <p className="mt-1 text-xs">Admin: {a.decision_note}</p>}
            </div>
          ))}
        </div>
      ) : null}

      <Button variant="ghost" className="w-full" onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); }}>Sign out</Button>
    </div>
  );
}
