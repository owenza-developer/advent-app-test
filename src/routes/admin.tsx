import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Avatar } from "@/components/Avatar";
import { OfficialBadge } from "@/components/OfficialBadge";
import { kindLabel, usePlatformRole } from "@/lib/official";
import { ShieldCheck, Search } from "lucide-react";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Super Administrator — AdventNet" },
      { name: "description", content: "Private AdventNet administration dashboard for verification, moderation and platform management." },
      { property: "og:title", content: "Super Administrator — AdventNet" },
      { property: "og:description", content: "Private AdventNet administration dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminDashboard,
});

type Req = {
  id: string; org_name: string; org_kind: string; status: string; created_at: string;
  applicant_name: string; applicant_title: string; applicant_email: string; applicant_phone: string | null;
  location: string | null; evidence_url: string | null; notes: string | null; requester_id: string; org_id: string | null;
};
type OrgRow = { id: string; name: string; kind: string; slug: string; is_official: boolean; official_status: string; verified_at: string | null };
type UserRow = { id: string; display_name: string; username: string; avatar_url: string | null; created_at: string };
type AuditRow = { id: string; actor_id: string | null; action: string; entity_type: string | null; entity_id: string | null; created_at: string };

const TABS = ["Requests", "Organizations", "Members", "Audit"] as const;
type Tab = (typeof TABS)[number];

