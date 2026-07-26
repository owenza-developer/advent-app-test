import { useEffect, useState } from "react";

export type GeoCoords = { latitude: number; longitude: number; accuracy?: number };

/**
 * Prompts for the browser's geolocation once and returns coords + status.
 * Cached in sessionStorage so we don't re-prompt on every AI turn.
 */
export function useGeolocation() {
  const [coords, setCoords] = useState<GeoCoords | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = sessionStorage.getItem("adventnet:geo");
      return raw ? (JSON.parse(raw) as GeoCoords) : null;
    } catch {
      return null;
    }
  });
  const [status, setStatus] = useState<"idle" | "loading" | "granted" | "denied" | "unavailable">(
    coords ? "granted" : "idle"
  );

  useEffect(() => {
    if (coords || typeof navigator === "undefined" || !navigator.geolocation) {
      if (!coords && typeof navigator !== "undefined" && !navigator.geolocation) setStatus("unavailable");
      return;
    }
    setStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: GeoCoords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setCoords(next);
        setStatus("granted");
        try { sessionStorage.setItem("adventnet:geo", JSON.stringify(next)); } catch { /* ignore */ }
      },
      () => setStatus("denied"),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 }
    );
  }, [coords]);

  return { coords, status };
}
