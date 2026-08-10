import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ORG_KINDS, kindLabel } from "@/lib/official";
import { OfficialBadge } from "@/components/OfficialBadge";
import { ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/official")({
  head: () => ({
    meta: [
      { title: "Official account request — AdventNet" },
      { name: "description", content: "Apply for a verified official AdventNet account for your church, district, station, conference, union, division or department." },
      { property: "og:title", content: "Official account request — AdventNet" },
      { property: "og:description", content: "Verified institutional accounts for recognized Adventist organizations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OfficialRequestPage,
});

type OrgLite = { id: string; name: string; kind: string; slug: string; is_official: boolean };
type Req = {
  id: string; org_name: string; org_kind: string; status: string;
  review_note: string | null; created_at: string; org_id: string | null;
};

function OfficialRequestPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [orgs, setOrgs] = useState<OrgLite[]>([]);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [saving, setSaving] = useState(false);

  const [kind, setKind] = useState<string>("church");
  const [orgId, setOrgId] = useState<string>("");
  const [orgName, setOrgName] = useState("");
  const [parentId, setParentId] = useState<string>("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [evidence, setEvidence] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      const { data: p } = await supabase.from("profiles").select("display_name").eq("id", u.user.id).maybeSingle();
      setName(p?.display_name ?? "");
      setEmail(u.user.email ?? "");
      const { data: o } = await supabase.from("organizations").select("id, name, kind, slug, is_official").order("name");
      setOrgs((o ?? []) as unknown as OrgLite[]);
      await loadReqs(u.user.id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  async function loadReqs(uid: string) {
    const { data } = await supabase
      .from("official_account_requests")
      .select("id, org_name, org_kind, status, review_note, created_at, org_id")
      .eq("requester_id", uid)
      .order("created_at", { ascending: false });
    setReqs((data ?? []) as unknown as Req[]);
  }

  const sameKind = useMemo(() => orgs.filter((o) => o.kind === kind), [orgs, kind]);

  async function submit() {
    if (!me) return;
    const finalName = orgId ? (orgs.find((o) => o.id === orgId)?.name ?? "") : orgName.trim();
    if (!finalName) return toast.error("Choose or type the organization name");
    if (!title.trim()) return toast.error("State your official position");
    if (!email.trim()) return toast.error("An official contact email is required");
    setSaving(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("official_account_requests") as any).insert({
        requester_id: me,
        org_id: orgId || null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        org_kind: kind as any,
        org_name: finalName.toUpperCase(),
        parent_id: parentId || null,
        applicant_name: name.trim(),
        applicant_title: title.trim(),
        applicant_email: email.trim(),
        applicant_phone: phone.trim() || null,
        location: location.trim() || null,
        evidence_url: evidence.trim() || null,
        notes: notes.trim() || null,
        status: "pending",
      });
      if (error) throw error;
      toast.success("Request submitted for verification");
      setOrgName(""); setEvidence(""); setNotes("");
      await loadReqs(me);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit request");
    } finally { setSaving(false); }
  }

  return (
    <AppLayout>
      <div className="space-y-4 px-3 pb-8 sm:px-0">
        <div className="rounded-3xl bg-card p-5 soft-shadow">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-bold tracking-tight">Official account request</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Official accounts represent the organization itself, not the person managing it. Every request is reviewed and
            verified personally by the AdventNet super administrator before an account becomes official.
          </p>
        </div>

        <div className="space-y-3 rounded-3xl bg-card p-4 soft-shadow">
          <label className="block text-xs font-semibold text-muted-foreground">Organizational level
            <select value={kind} onChange={(e) => { setKind(e.target.value); setOrgId(""); }} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none">
              {ORG_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>

          <label className="block text-xs font-semibold text-muted-foreground">Existing entity on AdventNet (optional)
            <select value={orgId} onChange={(e) => setOrgId(e.target.value)} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none">
              <option value="">— Create a new one —</option>
              {sameKind.map((o) => <option key={o.id} value={o.id}>{o.name}{o.is_official ? " (already official)" : ""}</option>)}
            </select>
          </label>

          {!orgId && (
            <Input value={orgName} onChange={(e) => setOrgName(e.target.value.toUpperCase())} placeholder="Organization name e.g. CENTRAL KENYA CONFERENCE" className="rounded-xl" />
          )}

          <label className="block text-xs font-semibold text-muted-foreground">Belongs to (parent body)
            <select value={parentId} onChange={(e) => setParentId(e.target.value)} className="mt-1 w-full rounded-xl bg-muted px-3 py-2 text-sm outline-none">
              <option value="">— None / top level —</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name} · {kindLabel(o.kind)}</option>)}
            </select>
          </label>

          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" className="rounded-xl" />
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Your official position e.g. Communication Director" className="rounded-xl" />
          <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Official email address" className="rounded-xl" />
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Official phone (optional)" className="rounded-xl" />
          <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location / address" className="rounded-xl" />
          <Input value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Link to authorization letter or official website" className="rounded-xl" />
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Anything else the administrator should know" className="rounded-xl" />

          <Button onClick={submit} disabled={saving} className="w-full rounded-full grad-brand text-white">
            {saving ? "Submitting…" : "Submit for verification"}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            Falsely representing an organization you are not authorized to represent will lead to permanent suspension.
          </p>
        </div>

        {reqs.length > 0 && (
          <div className="space-y-2 rounded-3xl bg-card p-4 soft-shadow">
            <p className="text-sm font-bold">My requests</p>
            {reqs.map((r) => (
              <div key={r.id} className="rounded-2xl bg-muted/60 p-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{r.org_name}</span>
                  {r.status === "approved" && <OfficialBadge />}
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    r.status === "approved" ? "bg-primary/10 text-primary"
                      : r.status === "pending" ? "bg-amber-500/15 text-amber-600"
                      : "bg-destructive/10 text-destructive"
                  }`}>{r.status}</span>
                </div>
                <p className="text-xs text-muted-foreground">{kindLabel(r.org_kind)} · {new Date(r.created_at).toLocaleDateString()}</p>
                {r.review_note && <p className="mt-1 text-xs">Note: {r.review_note}</p>}
              </div>
            ))}
            <Link to="/organizations" className="block pt-1 text-xs font-semibold text-primary">Browse organizations →</Link>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
