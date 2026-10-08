import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Music, Plus, X, Sparkles, Image as ImageIcon, Video, Type } from "lucide-react";
import { toast } from "sonner";

type Item = { url: string; kind: "image" | "video" };

type Story = {
  id: string;
  author_id: string;
  media_url: string;
  media_kind?: string;
  media_items?: Item[];
  audio_url?: string | null;
  background?: string | null;
  audience?: string | null;
  caption: string | null;
  created_at: string;
  expires_at: string;
  profile?: { display_name: string; username: string; avatar_url: string | null } | null;
};

const BACKGROUNDS = [
  "linear-gradient(135deg,#1e3a8a,#7c3aed)",
  "linear-gradient(135deg,#0f766e,#0ea5e9)",
  "linear-gradient(135deg,#b45309,#f59e0b)",
  "linear-gradient(135deg,#7f1d1d,#db2777)",
  "linear-gradient(135deg,#111827,#374151)",
];

const AUDIENCES = [
  { id: "public", label: "Public" },
  { id: "followers", label: "Followers" },
  { id: "church", label: "My church" },
  { id: "department", label: "My department" },
] as const;

function normalizeItems(input: unknown, fallback: Item): Item[] {
  if (!Array.isArray(input)) return [fallback];
  const items = input.filter((item): item is Item => {
    if (!item || typeof item !== "object") return false;
    const maybe = item as { url?: unknown; kind?: unknown };
    return typeof maybe.url === "string" && (maybe.kind === "image" || maybe.kind === "video");
  });
  return items.length ? items : [fallback];
}

