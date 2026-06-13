import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Check, Plus } from "lucide-react";

export type Row = { id: string; name: string };

export function OrgCombobox({
  label, items, value, onSelect, onCreate, disabled,
}: {
  label: string;
  items: Row[];
  value: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string) => Promise<void>;
  disabled?: boolean;
}) {
  const selected = items.find((i) => i.id === value);
  const [q, setQ] = useState(selected?.name ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => { setQ(selected?.name ?? ""); }, [selected?.name]);

  const upper = q.toUpperCase();
  const filtered = useMemo(
    () => items.filter((i) => i.name.includes(upper)).slice(0, 8),
    [items, upper],
  );
  const exact = items.some((i) => i.name === upper.trim());

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value.toUpperCase())}
        placeholder={`Type to search or add (${label.toUpperCase()})`}
        disabled={disabled}
      />
      {q.trim() && (
        <div className="rounded-md border bg-card text-sm">
          {filtered.map((i) => (
            <button
              type="button"
              key={i.id}
              onClick={() => { onSelect(i.id); setQ(i.name); }}
              className={`flex w-full items-center justify-between border-b px-3 py-2 text-left last:border-b-0 hover:bg-accent ${value === i.id ? "bg-accent font-medium" : ""}`}
            >
              <span>{i.name}</span>
              {value === i.id && <Check className="h-4 w-4 text-primary" />}
            </button>
          ))}
          {!exact && !disabled && (
            <Button
              type="button" variant="ghost" size="sm" className="w-full justify-start" disabled={busy}
              onClick={async () => { setBusy(true); try { await onCreate(upper.trim()); } finally { setBusy(false); } }}
            >
              <Plus className="mr-1 h-4 w-4" /> {busy ? "Adding…" : `Create "${upper.trim()}"`}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
