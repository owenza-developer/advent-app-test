import { useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { uploadImage } from "@/lib/uploadImage";
import { cn } from "@/lib/utils";
import { Camera, ImagePlus } from "lucide-react";
import { toast } from "sonner";

/**
 * Cover banner + badge/icon for a group or organization.
 * Falls back to a deterministic initials-on-gradient badge when no image exists.
 */
export function EntityHeader({
  name,
  seed,
  avatarUrl,
  coverUrl,
  canEdit = false,
  folder = "orgs",
  onChange,
  children,
}: {
  name: string;
  seed: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  canEdit?: boolean;
  folder?: string;
  onChange?: (patch: { avatar_url?: string; cover_url?: string }) => Promise<void> | void;
  children?: React.ReactNode;
}) {
  const coverInput = useRef<HTMLInputElement>(null);
  const badgeInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"cover" | "badge" | null>(null);

  async function handle(kind: "cover" | "badge", file?: File | null) {
    if (!file || !onChange) return;
    setBusy(kind);
    try {
      const url = await uploadImage(file, folder);
      await onChange(kind === "cover" ? { cover_url: url } : { avatar_url: url });
      toast.success(kind === "cover" ? "Cover updated" : "Icon updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-card soft-shadow">
      <div className="relative h-32 w-full sm:h-40">
        {coverUrl ? (
          <img src={coverUrl} alt={`${name} cover`} className="h-full w-full object-cover" />
        ) : (
          <div className="grad-brand h-full w-full" />
        )}
        {canEdit && (
          <>
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handle("cover", e.target.files?.[0])}
            />
            <Button
              size="sm"
              variant="secondary"
              className="absolute right-3 top-3 h-8 gap-1 rounded-full px-3 text-xs"
              disabled={busy === "cover"}
              onClick={() => coverInput.current?.click()}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {busy === "cover" ? "Uploading…" : "Cover"}
            </Button>
          </>
        )}
      </div>

      <div className="relative px-4 pb-4">
        <div className="-mt-10 flex items-end gap-3">
          <div className="relative">
            <span className="block rounded-full ring-4 ring-card">
              <Avatar src={avatarUrl} name={name} seed={seed} size="xl" />
            </span>
            {canEdit && (
              <>
                <input
                  ref={badgeInput}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handle("badge", e.target.files?.[0])}
                />
                <button
                  type="button"
                  aria-label="Upload icon"
                  disabled={busy === "badge"}
                  onClick={() => badgeInput.current?.click()}
                  className={cn(
                    "absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground soft-shadow",
                    busy === "badge" && "opacity-60",
                  )}
                >
                  <Camera className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
