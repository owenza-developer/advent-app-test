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
import { Plus, Lock, Globe2 } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { toast } from "sonner";

export const Route = createFileRoute("/groups")({
  head: () => ({ meta: [{ title: "Groups — AdventNet" }] }),
  component: GroupsPage,
});

type Group = { id: string; name: string; slug: string; description: string | null; privacy: "public" | "private"; avatar_url: string | null };

function slugify(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40) || "group-" + Math.random().toString(36).slice(2, 6); }

function GroupsPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [privacy, setPrivacy] = useState<"public" | "private">("public");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      setMe(u.user.id);
      load();
    })();
  }, [navigate]);

  async function load() {
    const { data } = await supabase.from("groups").select("id, name, slug, description, privacy, avatar_url").order("created_at", { ascending: false });
    setGroups((data ?? []) as Group[]);
  }

  async function create() {
    if (!name.trim()) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("create_group", { _name: name.trim(), _slug: slugify(name), _description: desc || null, _privacy: privacy });
    if (error) return toast.error(error.message);
    toast.success("Group created");
    setName(""); setDesc(""); setCreating(false);
    void data; load();
  }

  if (!me) return <AppLayout><p className="text-sm text-muted-foreground">Loading…</p></AppLayout>;

  return (
    <AppLayout>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Groups</h1>
          <Button size="sm" onClick={() => setCreating((v) => !v)}><Plus className="mr-1 h-4 w-4" /> New</Button>
        </div>

        {creating && (
          <Card className="space-y-3 p-4">
            <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><Label>Description</Label><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} /></div>
            <div>
              <Label>Privacy</Label>
              <Select value={privacy} onValueChange={(v) => setPrivacy(v as "public" | "private")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">🌍 Public — anyone can view and join</SelectItem>
                  <SelectItem value="private">🔒 Private — invite only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={create}>Create group</Button>
          </Card>
        )}

        {groups.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No groups yet. Create the first one!
          </div>
        )}
        {groups.map((g) => (
          <Link key={g.id} to="/g/$slug" params={{ slug: g.slug }}>
            <Card className="flex items-center gap-3 p-4 hover:bg-accent">
              <Avatar src={g.avatar_url} name={g.name} seed={g.id} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold">{g.name}</p>
                  {g.privacy === "private" ? <Lock className="h-3 w-3 shrink-0" /> : <Globe2 className="h-3 w-3 shrink-0" />}
                </div>
                {g.description && <p className="truncate text-sm text-muted-foreground">{g.description}</p>}
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </AppLayout>
  );
}
