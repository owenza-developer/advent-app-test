import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Plus, X, Sparkles } from "lucide-react";
import { toast } from "sonner";

type Story = {
  id: string;
  author_id: string;
  media_url: string;
  media_kind?: string;
  media_items?: Array<{ url: string; kind: "image" | "video" }>;
  audio_url?: string | null;
  caption: string | null;
  created_at: string;
  expires_at: string;
  profile?: { display_name: string; username: string; avatar_url: string | null } | null;
};

export function StoryRail({ userId }: { userId: string }) {
  const [stories, setStories] = useState<Story[]>([]);
  const [viewing, setViewing] = useState<Story | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);

  async function load() {
    const { data: raw } = await supabase.from("stories").select("id, author_id, media_url, media_kind, media_items, audio_url, caption, created_at, expires_at").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(30);
    const list = raw ?? [];
    const ids = Array.from(new Set(list.map((s) => s.author_id)));
    let map = new Map<string, Story["profile"]>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", ids);
      map = new Map((profs ?? []).map((p) => [p.id, { display_name: p.display_name, username: p.username, avatar_url: p.avatar_url }]));
    }
    setStories(list.map((s) => ({ ...s, profile: map.get(s.author_id) ?? null })));
  }
  useEffect(() => { load(); }, []);

  async function onPick(files: FileList) {
    if (!userId) return;
    const selected = Array.from(files).slice(0, 10);
    if (!selected.length) return;
    setUploading(true);
    try {
      const items: Array<{ url: string; kind: "image" | "video" }> = [];
      for (const file of selected) {
        const ext = file.name.split(".").pop() ?? (file.type.startsWith("video") ? "mp4" : "jpg");
        const path = `${userId}/story-${Date.now()}-${items.length}.${ext}`;
        const { error } = await supabase.storage.from("post-media").upload(path, file);
        if (error) throw error;
        const { data: signed } = await supabase.storage.from("post-media").createSignedUrl(path, 60 * 60 * 25);
        if (signed?.signedUrl) items.push({ url: signed.signedUrl, kind: file.type.startsWith("video") ? "video" : "image" });
      }
      let audio_url: string | null = null;
      if (audioFile) {
        const ext = audioFile.name.split(".").pop() ?? "mp3";
        const path = `${userId}/story-audio-${Date.now()}.${ext}`;
        const { error } = await supabase.storage.from("post-media").upload(path, audioFile);
        if (error) throw error;
        const { data: signed } = await supabase.storage.from("post-media").createSignedUrl(path, 60 * 60 * 25);
        audio_url = signed?.signedUrl ?? null;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: e2 } = await (supabase.from("stories") as any).insert({ author_id: userId, media_url: items[0]?.url, media_kind: items[0]?.kind ?? "image", media_items: items, audio_url });
      if (e2) throw e2;
      setAudioFile(null);
      toast.success("Story posted — visible for 24h");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally { setUploading(false); }
  }

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
        <button onClick={() => fileRef.current?.click()} disabled={uploading} className="flex h-28 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-primary/40 bg-card p-2 text-xs">
          <div className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground"><Plus className="h-4 w-4" /></div>
          <span className="font-medium">{uploading ? "Uploading…" : "Add story"}</span>
        </button>
        <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); }} />

        <Link to="/advent-ai" className="flex h-28 w-24 shrink-0 flex-col justify-between rounded-xl bg-gradient-to-b from-primary to-primary/70 p-2 text-primary-foreground shadow-sm">
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-semibold leading-tight">Devotion AI</span>
        </Link>

        {stories.map((s) => (
          <button key={s.id} onClick={() => setViewing(s)} className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-muted">
            <img src={s.media_url} alt="" className="h-full w-full object-cover" />
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-1">
              <p className="truncate text-[10px] font-medium text-white">{s.profile?.display_name ?? "Member"}</p>
            </div>
          </button>
        ))}
      </div>
      {viewing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={() => setViewing(null)}>
          <div className="relative max-h-[90vh] w-full max-w-md">
            <button onClick={() => setViewing(null)} className="absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"><X className="h-4 w-4" /></button>
            <img src={viewing.media_url} alt="" className="max-h-[80vh] w-full rounded-lg object-contain" />
            <p className="mt-2 text-center text-sm text-white">{viewing.profile?.display_name ?? "Member"}{viewing.caption ? ` — ${viewing.caption}` : ""}</p>
          </div>
        </div>
      )}
    </>
  );
}
