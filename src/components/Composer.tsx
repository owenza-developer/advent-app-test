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
  const [files, setFiles] = useState<{ file: File; kind: "image" | "video"; preview: string }[]>([]);
  const fileKind = files.length === 1 ? files[0].kind : files.length ? "image" : null;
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

  function addFiles(list: FileList | null) {
    if (!list) return;
    const added = Array.from(list).map((f) => ({
      file: f,
      kind: (f.type.startsWith("video") ? "video" : "image") as "image" | "video",
      preview: URL.createObjectURL(f),
    }));
    setFiles((prev) => {
      const next = [...prev, ...added].slice(0, 10);
      if (next.length === 1 && next[0].kind === "video") setIsReel(true);
      else if (next.length > 1) setIsReel(false);
      return next;
    });
  }

  function removeFile(i: number) {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[i].preview);
      return prev.filter((_, j) => j !== i);
    });
  }

  function clearFiles() {
    files.forEach((f) => URL.revokeObjectURL(f.preview));
    setFiles([]);
  }

  async function submit() {
    if (!content.trim() && !files.length) return;
    setBusy(true);
    try {
      const media: { url: string; kind: "image" | "video" }[] = [];
      for (const [i, f] of files.entries()) {
        const ext = f.file.name.split(".").pop() ?? (f.kind === "video" ? "mp4" : "jpg");
        const path = `${userId}/${Date.now()}-${i}.${ext}`;
        const { error: upErr } = await supabase.storage.from("post-media").upload(path, f.file);
        if (upErr) throw upErr;
        const { data: signed } = await supabase.storage.from("post-media").createSignedUrl(path, 60 * 60 * 24 * 365);
        if (signed?.signedUrl) media.push({ url: signed.signedUrl, kind: f.kind });
      }
      const first = media[0];
      const image_url = first?.kind === "image" ? first.url : null;
      const video_url = first?.kind === "video" ? first.url : null;
      const row = {
        author_id: userId,
        content: content.trim() || null,
        image_url,
        video_url,
        media,
        is_reel: media.length === 1 && !!video_url && isReel,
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
      clearFiles();
      onPosted();
      toast.success(row.is_reel ? "Reel posted" : "Posted");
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

      {files.length > 0 && (
        <div className="mt-2 flex snap-x gap-2 overflow-x-auto pb-1">
          {files.map((f, i) => (
            <div key={f.preview} className="relative h-28 w-28 shrink-0 snap-start overflow-hidden rounded-xl bg-black">
              {f.kind === "video"
                ? <video src={f.preview} className="h-full w-full object-cover" muted />
                : <img src={f.preview} alt="" className="h-full w-full object-cover" />}
              <button type="button" onClick={() => removeFile(i)} aria-label="Remove" className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white">
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t pt-2">
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-accent">
          <ImagePlus className="h-4 w-4 text-primary" /> Photos
          <input type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-accent">
          <Video className="h-4 w-4 text-primary" /> Video
          <input type="file" accept="video/*" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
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
          <Button size="sm" onClick={submit} disabled={busy || (!content.trim() && !files.length)}>
            {busy ? "Posting…" : "Post"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
