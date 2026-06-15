import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Camera } from "lucide-react";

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
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [depts, setDepts] = useState<Array<{ id: string; name: string }>>([]);
  const [counts, setCounts] = useState({ posts: 0, followers: 0, following: 0 });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { navigate({ to: "/auth" }); return; }
      setUserId(data.user.id);
      setEmail(data.user.email ?? "");
      const { data: p } = await supabase.from("profiles").select("display_name, bio, avatar_url").eq("id", data.user.id).maybeSingle();
      setDisplayName(p?.display_name ?? "");
      setBio(p?.bio ?? "");
      setAvatarUrl(p?.avatar_url ?? null);
      const { data: m } = await supabase.from("user_memberships")
        .select("conference:conferences(name), station:stations(name), district:districts(name), church:churches(name)")
        .eq("user_id", data.user.id).maybeSingle();
      setMembership(m as never);
      const { data: ud } = await supabase.from("user_departments").select("departments(id, name)").eq("user_id", data.user.id);
      setDepts((ud ?? []).map((r) => r.departments as unknown as { id: string; name: string }).filter(Boolean));

      const [postsRes, followersRes, followingRes] = await Promise.all([
        supabase.from("posts").select("id", { count: "exact", head: true }).eq("author_id", data.user.id),
        supabase.from("follows").select("id", { count: "exact", head: true }).eq("target_type", "user").eq("target_id", data.user.id),
        supabase.from("follows").select("id", { count: "exact", head: true }).eq("follower_id", data.user.id),
      ]);
      setCounts({ posts: postsRes.count ?? 0, followers: followersRes.count ?? 0, following: followingRes.count ?? 0 });
    })();
  }, [navigate]);

  async function uploadAvatar(file: File) {
    if (!userId) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: signed } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60 * 24 * 365);
      const url = signed?.signedUrl ?? null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("profiles") as any).update({ avatar_url: url }).eq("id", userId);
      if (error) throw error;
      setAvatarUrl(url);
      toast.success("Photo updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!userId) return;
    setBusy(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("profiles") as any).update({ display_name: displayName, bio }).eq("id", userId);
    setBusy(false);
    if (error) toast.error(error.message); else toast.success("Profile updated");
  }

  const initial = (displayName || "?").charAt(0).toUpperCase();

  return (
    <AppLayout>
      <div className="space-y-3">
        <Card className="p-4">
          <div className="flex items-center gap-4">
            <label className="relative cursor-pointer">
              <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-full bg-primary/15 text-2xl font-semibold text-primary">
                {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : initial}
              </div>
              <div className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground shadow">
                <Camera className="h-3.5 w-3.5" />
              </div>
              <input type="file" accept="image/*" className="hidden" disabled={uploading}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); }} />
            </label>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{displayName || "Member"}</p>
              <p className="truncate text-sm text-muted-foreground">{email}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-center">
            <div><p className="text-lg font-semibold">{counts.posts}</p><p className="text-xs text-muted-foreground">Posts</p></div>
            <div><p className="text-lg font-semibold">{counts.followers}</p><p className="text-xs text-muted-foreground">Followers</p></div>
            <div><p className="text-lg font-semibold">{counts.following}</p><p className="text-xs text-muted-foreground">Following</p></div>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-lg font-semibold">Edit profile</h2>
          <div className="space-y-3">
            <div>
              <Label htmlFor="dn">Display name</Label>
              <Input id="dn" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="bio">Bio</Label>
              <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} placeholder="A short note about you and your walk…" />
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
              {depts.map((d) => (
                <Link key={d.id} to="/d/$id" params={{ id: d.id }} className="rounded-full bg-accent px-3 py-1 text-xs hover:bg-primary/10">
                  {d.name}
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AppLayout>
  );
}
