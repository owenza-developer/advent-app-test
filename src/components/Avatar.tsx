import { cn } from "@/lib/utils";

// Deterministic gradient from a seed string (id/username).
const GRADIENTS = [
  "from-sky-400 to-indigo-500",
  "from-blue-500 to-purple-500",
  "from-teal-400 to-blue-500",
  "from-indigo-400 to-fuchsia-500",
  "from-cyan-400 to-blue-600",
  "from-violet-400 to-sky-500",
  "from-emerald-400 to-teal-500",
  "from-rose-400 to-indigo-500",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function initials(name?: string | null) {
  const src = (name ?? "?").trim();
  if (!src) return "?";
  const parts = src.split(/\s+/).slice(0, 2);
  return parts.map((p) => p.charAt(0).toUpperCase()).join("") || "?";
}

const SIZES = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-base",
  xl: "h-20 w-20 text-xl",
} as const;

const DOT_SIZES = {
  xs: "h-1.5 w-1.5",
  sm: "h-2 w-2",
  md: "h-2.5 w-2.5",
  lg: "h-3 w-3",
  xl: "h-3.5 w-3.5",
} as const;

export function Avatar({
  src,
  name,
  seed,
  size = "md",
  online = false,
  className,
}: {
  src?: string | null;
  name?: string | null;
  seed?: string | null;
  size?: keyof typeof SIZES;
  online?: boolean;
  className?: string;
}) {
  const key = seed || name || "?";
  const grad = GRADIENTS[hash(key) % GRADIENTS.length];
  const ini = initials(name);

  return (
    <span className={cn("relative inline-block shrink-0", className)}>
      <span
        className={cn(
          "grid aspect-square place-items-center overflow-hidden rounded-full font-semibold text-white ring-1 ring-black/5 dark:ring-white/10 soft-shadow",
          `bg-gradient-to-br ${grad}`,
          SIZES[size],
        )}
      >
        {src ? (
          <img src={src} alt="" className="block h-full w-full rounded-full object-cover object-center" />
        ) : (
          <span className="drop-shadow-sm">{ini}</span>
        )}
      </span>
      {online && (
        <span
          className={cn(
            "absolute right-0 bottom-0 rounded-full bg-emerald-500 ring-2 ring-background",
            DOT_SIZES[size],
          )}
          aria-label="Active now"
        />
      )}
    </span>
  );
}
