import { useCallback, useEffect, useRef, useState } from "react";

export type SpeechState = "idle" | "playing" | "paused";

/** Universal read-aloud using the device's built-in speech engine. Never auto-plays. */
export function useSpeech() {
  const [state, setState] = useState<SpeechState>("idle");
  const [rate, setRate] = useState(1);
  const [supported, setSupported] = useState(false);
  const rateRef = useRef(1);
  const textRef = useRef("");

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => { rateRef.current = rate; }, [rate]);

  const stop = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setState("idle");
  }, []);

  const speak = useCallback((text: string, lang?: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    window.speechSynthesis.cancel();
    textRef.current = clean;
    // Long text is chunked so mobile engines don't cut off.
    const chunks = clean.match(/[^.!?]+[.!?]?/g)?.reduce<string[]>((acc, s) => {
      const last = acc[acc.length - 1];
      if (last && (last + s).length < 200) acc[acc.length - 1] = last + s;
      else acc.push(s);
      return acc;
    }, []) ?? [clean];

    chunks.forEach((chunk, i) => {
      const u = new SpeechSynthesisUtterance(chunk.trim());
      u.rate = rateRef.current;
      if (lang) u.lang = lang;
      if (i === chunks.length - 1) u.onend = () => setState("idle");
      u.onerror = () => setState("idle");
      window.speechSynthesis.speak(u);
    });
    setState("playing");
  }, []);

  const pause = useCallback(() => {
    if (typeof window === "undefined") return;
    window.speechSynthesis.pause();
    setState("paused");
  }, []);

  const resume = useCallback(() => {
    if (typeof window === "undefined") return;
    window.speechSynthesis.resume();
    setState("playing");
  }, []);

  const changeRate = useCallback((r: number) => {
    setRate(r);
    if (state !== "idle" && textRef.current) {
      rateRef.current = r;
      speak(textRef.current);
    }
  }, [speak, state]);

  return { supported, state, rate, speak, pause, resume, stop, setRate: changeRate };
}
