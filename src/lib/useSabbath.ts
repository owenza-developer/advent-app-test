import { useEffect, useState } from "react";

// Returns true Friday sunset through Saturday sunset.
// Falls back to Fri 18:00 – Sat 18:00 local if location is unavailable.
export function useSabbath() {
  const [isSabbath, setIsSabbath] = useState(false);
  const [label, setLabel] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function check() {
      const now = new Date();
      const dow = now.getDay(); // 5=Fri,6=Sat
      // Quick exit: not even near the window
      if (dow !== 5 && dow !== 6 && dow !== 0) {
        setIsSabbath(false);
        setLabel("");
        return;
      }

      const fallback = () => {
        const day = now.getDay();
        const hour = now.getHours();
        const isFriEvening = day === 5 && hour >= 18;
        const isSat = day === 6;
        const isSunMorning = false; // ends Sat sunset
        const sabbath = isFriEvening || (isSat && hour < 18) || isSunMorning;
        if (!cancelled) {
          setIsSabbath(sabbath);
          setLabel(sabbath ? "Happy Sabbath" : "");
        }
      };

      if (!("geolocation" in navigator)) return fallback();

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const { latitude, longitude } = pos.coords;
            const today = now.toISOString().slice(0, 10);
            const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
            const get = async (date: string) => {
              const r = await fetch(
                `https://api.sunrise-sunset.org/json?lat=${latitude}&lng=${longitude}&date=${date}&formatted=0`,
              );
              const j = await r.json();
              return new Date(j.results.sunset as string);
            };
            // Friday sunset
            const friday = new Date(now);
            const dayDiff = (now.getDay() + 7 - 5) % 7; // days since Friday
            friday.setDate(now.getDate() - dayDiff);
            const friStr = friday.toISOString().slice(0, 10);
            const saturday = new Date(friday.getTime() + 86400000);
            const satStr = saturday.toISOString().slice(0, 10);
            const [friSunset, satSunset] = await Promise.all([get(friStr), get(satStr)]);
            void today; void yesterday;
            const sabbath = now >= friSunset && now <= satSunset;
            if (!cancelled) {
              setIsSabbath(sabbath);
              setLabel(sabbath ? "Happy Sabbath" : "");
            }
          } catch {
            fallback();
          }
        },
        () => fallback(),
        { timeout: 8000, maximumAge: 3600_000 },
      );
    }

    check();
    const id = setInterval(check, 15 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  // Apply theme class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle("sabbath-mode", isSabbath);
  }, [isSabbath]);

  return { isSabbath, label };
}