function AdminDashboard() {
  const navigate = useNavigate();
  const [uid, setUid] = useState<string | null>(null);
  const { isPlatformAdmin, isSuperAdmin, loading } = usePlatformRole(uid);
  const [tab, setTab] = useState<Tab>("Requests");

  const [reqs, setReqs] = useState<Req[]>([]);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { navigate({ to: "/auth" }); return; }
      setUid(data.user.id);
    });
  }, [navigate]);

  const loadAll = useCallback(async () => {
    const [{ data: r }, { data: o }, { data: u }, { data: a }] = await Promise.all([
      supabase.from("official_account_requests").select("*").order("created_at", { ascending: false }),
      supabase.from("organizations").select("id, name, kind, slug, is_official, official_status, verified_at").order("name"),
      supabase.from("profiles").select("id, display_name, username, avatar_url, created_at").order("created_at", { ascending: false }).limit(300),
      supabase.from("admin_audit_log").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    setReqs((r ?? []) as unknown as Req[]);
    setOrgs((o ?? []) as unknown as OrgRow[]);
    setUsers((u ?? []) as unknown as UserRow[]);
    setAudit((a ?? []) as unknown as AuditRow[]);
  }, []);

  useEffect(() => { if (isPlatformAdmin) loadAll(); }, [isPlatformAdmin, loadAll]);

  async function decide(id: string, decision: "approved" | "rejected" | "suspended") {
    const note = decision === "approved" ? null : window.prompt("Reason / note for the applicant (optional)") ?? null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.rpc as any)("decide_official_request", { _req: id, _decision: decision, _note: note });
    if (error) return toast.error(error.message);
    toast.success(`Request ${decision}`);
    loadAll();
  }

  async function setOfficial(org: OrgRow, official: boolean) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("organizations") as any)
      .update({ is_official: official, official_status: official ? "approved" : "suspended", verified_at: official ? new Date().toISOString() : null })
      .eq("id", org.id);
    if (error) return toast.error(error.message);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.rpc as any)("log_admin_action", {
      _action: official ? "org_verified" : "org_suspended", _entity_type: "organization", _entity_id: org.id, _detail: {},
    });
    toast.success(official ? "Organization verified" : "Official status suspended");
    loadAll();
  }

  async function grantAdmin(user: UserRow) {
    if (!isSuperAdmin) return toast.error("Only the super administrator can add administrators");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("platform_admins") as any).insert({ user_id: user.id, role: "admin" });
    if (error) return toast.error(error.message);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.rpc as any)("log_admin_action", { _action: "admin_granted", _entity_type: "user", _entity_id: user.id, _detail: {} });
    toast.success(`${user.display_name} is now an administrator`);
    loadAll();
  }

  if (loading) return <AppLayout><p className="p-10 text-center text-sm text-muted-foreground">Checking permissions…</p></AppLayout>;

  if (!isPlatformAdmin) {
    return (
      <AppLayout>
        <div className="mx-3 rounded-3xl bg-card p-10 text-center soft-shadow sm:mx-0">
          <ShieldCheck className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 font-semibold">Restricted area</p>
          <p className="text-sm text-muted-foreground">This dashboard is only available to AdventNet platform administrators.</p>
        </div>
      </AppLayout>
    );
  }

  const pending = reqs.filter((r) => r.status === "pending");
  const term = q.trim().toLowerCase();

  return (
    <AppLayout>
      <div className="space-y-4 px-3 pb-8 sm:px-0">
        <div className="rounded-3xl grad-brand p-5 text-white soft-shadow">
          <p className="text-[11px] font-bold uppercase tracking-wide opacity-90">AdventNet administration</p>
          <h1 className="text-xl font-bold">Super Administrator Dashboard</h1>
          <p className="mt-1 text-sm opacity-90">
            {pending.length} pending official request{pending.length === 1 ? "" : "s"} · {orgs.filter((o) => o.is_official).length} verified organizations · {users.length} members
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${tab === t ? "grad-brand text-white soft-shadow" : "bg-muted text-muted-foreground"}`}>
              {t}{t === "Requests" && pending.length ? ` (${pending.length})` : ""}
            </button>
          ))}
        </div>

        {tab === "Requests" && (
          <div className="space-y-3">
            {reqs.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No official account requests yet.</p>}
            {reqs.map((r) => (
              <div key={r.id} className="space-y-1 rounded-3xl bg-card p-4 soft-shadow">
                <div className="flex items-center gap-2">
                  <p className="font-bold">{r.org_name}</p>
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    r.status === "approved" ? "bg-primary/10 text-primary"
                      : r.status === "pending" ? "bg-amber-500/15 text-amber-600"
                      : "bg-destructive/10 text-destructive"}`}>{r.status}</span>
                </div>
                <p className="text-xs uppercase text-muted-foreground">{kindLabel(r.org_kind)}</p>
                <p className="text-sm">{r.applicant_name} — {r.applicant_title}</p>
                <p className="text-xs text-muted-foreground">{r.applicant_email}{r.applicant_phone ? ` · ${r.applicant_phone}` : ""}</p>
                {r.location && <p className="text-xs text-muted-foreground">{r.location}</p>}
                {r.evidence_url && <a href={r.evidence_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary">Authorization evidence →</a>}
                {r.notes && <p className="text-xs">{r.notes}</p>}
                <div className="flex flex-wrap gap-2 pt-2">
                  {r.status !== "approved" && (
                    <Button size="sm" className="rounded-full grad-brand text-white" onClick={() => decide(r.id, "approved")}>Approve &amp; verify</Button>
                  )}
                  {r.status === "pending" && (
                    <Button size="sm" variant="outline" className="rounded-full" onClick={() => decide(r.id, "rejected")}>Reject</Button>
                  )}
                  {r.status === "approved" && (
                    <Button size="sm" variant="outline" className="rounded-full text-destructive" onClick={() => decide(r.id, "suspended")}>Suspend</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "Organizations" && (
          <div className="space-y-2">
            {orgs.map((o) => (
              <div key={o.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 soft-shadow">
                <Avatar name={o.name} seed={o.id} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-semibold">
                    {o.name} {o.is_official && <OfficialBadge />}
                  </p>
                  <p className="text-xs text-muted-foreground">{kindLabel(o.kind)} · {o.official_status}</p>
                </div>
                <Button size="sm" variant={o.is_official ? "outline" : "default"} className="rounded-full" onClick={() => setOfficial(o, !o.is_official)}>
                  {o.is_official ? "Suspend" : "Verify"}
                </Button>
              </div>
            ))}
          </div>
        )}

        {tab === "Members" && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-full bg-muted px-3 py-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" className="h-6 border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0" />
            </div>
            {users
              .filter((u) => !term || u.display_name.toLowerCase().includes(term) || u.username.toLowerCase().includes(term))
              .map((u) => (
                <div key={u.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 soft-shadow">
                  <Avatar src={u.avatar_url} name={u.display_name} seed={u.id} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{u.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">@{u.username} · joined {new Date(u.created_at).toLocaleDateString()}</p>
                  </div>
                  {isSuperAdmin && (
                    <Button size="sm" variant="ghost" className="rounded-full text-xs" onClick={() => grantAdmin(u)}>Make admin</Button>
                  )}
                </div>
              ))}
          </div>
        )}

        {tab === "Audit" && (
          <div className="space-y-2">
            {audit.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No administrative actions recorded yet.</p>}
            {audit.map((a) => (
              <div key={a.id} className="rounded-2xl bg-card p-3 text-sm soft-shadow">
                <p className="font-semibold">{a.action.replace(/_/g, " ")}</p>
                <p className="text-xs text-muted-foreground">
                  {a.entity_type ?? "system"} · {new Date(a.created_at).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
