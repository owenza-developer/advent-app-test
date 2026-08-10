import { BadgeCheck, ShieldCheck } from "lucide-react";

/**
 * Verification badges.
 * - "official": a verified Adventist organization account
 * - "admin": the AdventNet platform administration account
 */
export function OfficialBadge({
  kind = "official",
  withLabel = false,
  className = "",
}: {
  kind?: "official" | "admin";
  withLabel?: boolean;
  className?: string;
}) {
  const Icon = kind === "admin" ? ShieldCheck : BadgeCheck;
  const label = kind === "admin" ? "AdventNet Admin" : "Official";
  const tone = kind === "admin" ? "text-amber-500" : "text-primary";

  if (!withLabel) {
    return <Icon aria-label={label} className={`inline h-4 w-4 shrink-0 ${tone} ${className}`} />;
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tone} ${className}`}
    >
      <Icon className="h-3 w-3" /> {label}
    </span>
  );
}
