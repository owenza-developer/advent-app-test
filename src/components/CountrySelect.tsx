import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { COUNTRIES, countryByCode } from "@/lib/countries";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function CountryFlag({ code, className = "" }: { code?: string | null; className?: string }) {
  const c = countryByCode(code);
  if (!c) return null;
  return (
    <span title={c.name} aria-label={c.name} className={`select-none leading-none ${className}`}>
      {c.flag}
    </span>
  );
}

export function CountrySelect({
  value,
  onChange,
  placeholder = "Select your country",
  className = "",
}: {
  value: string | null;
  onChange: (code: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const selected = countryByCode(value);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return COUNTRIES;
    return COUNTRIES.filter(
      (c) => c.name.toLowerCase().includes(term) || c.code.toLowerCase() === term || c.dial.includes(term),
    );
  }, [q]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={`flex h-12 w-full items-center gap-2 rounded-xl bg-muted/70 px-4 text-left text-[15px] ${className}`}
      >
        {selected ? (
          <>
            <span className="text-lg leading-none">{selected.flag}</span>
            <span className="truncate">{selected.name}</span>
          </>
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
        <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,22rem)] rounded-2xl p-0 soft-shadow">
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search country"
            aria-label="Search country"
            className="h-11 w-full bg-transparent text-sm outline-none"
          />
        </div>
        <div className="max-h-72 overflow-y-auto py-1">
          {list.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">No match.</p>}
          {list.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => { onChange(c.code); setOpen(false); setQ(""); }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-accent"
            >
              <span className="text-lg leading-none">{c.flag}</span>
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              {c.dial && <span className="text-xs text-muted-foreground">{c.dial}</span>}
              {value === c.code && <Check className="h-4 w-4 text-primary" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
