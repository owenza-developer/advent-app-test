import { useEffect, useState } from "react";

type Mode = "light" | "dark" | "system";
const KEY = "adventnet-theme";

function apply(mode: Mode) {
  if (typeof window === "undefined") return;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
}

export function useTheme() {
  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window === "undefined") return "system";
    return (localStorage.getItem(KEY) as Mode) || "system";
  });

  useEffect(() => {
    apply(mode);
    localStorage.setItem(KEY, mode);
    if (mode === "system" && typeof window !== "undefined") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const onChange = () => apply("system");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
  }, [mode]);

  const cycle = () =>
    setMode((m) => (m === "light" ? "dark" : m === "dark" ? "system" : "light"));

  return { mode, setMode, cycle };
}
