import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Avatar } from "@/components/Avatar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Camera } from "lucide-react";
import { CountrySelect, CountryFlag } from "@/components/CountrySelect";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — AdventNet" },
      { name: "description", content: "Your AdventNet profile: photo, bio, church family and departments." },
      { property: "og:title", content: "Your profile — AdventNet" },
      { property: "og:description", content: "Your AdventNet profile, church family and departments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

type Membership = {
  conference?: { id: string; name: string } | null;
  church?: { id: string; name: string } | null;
};

function ProfilePage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [depts, setDepts] = useState<Array<{ id: string; name: string }>>([]);
  const [counts, setCounts] = useState({ posts: 0, followers: 0, following: 0 });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [country, setCountry] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { navigate({ to: "/auth" }); return; }
      setUserId(data.user.id);
      const { data: p } = await supabase.from("profiles").select("display_name, username, bio, avatar_url, country_code").eq("id", data.user.id).maybeSingle();
      setDisplayName(p?.display_name ?? "");
      setUsername(p?.username ?? "");
      setBio(p?.bio ?? "");
      setAvatarUrl(p?.avatar_url ?? null);
      setCountry(p?.country_code ?? null);
      const { data: m } = await supabase.from("user_memberships")
        .select("conference:conferences(id, name), church:churches(id, name)")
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
    const { error } = await (supabase.from("profiles") as any).update({ display_name: displayName, bio, country_code: country }).eq("id", userId);
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Profile updated"); setEditing(false); }
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-lg space-y-5 pt-2">
        {/* Instagram-style summary */}
        <div className="flex items-center gap-6 px-1">
          <label className="relative cursor-pointer">
            <Avatar src={avatarUrl} name={displayName} seed={userId ?? "me"} size="xl" />
            <span className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full grad-brand text-white soft-shadow">
              <Camera className="h-3.5 w-3.5" />
            </span>
            <input type="file" accept="image/*" className="hidden" disabled={uploading}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); }} />
          </label>
          <div className="grid flex-1 grid-cols-3 text-center">
            <div><p className="text-lg font-semibold">{counts.posts}</p><p className="text-xs text-muted-foreground">Posts</p></div>
            <div><p className="text-lg font-semibold">{counts.followers}</p><p className="text-xs text-muted-foreground">Followers</p></div>
            <div><p className="text-lg font-semibold">{counts.following}</p><p className="text-xs text-muted-foreground">Following</p></div>
          </div>
        </div>

        <div className="px-1">
          <p className="flex items-center gap-1.5 text-[15px] font-semibold">
            {displayName || "Member"} <CountryFlag code={country} className="text-base" />
          </p>
          {username && <p className="text-sm text-muted-foreground">@{username}</p>}
          {bio && <p className="mt-1 whitespace-pre-wrap text-sm">{bio}</p>}

          {(membership?.church || membership?.conference || depts.length > 0) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {membership?.church && (
                <Link to="/churches/$id" params={{ id: membership.church.id }} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                  {membership.church.name}
                </Link>
              )}
              {membership?.conference && (
                <Link to="/conferences/$id" params={{ id: membership.conference.id }} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                  {membership.conference.name}
                </Link>
              )}
              {depts.map((d) => (
                <Link key={d.id} to="/d/$id" params={{ id: d.id }} className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
                  {d.name}
                </Link>
              ))}
            </div>
          )}

          <Button
            variant="secondary"
            className="mt-4 h-9 w-full rounded-xl border-0 text-sm font-semibold"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? "Close" : "Edit profile"}
          </Button>
          <Button asChild variant="ghost" className="mt-2 w-full text-primary">
            <Link to="/plus">Explore AdventNet Plus</Link>
          </Button>
        </div>

        {editing && (
          <div className="space-y-3 rounded-2xl bg-card p-4 soft-shadow">
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Display name"
              className="h-11 rounded-xl border-0 bg-muted/70 shadow-none" />
            <Textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} placeholder="A short note about you and your walk…"
              className="rounded-xl border-0 bg-muted/70 shadow-none" />
            <CountrySelect value={country} onChange={setCountry} />
            <Button onClick={save} disabled={busy} className="h-10 w-full rounded-xl grad-brand border-0 text-white">
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
