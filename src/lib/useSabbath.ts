import { useCallback, useEffect, useState } from "react";

const OVERRIDE_KEY = "sabbath-override"; // "on" | "off" | null

function autoSabbath(): boolean {
  const now = new Date();
  const day = now.getDay();
  const hour = now.getHours();
  if (day === 5 && hour >= 18) return true;
  if (day === 6 && hour < 18) return true;
  return false;
}

export function useSabbath() {
  const [override, setOverride] = useState<string | null>(typeof window !== "undefined" ? localStorage.getItem(OVERRIDE_KEY) : null);
  const [auto, setAuto] = useState(autoSabbath());

  useEffect(() => {
    const id = setInterval(() => setAuto(autoSabbath()), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  const isSabbath = override === "on" ? true : override === "off" ? false : auto;

  useEffect(() => {
    document.documentElement.classList.toggle("sabbath-mode", isSabbath);
  }, [isSabbath]);

  const toggle = useCallback(() => {
    const next = isSabbath ? "off" : "on";
    localStorage.setItem(OVERRIDE_KEY, next);
    setOverride(next);
  }, [isSabbath]);

  const clearOverride = useCallback(() => {
    localStorage.removeItem(OVERRIDE_KEY);
    setOverride(null);
  }, []);

  return { isSabbath, toggle, clearOverride, label: isSabbath ? "Happy Sabbath" : "" };
}
