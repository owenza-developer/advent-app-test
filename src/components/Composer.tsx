import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ImagePlus, Video, X, Film } from "lucide-react";
import { useManagedOrgs } from "@/lib/official";

type Scope = "public" | "church" | "department";
type Dept = { id: string; name: string };

export function Composer({ userId, churchId, onPosted, reelMode = false, groupId = null, initialScope, initialDepartmentId = null }: {
  userId: string; churchId: string | null; onPosted: () => void; reelMode?: boolean; groupId?: string | null; initialScope?: Scope; initialDepartmentId?: string | null;
}) {
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKind, setFileKind] = useState<"image" | "video" | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>(groupId ? "public" : (initialScope ?? "public"));
  const [departmentId, setDepartmentId] = useState<string | null>(initialDepartmentId);
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [isReel, setIsReel] = useState(reelMode);
  const [busy, setBusy] = useState(false);
  const managedOrgs = useManagedOrgs(userId);
  const [asOrg, setAsOrg] = useState<string>("me");


  useEffect(() => {
    supabase.from("user_departments").select("department_id, departments(id, name)").eq("user_id", userId)
      .then(({ data }) => {
        const list = (data ?? []).map((r) => r.departments as unknown as Dept).filter(Boolean);
        setDepartments(list);
        if (!initialDepartmentId && list[0]) setDepartmentId(list[0].id);
      });
  }, [userId, initialDepartmentId]);

  function onFile(f: File | null, kind: "image" | "video" | null) {
    setFile(f); setFileKind(kind);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : null);
    if (kind === "video") setIsReel(true);
  }

  async function submit() {
    if (!content.trim() && !file) return;
    setBusy(true);
    try {
      let image_url: string | null = null;
      let video_url: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop() ?? (fileKind === "video" ? "mp4" : "jpg");
        const path = `${userId}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("post-media").upload(path, file);
        if (upErr) throw upErr;
        const { data: signed } = await supabase.storage.from("post-media").createSignedUrl(path, 60 * 60 * 24 * 365);
        if (fileKind === "video") video_url = signed?.signedUrl ?? null;
        else image_url = signed?.signedUrl ?? null;
      }
      const row = {
        author_id: userId,
        content: content.trim() || null,
        image_url,
        video_url,
        is_reel: !!video_url && isReel,
        scope: groupId ? "public" : scope,
        church_id: !groupId && scope === "church" ? churchId : null,
        department_id: !groupId && scope === "department" ? departmentId : null,
        group_id: groupId,
        org_id: asOrg !== "me" ? asOrg : null,
        posted_as_org: asOrg !== "me",
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("posts") as any).insert(row);
      if (error) throw error;
      setContent("");
      onFile(null, null);
      onPosted();
      toast.success(video_url && isReel ? "Reel posted" : "Posted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not post");
    } finally { setBusy(false); }
  }


  return (
    <Card className="p-3">
      {managedOrgs.length > 0 && !groupId && (
        <div className="mb-2 flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">Publish as</span>
          <Select value={asOrg} onValueChange={setAsOrg}>
            <SelectTrigger className="h-8 w-[190px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="me">Myself</SelectItem>
              {managedOrgs.map((o) => <SelectItem key={o.id} value={o.id}>✅ {o.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      <Textarea
        placeholder={reelMode ? "Caption your reel…" : "Share an encouragement, photo, video, or testimony…"}
        value={content} onChange={(e) => setContent(e.target.value)} rows={3}
        className="border-0 shadow-none focus-visible:ring-0 resize-none p-2"
      />

      {preview && (
        <div className="relative mt-2">
          {fileKind === "video"
            ? <video src={preview} controls className="max-h-80 w-full rounded-md bg-black" />
            : <img src={preview} alt="preview" className="max-h-72 w-full rounded-md object-cover" />}
          <button type="button" onClick={() => onFile(null, null)} className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t pt-2">
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-accent">
          <ImagePlus className="h-4 w-4 text-primary" /> Photo
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0] ?? null, "image")} />
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-accent">
          <Video className="h-4 w-4 text-primary" /> Video
          <input type="file" accept="video/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0] ?? null, "video")} />
        </label>
        {fileKind === "video" && (
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs hover:bg-accent">
            <Film className="h-3 w-3" />
            <input type="checkbox" checked={isReel} onChange={(e) => setIsReel(e.target.checked)} className="h-3 w-3" />
            Reel
          </label>
        )}
        <div className="ml-auto flex items-center gap-2">
          {!groupId && (
            <Select value={scope} onValueChange={(v) => setScope(v as Scope)}>
              <SelectTrigger className="h-8 w-[130px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="public">🌍 Public</SelectItem>
                <SelectItem value="church" disabled={!churchId}>⛪ My church</SelectItem>
                <SelectItem value="department" disabled={departments.length === 0}>🛠️ Department</SelectItem>
              </SelectContent>
            </Select>
          )}
          {!groupId && scope === "department" && departments.length > 0 && (
            <Select value={departmentId ?? undefined} onValueChange={setDepartmentId}>
              <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" onClick={submit} disabled={busy || (!content.trim() && !file)}>
            {busy ? "Posting…" : "Post"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
