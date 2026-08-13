import { Pause, Play, Square, Volume2 } from "lucide-react";
import { useSpeech } from "@/lib/useSpeech";

/** Small speaker control: play / pause / resume / stop, with speed where supported. */
export function ReadAloud({
  text,
  lang,
  label = "Read aloud",
  showSpeed = true,
  className = "",
}: {
  text: string | (() => string);
  lang?: string;
  label?: string;
  showSpeed?: boolean;
  className?: string;
}) {
  const { supported, state, rate, speak, pause, resume, stop, setRate } = useSpeech();
  if (!supported) return null;

  const getText = () => (typeof text === "function" ? text() : text);

  return (
    <div className={`inline-flex items-center gap-1 ${className}`}>
      {state === "idle" && (
        <button
          type="button"
          onClick={() => speak(getText(), lang)}
          aria-label={label}
          title={label}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
        >
          <Volume2 className="h-4 w-4" /> Listen
        </button>
      )}
      {state !== "idle" && (
        <>
          <button
            type="button"
            onClick={state === "playing" ? pause : resume}
            aria-label={state === "playing" ? "Pause reading" : "Resume reading"}
            className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"
          >
            {state === "playing" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={stop}
            aria-label="Stop reading"
            className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-accent"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
        </>
      )}
      {showSpeed && (
        <select
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          aria-label="Reading speed"
          className="h-9 rounded-full bg-muted px-2 text-xs font-semibold text-muted-foreground"
        >
          {[0.75, 1, 1.25, 1.5, 2].map((r) => (
            <option key={r} value={r}>{r}x</option>
          ))}
        </select>
      )}
    </div>
  );
}
