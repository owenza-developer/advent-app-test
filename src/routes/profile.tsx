import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — Advent" }] }),
  component: ProfilePage,
});

type Membership = {
  conference?: { name: string } | null;
  station?: { name: string } | null;
  district?: { name: string } | null;
  church?: { name: string } | null;
};

function ProfilePage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [membership, setMembership] = useState<Membership | null>(null);
  const [depts, setDepts] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { navigate({ to: "/auth" }); return; }
      setUserId(data.user.id);
      const { data: p } = await supabase.from("profiles").select("display_name, bio").eq("id", data.user.id).maybeSingle();
      setDisplayName(p?.display_name ?? "");
      setBio(p?.bio ?? "");
      const { data: m } = await supabase.from("user_memberships")
        .select("conference:conferences(name), station:stations(name), district:districts(name), church:churches(name)")
        .eq("user_id", data.user.id).maybeSingle();
      setMembership(m as never);
      const { data: ud } = await supabase.from("user_departments").select("departments(name)").eq("user_id", data.user.id);
      setDepts((ud ?? []).map((r) => (r.departments as unknown as { name: string }).name));
    })();
  }, [navigate]);

  async function save() {
    if (!userId) return;
    setBusy(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("profiles") as any).update({ display_name: displayName, bio }).eq("id", userId);
    setBusy(false);
    if (error) toast.error(error.message); else toast.success("Profile updated");
  }

  return (
    <AppLayout>
      <div className="space-y-3">
        <Card className="p-4">
          <h2 className="mb-3 text-lg font-semibold">Your profile</h2>
          <div className="space-y-3">
            <div>
              <Label htmlFor="dn">Display name</Label>
              <Input id="dn" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="bio">Bio</Label>
              <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} />
            </div>
            <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 text-lg font-semibold">Church family</h2>
          <dl className="grid grid-cols-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Conference</dt><dd className="col-span-2">{membership?.conference?.name ?? "—"}</dd>
            <dt className="text-muted-foreground">Station</dt><dd className="col-span-2">{membership?.station?.name ?? "—"}</dd>
            <dt className="text-muted-foreground">District</dt><dd className="col-span-2">{membership?.district?.name ?? "—"}</dd>
            <dt className="text-muted-foreground">Church</dt><dd className="col-span-2 font-medium">{membership?.church?.name ?? "—"}</dd>
          </dl>
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 text-lg font-semibold">Departments</h2>
          {depts.length === 0 ? (
            <p className="text-sm text-muted-foreground">You haven't joined any departments yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {depts.map((d) => <span key={d} className="rounded-full bg-accent px-3 py-1 text-xs">{d}</span>)}
            </div>
          )}
        </Card>
      </div>
    </AppLayout>
  );
}