export function StoryRail({ userId }: { userId: string }) {
  const [stories, setStories] = useState<Story[]>([]);
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);

  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [audience, setAudience] = useState<string>("public");
  const [textMode, setTextMode] = useState(false);
  const [bg, setBg] = useState(BACKGROUNDS[0]);

  const load = useCallback(async () => {
    const { data: raw } = await supabase
      .from("stories")
      .select("id, author_id, media_url, media_kind, media_items, audio_url, background, audience, caption, created_at, expires_at")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(30);
    const list = (raw ?? []) as unknown as Story[];
    const ids = Array.from(new Set(list.map((s) => s.author_id)));
    let map = new Map<string, Story["profile"]>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", ids);
      map = new Map((profs ?? []).map((p) => [p.id, { display_name: p.display_name, username: p.username, avatar_url: p.avatar_url }]));
    }
    setStories(
      list.map((s) => ({
        ...s,
        media_items: normalizeItems(s.media_items, { url: s.media_url, kind: s.media_kind === "video" ? "video" : "image" }),
        profile: map.get(s.author_id) ?? null,
      })),
    );
  }, []);

  useEffect(() => { load(); }, [load]);

  function resetForm() {
    setAudioFile(null);
    setCaption("");
    setAudience("public");
    setTextMode(false);
    setBg(BACKGROUNDS[0]);
  }

  async function uploadOne(file: File, label: string) {
    const ext = file.name.split(".").pop() ?? (file.type.startsWith("video") ? "mp4" : "jpg");
    const path = `${userId}/${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await supabase.storage.from("post-media").upload(path, file);
    if (error) throw error;
    const { data: signed } = await supabase.storage.from("post-media").createSignedUrl(path, 60 * 60 * 25);
    if (!signed?.signedUrl) throw new Error("Could not create media link");
    return signed.signedUrl;
  }

  async function publish(files: FileList | null) {
    if (!userId) return;
    if (!textMode && (!files || !files.length)) return;
    setUploading(true);
    try {
      const items: Item[] = [];
      for (const file of Array.from(files ?? []).slice(0, 10)) {
        const url = await uploadOne(file, "story");
        items.push({ url, kind: file.type.startsWith("video") ? "video" : "image" });
      }
      let audio_url: string | null = null;
      if (audioFile) audio_url = await uploadOne(audioFile, "story-audio");

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("stories") as any).insert({
        author_id: userId,
        media_url: items[0]?.url ?? "",
        media_kind: items[0]?.kind ?? "text",
        media_items: items,
        audio_url,
        caption: caption.trim() || null,
        background: textMode ? bg : null,
        audience,
      });
      if (error) throw error;
      toast.success("Story posted — visible for 24h");
      resetForm();
      setCreating(false);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
        <button
          onClick={() => setCreating(true)}
          className="flex h-28 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl bg-card p-2 text-xs soft-shadow"
        >
          <div className="grid h-8 w-8 place-items-center rounded-full grad-brand text-white">
            <Plus className="h-4 w-4" />
          </div>
          <span className="font-semibold">Your story</span>
        </button>

        <Link
          to="/advent-ai"
          className="flex h-28 w-24 shrink-0 flex-col justify-between rounded-2xl grad-brand p-2 text-white soft-shadow"
        >
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-semibold leading-tight">Devotion AI</span>
        </Link>

        {stories.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setViewIndex(i)}
            className="relative h-28 w-24 shrink-0 overflow-hidden rounded-2xl bg-muted soft-shadow"
            style={s.background ? { backgroundImage: s.background } : undefined}
          >
            {!s.background && <img src={s.media_url} alt="" className="h-full w-full object-cover" />}
            {s.background && (
              <span className="absolute inset-0 grid place-items-center px-2 text-center text-[11px] font-semibold text-white">
                {s.caption}
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1">
              <p className="truncate text-[10px] font-medium text-white">{s.profile?.display_name ?? "Member"}</p>
            </div>
          </button>
        ))}
      </div>

      {creating && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={() => !uploading && setCreating(false)}>
          <div
            className="w-full rounded-t-3xl bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted" />
            <h2 className="mb-3 text-base font-semibold">Create a story</h2>

            <div className="grid grid-cols-4 gap-2 text-xs">
              <button onClick={() => cameraRef.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl bg-accent/60 p-3">
                <Video className="h-5 w-5 text-primary" /> Camera
              </button>
              <button onClick={() => photoRef.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl bg-accent/60 p-3">
                <ImageIcon className="h-5 w-5 text-primary" /> Photos
              </button>
              <button onClick={() => videoRef.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl bg-accent/60 p-3">
                <Video className="h-5 w-5 text-primary" /> Videos
              </button>
              <button
                onClick={() => setTextMode((v) => !v)}
                className={`flex flex-col items-center gap-1 rounded-2xl p-3 ${textMode ? "bg-primary text-primary-foreground" : "bg-accent/60"}`}
              >
                <Type className="h-5 w-5" /> Text
              </button>
            </div>

            {textMode && (
              <div className="mt-3 space-y-2">
                <div className="grid h-40 place-items-center rounded-2xl p-4 text-center text-white" style={{ backgroundImage: bg }}>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Type your story…"
                    className="w-full resize-none bg-transparent text-center text-lg font-semibold outline-none placeholder:text-white/70"
                    rows={3}
                  />
                </div>
                <div className="flex gap-2">
                  {BACKGROUNDS.map((b) => (
                    <button
                      key={b}
                      onClick={() => setBg(b)}
                      className={`h-7 w-7 rounded-full ${bg === b ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : ""}`}
                      style={{ backgroundImage: b }}
                      aria-label="Background"
                    />
                  ))}
                </div>
              </div>
            )}

            {!textMode && (
              <input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption (optional)"
                className="mt-3 w-full rounded-2xl bg-accent/50 px-3 py-2 text-sm outline-none"
              />
            )}

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {AUDIENCES.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setAudience(a.id)}
                  className={`rounded-full px-3 py-1.5 font-medium ${audience === a.id ? "bg-primary text-primary-foreground" : "bg-accent/60 text-muted-foreground"}`}
                >
                  {a.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => audioRef.current?.click()}
              className={`mt-3 flex w-full items-center gap-2 rounded-2xl px-3 py-2 text-sm ${audioFile ? "bg-primary/10 text-primary" : "bg-accent/50 text-muted-foreground"}`}
            >
              <Music className="h-4 w-4" />
              {audioFile ? audioFile.name : "Add music (optional)"}
            </button>

            <div className="mt-4 flex gap-2">
              <Button variant="ghost" className="flex-1 rounded-full" disabled={uploading} onClick={() => { resetForm(); setCreating(false); }}>
                Cancel
              </Button>
              <Button
                className="flex-1 rounded-full"
                disabled={uploading || (textMode ? !caption.trim() : true)}
                onClick={() => publish(null)}
              >
                {uploading ? "Posting…" : "Post story"}
              </Button>
            </div>
            {!textMode && (
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                Pick photos or videos above — your story posts as soon as they upload.
              </p>
            )}

            <input ref={photoRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => publish(e.target.files)} />
            <input ref={cameraRef} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={(e) => publish(e.target.files)} />
            <input ref={videoRef} type="file" accept="video/*" multiple className="hidden" onChange={(e) => publish(e.target.files)} />
            <input ref={audioRef} type="file" accept="audio/*" className="hidden" onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)} />
          </div>
        </div>
      )}

      {viewIndex !== null && stories[viewIndex] && (
        <StoryViewer
          stories={stories}
          index={viewIndex}
          onIndex={setViewIndex}
          onClose={() => setViewIndex(null)}
        />
      )}
    </>
  );
}

function StoryViewer({
  stories,
  index,
  onIndex,
  onClose,
}: {
  stories: Story[];
  index: number;
  onIndex: (i: number | null) => void;
  onClose: () => void;
}) {
  const story = stories[index];
  const items = story.media_items?.length ? story.media_items : [{ url: story.media_url, kind: (story.media_kind === "video" ? "video" : "image") as Item["kind"] }];
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => { setSlide(0); setProgress(0); }, [index]);

  // Record the view, and load the viewer list when the owner is watching.
  const [viewers, setViewers] = useState<{ name: string; avatar: string | null; id: string }[] | null>(null);
  const [showViewers, setShowViewers] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setViewers(null);
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const me = u.user?.id;
      if (!me) return;
      if (me !== story.author_id) {
        await (supabase.from("story_views") as any).upsert({ story_id: story.id, viewer_id: me }, { onConflict: "story_id,viewer_id", ignoreDuplicates: true });
        return;
      }
      const { data: v } = await supabase.from("story_views").select("viewer_id").eq("story_id", story.id);
      const ids = (v ?? []).map((r) => r.viewer_id);
      let list: { name: string; avatar: string | null; id: string }[] = [];
      if (ids.length) {
        const { data: profs } = await supabase.from("profiles").select("id, display_name, avatar_url").in("id", ids);
        list = (profs ?? []).map((p) => ({ id: p.id, name: p.display_name, avatar: p.avatar_url }));
      }
      if (!cancelled) setViewers(list);
    })();
    return () => { cancelled = true; };
  }, [story.id, story.author_id]);

  const next = useCallback(() => {
    if (slide + 1 < items.length) { setSlide((s) => s + 1); setProgress(0); return; }
    if (index + 1 < stories.length) { onIndex(index + 1); return; }
    onClose();
  }, [slide, items.length, index, stories.length, onIndex, onClose]);

  const prev = useCallback(() => {
    if (slide > 0) { setSlide((s) => s - 1); setProgress(0); return; }
    if (index > 0) onIndex(index - 1);
  }, [slide, index, onIndex]);

  useEffect(() => {
    if (paused || items[slide]?.kind === "video" || story.background) return;
    const id = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) { next(); return 0; }
        return p + 2;
      });
    }, 100);
    return () => clearInterval(id);
  }, [paused, slide, items, next, story.background]);

  return (
    <div className="fixed inset-0 z-50 bg-black" onContextMenu={(e) => e.preventDefault()}>
      <div className="absolute inset-x-0 top-0 z-20 flex gap-1 p-2">
        {items.map((_, i) => (
          <span key={i} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
            <span
              className="block h-full bg-white transition-[width] duration-100"
              style={{ width: i < slide ? "100%" : i === slide ? `${progress}%` : "0%" }}
            />
          </span>
        ))}
      </div>

      <div className="absolute inset-x-0 top-4 z-20 flex items-center gap-2 px-3 pt-2">
        <Avatar src={story.profile?.avatar_url} name={story.profile?.display_name ?? "Member"} seed={story.author_id} size="sm" />
        <span className="text-sm font-semibold text-white">{story.profile?.display_name ?? "Member"}</span>
        <button onClick={onClose} aria-label="Close" className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        className="relative h-full w-full"
        style={story.background ? { backgroundImage: story.background } : undefined}
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerCancel={() => setPaused(false)}
      >
        {story.background ? (
          <div className="grid h-full place-items-center px-8 text-center text-2xl font-bold text-white">{story.caption}</div>
        ) : items[slide]?.kind === "video" ? (
          <video src={items[slide].url} autoPlay playsInline controls={false} onEnded={next} className="h-full w-full object-contain" />
        ) : (
          <img src={items[slide]?.url} alt="" className="h-full w-full object-contain" />
        )}

        <button aria-label="Previous" className="absolute inset-y-0 left-0 w-1/3" onClick={prev} />
        <button aria-label="Next" className="absolute inset-y-0 right-0 w-2/3" onClick={next} />
      </div>

      {viewers && (
        <button
          onClick={() => { setShowViewers((v) => !v); setPaused((p) => !p); }}
          className="absolute bottom-3 left-3 z-30 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white"
        >
          👁 {viewers.length} {viewers.length === 1 ? "viewer" : "viewers"}
        </button>
      )}
      {showViewers && viewers && (
        <div className="absolute inset-x-0 bottom-0 z-40 max-h-[50%] overflow-y-auto rounded-t-3xl bg-card p-4">
          <p className="mb-2 text-sm font-semibold">Seen by</p>
          {viewers.length === 0 && <p className="text-sm text-muted-foreground">No views yet.</p>}
          {viewers.map((v) => (
            <div key={v.id} className="flex items-center gap-2 py-1.5">
              <Avatar src={v.avatar} name={v.name} seed={v.id} size="sm" />
              <span className="text-sm">{v.name}</span>
            </div>
          ))}
        </div>
      )}
      {story.audio_url && <audio src={story.audio_url} autoPlay loop className="hidden" />}
      {!story.background && story.caption && (
        <p className="absolute inset-x-0 bottom-10 px-6 text-center text-sm text-white">{story.caption}</p>
      )}
    </div>
  );
}
