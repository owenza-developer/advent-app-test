import countriesData from "world-countries";

export type Country = {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  flag: string; // emoji
  dial: string; // e.g. "+254"
};

function dialOf(c: { idd?: { root?: string; suffixes?: string[] } }) {
  const root = c.idd?.root ?? "";
  const suffix = c.idd?.suffixes?.length === 1 ? c.idd.suffixes[0] : "";
  return root ? `${root}${suffix}` : "";
}

export const COUNTRIES: Country[] = (countriesData as unknown as Array<{
  cca2: string;
  flag: string;
  name: { common: string };
  idd?: { root?: string; suffixes?: string[] };
}>)
  .map((c) => ({ code: c.cca2, name: c.name.common, flag: c.flag, dial: dialOf(c) }))
  .sort((a, b) => a.name.localeCompare(b.name));

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export function countryByCode(code?: string | null): Country | null {
  if (!code) return null;
  return BY_CODE.get(code.toUpperCase()) ?? null;
}

/** Normalize a phone number to E.164 using the selected country's dial code. */
export function toE164(raw: string, countryCode?: string | null): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  if (!digits) return null;
  if (digits.startsWith("+")) {
    return /^\+\d{7,15}$/.test(digits) ? digits : null;
  }
  const dial = countryByCode(countryCode)?.dial;
  if (!dial) return null;
  const local = digits.replace(/^0+/, "");
  const full = `${dial}${local}`;
  return /^\+\d{7,15}$/.test(full) ? full : null;
}

/** Best-effort guess of the user's country from the browser locale/time zone. */
export function guessCountryCode(): string | null {
  try {
    const loc = new Intl.Locale(navigator.language);
    const region = (loc as unknown as { region?: string }).region;
    if (region && BY_CODE.has(region)) return region;
  } catch {
    /* ignore */
  }
  return null;
}
