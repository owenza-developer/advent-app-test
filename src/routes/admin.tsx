import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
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
      { title: "Administration Center — AdventNet" },
      { name: "description", content: "Private AdventNet administration center for moderation, users, content, analytics and verification." },
      { property: "og:title", content: "Administration Center — AdventNet" },
      { property: "og:description", content: "Private AdventNet administration center." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminDashboard,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const rpc = (fn: string, args: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

type Req = {
  id: string; org_name: string; org_kind: string; status: string; created_at: string;
  applicant_name: string; applicant_title: string; applicant_email: string; applicant_phone: string | null;
  location: string | null; evidence_url: string | null; notes: string | null; requester_id: string; org_id: string | null;
};
type OrgRow = { id: string; name: string; kind: string; slug: string; is_official: boolean; official_status: string; parent_id: string | null };
type UserRow = { id: string; display_name: string; username: string; avatar_url: string | null; created_at: string };
type Standing = { user_id: string; status: string; suspended_until: string | null; disabled_features: string[]; warnings_count: number; reason: string | null };
type Report = { id: string; reporter_id: string; entity_type: string; entity_id: string; reason: string; detail: string | null; status: string; created_at: string; target_user_id: string | null; admin_notes: string | null };
type Appeal = { id: string; user_id: string; message: string; status: string; decision: string | null; created_at: string };
type AuditRow = { id: string; actor_id: string | null; action: string; entity_type: string | null; entity_id: string | null; created_at: string; reason: string | null; previous_status: string | null; new_status: string | null };
type ContentRow = { id: string; type: string; author_id: string; text: string; created_at: string; removed: boolean };
type AdminRow = { id: string; user_id: string; role: string };

const TABS = ["Overview", "Reports", "Users", "Content", "Appeals", "Requests", "Organizations", "Admins", "Audit"] as const;
type Tab = (typeof TABS)[number];
const FEATURES = ["posting", "commenting", "messaging", "livestreaming"] as const;
const ADMIN_ROLES = ["admin", "moderation_admin", "user_admin", "content_admin", "org_admin", "event_admin", "support_admin", "moderator"];
const RANGES = [{ label: "24h", days: 1 }, { label: "7 days", days: 7 }, { label: "30 days", days: 30 }, { label: "1 year", days: 365 }];

const pill = (s: string) =>
  s === "active" || s === "resolved" || s === "approved" ? "bg-primary/10 text-primary"
    : s === "open" || s === "pending" || s === "investigating" || s === "restricted" ? "bg-amber-500/15 text-amber-600"
    : s === "dismissed" ? "bg-muted text-muted-foreground" : "bg-destructive/10 text-destructive";

function AdminDashboard() {
  const navigate = useNavigate();
  const [uid, setUid] = useState<string | null>(null);
  const { isPlatformAdmin, isSuperAdmin, loading, role } = usePlatformRole(uid);
  const [tab, setTab] = useState<Tab>("Overview");

  const [reqs, setReqs] = useState<Req[]>([]);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [standing, setStanding] = useState<Record<string, Standing>>({});
  const [reports, setReports] = useState<Report[]>([]);
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [content, setContent] = useState<ContentRow[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [range, setRange] = useState(30);
  const [q, setQ] = useState("");
  const [reportFilter, setReportFilter] = useState("open");
  const [selectedUser, setSelectedUser] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { navigate({ to: "/auth" }); return; }
      setUid(data.user.id);
    });
  }, [navigate]);

  const loadStats = useCallback(async () => {
    const to = new Date(); const from = new Date(Date.now() - range * 86400000);
    const { data, error } = await rpc("admin_stats", { _from: from.toISOString(), _to: to.toISOString() });
    if (!error) setStats((data ?? {}) as Record<string, number>);
  }, [range]);

  const loadAll = useCallback(async () => {
    const sb = supabase as any;
    const [r, o, u, a, m, rp, ap, ad, p, c, s] = await Promise.all([
      sb.from("official_account_requests").select("*").order("created_at", { ascending: false }),
      sb.from("organizations").select("id, name, kind, slug, is_official, official_status, parent_id").order("name"),
      sb.from("profiles").select("id, display_name, username, avatar_url, created_at").order("created_at", { ascending: false }).limit(500),
      sb.from("admin_audit_log").select("*").order("created_at", { ascending: false }).limit(200),
      sb.from("user_moderation").select("*"),
      sb.from("content_reports").select("*").order("created_at", { ascending: false }).limit(300),
      sb.from("moderation_appeals").select("*").order("created_at", { ascending: false }),
      sb.from("platform_admins").select("id, user_id, role"),
      sb.from("posts").select("id, author_id, content, is_reel, created_at, removed_at").order("created_at", { ascending: false }).limit(100),
      sb.from("post_comments").select("id, author_id, content, created_at, removed_at").order("created_at", { ascending: false }).limit(60),
      sb.from("stories").select("id, author_id, caption, created_at, removed_at").order("created_at", { ascending: false }).limit(40),
    ]);
    setReqs(r.data ?? []); setOrgs(o.data ?? []); setUsers(u.data ?? []); setAudit(a.data ?? []);
    setStanding(Object.fromEntries(((m.data ?? []) as Standing[]).map((x) => [x.user_id, x])));
    setReports(rp.data ?? []); setAppeals(ap.data ?? []); setAdmins(ad.data ?? []);
    setContent([
      ...(p.data ?? []).map((x: any) => ({ id: x.id, type: x.is_reel ? "reel" : "post", author_id: x.author_id, text: x.content ?? "", created_at: x.created_at, removed: !!x.removed_at })),
      ...(c.data ?? []).map((x: any) => ({ id: x.id, type: "comment", author_id: x.author_id, text: x.content ?? "", created_at: x.created_at, removed: !!x.removed_at })),
      ...(s.data ?? []).map((x: any) => ({ id: x.id, type: "story", author_id: x.author_id, text: x.caption ?? "(story)", created_at: x.created_at, removed: !!x.removed_at })),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at)));
  }, []);

  useEffect(() => { if (isPlatformAdmin) loadAll(); }, [isPlatformAdmin, loadAll]);
  useEffect(() => { if (isPlatformAdmin) loadStats(); }, [isPlatformAdmin, loadStats]);

  const userById = useMemo(() => Object.fromEntries(users.map((u) => [u.id, u])), [users]);
  const name = (id: string | null) => (id && userById[id] ? `@${userById[id].username}` : id ? id.slice(0, 8) : "—");

  async function moderateUser(userId: string, action: string, opts: { reportId?: string } = {}) {
    let days: number | null = null; let features: string[] | null = null;
    if (action === "suspend") {
      const d = window.prompt("Suspend for how many days? (leave empty for indefinite)", "7");
      if (d === null) return; days = d.trim() ? Number(d) : null;
    }
    if (action === "restrict") {
      const f = window.prompt(`Disable which features? (comma separated: ${FEATURES.join(", ")})`, "posting, commenting");
      if (f === null) return; features = f.split(",").map((x) => x.trim()).filter((x) => (FEATURES as readonly string[]).includes(x));
    }
    const reason = action === "restore" || action === "force_logout" ? window.prompt("Note (optional)") : window.prompt("Reason (shown to the member)");
    if (reason === null && action !== "restore" && action !== "force_logout") return;
    if (action === "ban" && !window.confirm("Permanently ban this account?")) return;
    const { error } = await rpc("admin_moderate_user", { _user: userId, _action: action, _reason: reason || null, _days: days, _features: features, _report: opts.reportId ?? null });
    if (error) return toast.error(error.message);
    toast.success(`Action applied: ${action.replace("_", " ")}`); loadAll();
  }

  async function moderateContent(type: string, id: string, action: "remove" | "restore", reportId?: string) {
    const reason = window.prompt(action === "remove" ? "Reason for removal" : "Note (optional)") ;
    if (reason === null && action === "remove") return;
    const { error } = await rpc("admin_moderate_content", { _type: type, _id: id, _action: action, _reason: reason || null, _report: reportId ?? null });
    if (error) return toast.error(error.message);
    toast.success(action === "remove" ? "Content removed" : "Content restored"); loadAll();
  }

  async function updateReport(id: string, status: string, askNote = true) {
    const note = askNote ? window.prompt("Internal note (optional)") : null;
    if (askNote && note === null) return;
    const { error } = await rpc("admin_update_report", { _report: id, _status: status, _note: note || null });
    if (error) return toast.error(error.message);
    toast.success(`Report ${status}`); loadAll();
  }

  async function decideAppeal(id: string, decision: string) {
    const note = window.prompt("Message to the member (optional)");
    if (note === null) return;
    const { error } = await rpc("admin_decide_appeal", { _appeal: id, _decision: decision, _note: note || null });
    if (error) return toast.error(error.message);
    toast.success(`Appeal ${decision}`); loadAll();
  }

  async function decide(id: string, decision: "approved" | "rejected" | "suspended") {
    const note = decision === "approved" ? null : window.prompt("Reason / note for the applicant (optional)") ?? null;
    const { error } = await rpc("decide_official_request", { _req: id, _decision: decision, _note: note });
    if (error) return toast.error(error.message);
    toast.success(`Request ${decision}`); loadAll();
  }

  async function setOfficial(org: OrgRow, official: boolean) {
    const { error } = await (supabase.from("organizations") as any)
      .update({ is_official: official, official_status: official ? "approved" : "suspended", verified_at: official ? new Date().toISOString() : null })
      .eq("id", org.id);
    if (error) return toast.error(error.message);
    await rpc("log_admin_action", { _action: official ? "org_verified" : "org_suspended", _entity_type: "organization", _entity_id: org.id, _detail: {} });
    toast.success(official ? "Organization verified" : "Official status suspended"); loadAll();
  }

  async function grantAdmin(userId: string) {
    if (!isSuperAdmin) return toast.error("Only the super administrator can add administrators");
    const r = window.prompt(`Role to grant (${ADMIN_ROLES.join(", ")})`, "moderation_admin");
    if (!r || !ADMIN_ROLES.includes(r.trim())) return;
    const { error } = await (supabase.from("platform_admins") as any).insert({ user_id: userId, role: r.trim() });
    if (error) return toast.error(error.message);
    await rpc("log_admin_action", { _action: "admin_granted", _entity_type: "user", _entity_id: userId, _detail: { role: r.trim() } });
    toast.success("Administrator role granted"); loadAll();
  }

  async function revokeAdmin(a: AdminRow) {
    if (!isSuperAdmin || a.role === "super_admin") return;
    if (!window.confirm(`Remove ${a.role} from ${name(a.user_id)}?`)) return;
    const { error } = await (supabase.from("platform_admins") as any).delete().eq("id", a.id);
    if (error) return toast.error(error.message);
    await rpc("log_admin_action", { _action: "admin_revoked", _entity_type: "user", _entity_id: a.user_id, _detail: { role: a.role } });
    toast.success("Role removed"); loadAll();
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

  const term = q.trim().toLowerCase();
  const openReports = reports.filter((r) => ["open", "investigating", "escalated"].includes(r.status));
  const pendingAppeals = appeals.filter((a) => a.status === "pending");
  const pendingReqs = reqs.filter((r) => r.status === "pending");
  const badge = (t: Tab) => t === "Reports" ? openReports.length : t === "Appeals" ? pendingAppeals.length : t === "Requests" ? pendingReqs.length : 0;
  const Chip = ({ s }: { s: string }) => <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${pill(s)}`}>{s}</span>;
  const Act = ({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) => (
    <Button size="sm" variant="outline" className={`h-7 rounded-full px-3 text-xs ${danger ? "text-destructive" : ""}`} onClick={onClick}>{children}</Button>
  );

  const userActions = (id: string, reportId?: string) => (
    <div className="flex flex-wrap gap-1.5 pt-2">
      <Act onClick={() => moderateUser(id, "warn", { reportId })}>Warn</Act>
      <Act onClick={() => moderateUser(id, "restrict", { reportId })}>Restrict features</Act>
      <Act onClick={() => moderateUser(id, "suspend", { reportId })} danger>Suspend</Act>
      <Act onClick={() => moderateUser(id, "ban", { reportId })} danger>Ban</Act>
      <Act onClick={() => moderateUser(id, "force_logout", { reportId })}>Force logout</Act>
      <Act onClick={() => moderateUser(id, "restore", { reportId })}>Restore</Act>
    </div>
  );

  const selected = selectedUser ? userById[selectedUser] : null;

  return (
    <AppLayout>
      <div className="space-y-4 px-3 pb-8 sm:px-0">
        <div className="rounded-3xl grad-brand p-5 text-white soft-shadow">
          <p className="text-[11px] font-bold uppercase tracking-wide opacity-90">AdventNet administration · {role?.replace("_", " ")}</p>
          <h1 className="text-xl font-bold">Administration Center</h1>
          <p className="mt-1 text-sm opacity-90">
            {openReports.length} open reports · {pendingAppeals.length} appeals · {pendingReqs.length} official requests
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${tab === t ? "grad-brand text-white soft-shadow" : "bg-muted text-muted-foreground"}`}>
              {t}{badge(t) ? ` (${badge(t)})` : ""}
            </button>
          ))}
        </div>

        {tab === "Overview" && (
          <div className="space-y-3">
            <div className="flex gap-2">
              {RANGES.map((r) => (
                <button key={r.days} onClick={() => setRange(r.days)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${range === r.days ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{r.label}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ["Total users", "users"], ["New registrations", "registrations"], ["Active users", "active_users"],
                ["Posts", "posts"], ["Reels", "reels"], ["Stories", "stories"], ["Comments", "comments"],
                ["Reactions", "reactions"], ["Saves", "saves"], ["Follows", "follows"], ["Messages", "messages"],
                ["Events", "events"], ["Livestreams", "livestreams"], ["Groups", "groups"], ["Organizations", "organizations"],
                ["Reports", "reports"], ["Open reports", "open_reports"], ["Suspended / banned", "suspended"],
              ].map(([label, k]) => (
                <div key={k} className="rounded-2xl bg-card p-3 soft-shadow">
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
                  <p className="text-2xl font-bold">{stats[k] ?? 0}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Totals for users, groups and organizations are all-time; other figures cover the selected period. Shares happen outside the app and are not counted.</p>
          </div>
        )}

        {tab === "Reports" && (
          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto">
              {["open", "investigating", "escalated", "resolved", "dismissed", "all"].map((s) => (
                <button key={s} onClick={() => setReportFilter(s)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold capitalize ${reportFilter === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{s}</button>
              ))}
            </div>
            {reports.filter((r) => reportFilter === "all" || r.status === reportFilter).map((r) => (
              <div key={r.id} className="space-y-1 rounded-3xl bg-card p-4 soft-shadow">
                <div className="flex items-center gap-2">
                  <p className="font-bold capitalize">{r.entity_type} · {r.reason}</p>
                  <span className="ml-auto"><Chip s={r.status} /></span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Reported by {name(r.reporter_id)} · against {name(r.target_user_id)} · {new Date(r.created_at).toLocaleString()}
                </p>
                {r.detail && <p className="text-sm">{r.detail}</p>}
                {["post", "reel", "video"].includes(r.entity_type) && (
                  <Link to="/" className="text-xs font-semibold text-primary">Content id {r.entity_id.slice(0, 8)}</Link>
                )}
                {r.admin_notes && <pre className="whitespace-pre-wrap rounded-xl bg-muted/60 p-2 text-xs">{r.admin_notes}</pre>}
                <div className="flex flex-wrap gap-1.5 pt-2">
                  <Act onClick={() => updateReport(r.id, "investigating")}>Investigate / note</Act>
                  {["post", "reel", "video", "comment", "story", "livestream"].includes(r.entity_type) && (
                    <>
                      <Act onClick={() => moderateContent(r.entity_type, r.entity_id, "remove", r.id)} danger>Remove content</Act>
                      <Act onClick={() => moderateContent(r.entity_type, r.entity_id, "restore", r.id)}>Restore content</Act>
                    </>
                  )}
                  <Act onClick={() => updateReport(r.id, "escalated")}>Escalate</Act>
                  <Act onClick={() => updateReport(r.id, "resolved")}>Resolve</Act>
                  <Act onClick={() => updateReport(r.id, "dismissed")}>Dismiss</Act>
                </div>
                {r.target_user_id && userActions(r.target_user_id, r.id)}
              </div>
            ))}
            {!reports.length && <p className="py-8 text-center text-sm text-muted-foreground">No reports yet. Members can report posts from the ··· menu.</p>}
          </div>
        )}

        {tab === "Users" && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-full bg-muted px-3 py-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members by name or username" className="h-6 border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0" />
            </div>
            {selected && (
              <div className="space-y-2 rounded-3xl bg-card p-4 soft-shadow">
                <div className="flex items-center gap-3">
                  <Avatar src={selected.avatar_url} name={selected.display_name} seed={selected.id} size="md" />
                  <div className="flex-1">
                    <p className="font-bold">{selected.display_name}</p>
                    <p className="text-xs text-muted-foreground">@{selected.username} · joined {new Date(selected.created_at).toLocaleDateString()}</p>
                  </div>
                  <Chip s={standing[selected.id]?.status ?? "active"} />
                </div>
                <p className="text-xs">Warnings: {standing[selected.id]?.warnings_count ?? 0}
                  {standing[selected.id]?.disabled_features?.length ? ` · Disabled: ${standing[selected.id].disabled_features.join(", ")}` : ""}
                  {standing[selected.id]?.suspended_until ? ` · Until ${new Date(standing[selected.id].suspended_until!).toLocaleDateString()}` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  Reports against: {reports.filter((r) => r.target_user_id === selected.id).length} ·
                  Posts: {content.filter((c) => c.author_id === selected.id && c.type !== "comment").length}
                </p>
                <div className="space-y-1">
                  {audit.filter((a) => a.entity_id === selected.id).slice(0, 8).map((a) => (
                    <p key={a.id} className="text-xs text-muted-foreground">• {a.action.replace(/_/g, " ")} {a.reason ? `— ${a.reason}` : ""} ({new Date(a.created_at).toLocaleDateString()})</p>
                  ))}
                </div>
                <Link to="/u/$username" params={{ username: selected.username }} className="text-xs font-semibold text-primary">Open profile →</Link>
                {userActions(selected.id)}
                {isSuperAdmin && <Act onClick={() => grantAdmin(selected.id)}>Grant admin role</Act>}
              </div>
            )}
            {users
              .filter((u) => !term || u.display_name.toLowerCase().includes(term) || u.username.toLowerCase().includes(term))
              .map((u) => (
                <button key={u.id} onClick={() => setSelectedUser(u.id)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left soft-shadow">
                  <Avatar src={u.avatar_url} name={u.display_name} seed={u.id} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{u.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">@{u.username}</p>
                  </div>
                  <Chip s={standing[u.id]?.status ?? "active"} />
                </button>
              ))}
          </div>
        )}

        {tab === "Content" && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-full bg-muted px-3 py-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts, reels, comments, stories" className="h-6 border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0" />
            </div>
            {content.filter((c) => !term || c.text.toLowerCase().includes(term) || name(c.author_id).toLowerCase().includes(term)).map((c) => (
              <div key={`${c.type}-${c.id}`} className="rounded-2xl bg-card p-3 soft-shadow">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-bold uppercase">{c.type}</span> · {name(c.author_id)} · {new Date(c.created_at).toLocaleString()}
                  <span className="ml-auto"><Chip s={c.removed ? "removed" : "active"} /></span>
                </div>
                <p className="mt-1 line-clamp-3 text-sm">{c.text || "(media only)"}</p>
                <div className="flex gap-1.5 pt-2">
                  {c.removed
                    ? <Act onClick={() => moderateContent(c.type, c.id, "restore")}>Restore</Act>
                    : <Act onClick={() => moderateContent(c.type, c.id, "remove")} danger>Remove</Act>}
                  <Act onClick={() => { setSelectedUser(c.author_id); setTab("Users"); }}>View author</Act>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "Appeals" && (
          <div className="space-y-3">
            {!appeals.length && <p className="py-8 text-center text-sm text-muted-foreground">No appeals.</p>}
            {appeals.map((a) => (
              <div key={a.id} className="space-y-1 rounded-3xl bg-card p-4 soft-shadow">
                <div className="flex items-center gap-2">
                  <p className="font-bold">{name(a.user_id)}</p>
                  <span className="text-xs text-muted-foreground">current: {standing[a.user_id]?.status ?? "active"}</span>
                  <span className="ml-auto"><Chip s={a.decision ?? a.status} /></span>
                </div>
                <p className="text-sm">{a.message}</p>
                {a.status === "pending" && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    <Act onClick={() => decideAppeal(a.id, "maintained")}>Maintain</Act>
                    <Act onClick={() => decideAppeal(a.id, "reduced")}>Reduce</Act>
                    <Act onClick={() => decideAppeal(a.id, "reversed")}>Reverse</Act>
                    <Act onClick={() => decideAppeal(a.id, "confirmed")} danger>Confirm</Act>
                  </div>
                )}
              </div>
            ))}
            <p className="pt-2 text-xs font-semibold uppercase text-muted-foreground">Enforcement history</p>
            {audit.filter((a) => a.entity_type === "user").map((a) => (
              <p key={a.id} className="text-xs">• {a.action.replace(/_/g, " ")} on {name(a.entity_id)} by {name(a.actor_id)} — {a.previous_status ?? "?"} → {a.new_status ?? "?"} {a.reason ? `(${a.reason})` : ""}</p>
            ))}
          </div>
        )}

        {tab === "Requests" && (
          <div className="space-y-3">
            {reqs.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No official account requests yet.</p>}
            {reqs.map((r) => (
              <div key={r.id} className="space-y-1 rounded-3xl bg-card p-4 soft-shadow">
                <div className="flex items-center gap-2">
                  <p className="font-bold">{r.org_name}</p>
                  <span className="ml-auto"><Chip s={r.status} /></span>
                </div>
                <p className="text-xs uppercase text-muted-foreground">{kindLabel(r.org_kind)}</p>
                <p className="text-sm">{r.applicant_name} — {r.applicant_title}</p>
                <p className="text-xs text-muted-foreground">{r.applicant_email}{r.applicant_phone ? ` · ${r.applicant_phone}` : ""}</p>
                {r.location && <p className="text-xs text-muted-foreground">{r.location}</p>}
                {r.evidence_url && <a href={r.evidence_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary">Authorization evidence →</a>}
                {r.notes && <p className="text-xs">{r.notes}</p>}
                <div className="flex flex-wrap gap-2 pt-2">
                  {r.status !== "approved" && <Button size="sm" className="rounded-full grad-brand text-white" onClick={() => decide(r.id, "approved")}>Approve &amp; verify</Button>}
                  {r.status === "pending" && <Button size="sm" variant="outline" className="rounded-full" onClick={() => decide(r.id, "rejected")}>Reject</Button>}
                  {r.status === "approved" && <Button size="sm" variant="outline" className="rounded-full text-destructive" onClick={() => decide(r.id, "suspended")}>Suspend</Button>}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "Organizations" && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Conference → Station → District → Church → Department. Names are stored in capitals and duplicates are blocked automatically.</p>
            {orgs.map((o) => (
              <div key={o.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 soft-shadow">
                <Avatar name={o.name} seed={o.id} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-semibold">{o.name} {o.is_official && <OfficialBadge />}</p>
                  <p className="text-xs text-muted-foreground">
                    {kindLabel(o.kind)} · {o.official_status}{o.parent_id ? ` · under ${orgs.find((x) => x.id === o.parent_id)?.name ?? "—"}` : ""}
                  </p>
                </div>
                <Button size="sm" variant={o.is_official ? "outline" : "default"} className="rounded-full" onClick={() => setOfficial(o, !o.is_official)}>
                  {o.is_official ? "Suspend" : "Verify"}
                </Button>
              </div>
            ))}
            {!orgs.length && <p className="py-8 text-center text-sm text-muted-foreground">No organizations yet.</p>}
          </div>
        )}

        {tab === "Admins" && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Roles: Super Admin (everything), Admin (everything except managing admins), Moderation Admin (reports, appeals, content), User Admin (accounts),
              Content Admin (posts, reels, stories, livestreams), Organization Admin, Event Admin, Support Admin. Grant roles from a member's page in the Users tab.
            </p>
            {admins.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 soft-shadow">
                <p className="flex-1 text-sm font-semibold">{name(a.user_id)}</p>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">{a.role.replace("_", " ")}</span>
                {isSuperAdmin && a.role !== "super_admin" && <Act onClick={() => revokeAdmin(a)} danger>Remove</Act>}
              </div>
            ))}
          </div>
        )}

        {tab === "Audit" && (
          <div className="space-y-2">
            {audit.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No administrative actions recorded yet.</p>}
            {audit.map((a) => (
              <div key={a.id} className="rounded-2xl bg-card p-3 text-sm soft-shadow">
                <p className="font-semibold capitalize">{a.action.replace(/_/g, " ")}</p>
                <p className="text-xs text-muted-foreground">
                  By {name(a.actor_id)} · {a.entity_type ?? "system"} {a.entity_type === "user" ? name(a.entity_id) : a.entity_id?.slice(0, 8)} · {new Date(a.created_at).toLocaleString()}
                </p>
                {(a.previous_status || a.new_status) && <p className="text-xs">{a.previous_status ?? "—"} → {a.new_status ?? "—"}</p>}
                {a.reason && <p className="text-xs">Reason: {a.reason}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
