import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { toast } from "sonner";

export const Route = createFileRoute("/organizations")({
  head: () => ({ meta: [{ title: "Organizations — AdventNet" }] }),
  component: OrgIndex,
});

type Org = { id: string; kind: string; name: string; slug: string; description: string | null; avatar_url: string | null };

function slugify(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 50) || "org-" + Math.random().toString(36).slice(2, 6); }

function OrgIndex() {
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [kind, setKind] = useState("organization");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      load();
    })();
  }, [navigate]);

  async function load() {
    const { data } = await supabase.from("organizations").select("id, kind, name, slug, description, avatar_url").order("created_at", { ascending: false }).limit(100);
    setOrgs((data ?? []) as Org[]);
  }

  async function create() {
    if (!name.trim()) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("create_organization", { _kind: kind, _name: name.trim(), _slug: slugify(name), _description: desc || null, _privacy: "public" });
    if (error) return toast.error(error.message);
    void data;
    toast.success("Organization created");
    setName(""); setDesc(""); setCreating(false);
    load();
  }

  if (!me) return <AppLayout><p className="text-sm text-muted-foreground">Loading…</p></AppLayout>;

  return (
    <AppLayout>
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Organizations</h1>
        <Button size="sm" onClick={() => setCreating((v) => !v)}><Plus className="mr-1 h-4 w-4" />New</Button>
      </div>
      {creating && (
        <Card className="mb-3 space-y-3 p-4">
          <div><Label>Type</Label>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="church">Church</SelectItem>
                <SelectItem value="department">Department</SelectItem>
                <SelectItem value="district">District</SelectItem>
                <SelectItem value="conference">Conference</SelectItem>
                <SelectItem value="organization">Organization / Ministry</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>Description</Label><Textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
          <Button onClick={create}>Create</Button>
        </Card>
      )}
      <div className="space-y-2">
        {orgs.map((o) => (
          <Link key={o.id} to="/org/$slug" params={{ slug: o.slug }}>
            <Card className="flex items-center gap-3 p-3 hover:bg-accent">
              <Avatar src={o.avatar_url} name={o.name} seed={o.id} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{o.name}</p>
                <p className="text-xs uppercase text-muted-foreground">{o.kind}</p>
                {o.description && <p className="truncate text-xs text-muted-foreground">{o.description}</p>}
              </div>
            </Card>
          </Link>
        ))}
        {orgs.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No organizations yet. Create the first one.
          </div>
        )}
      </div>
    </AppLayout>
  );
}
