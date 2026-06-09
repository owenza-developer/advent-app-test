import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Check, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/onboarding")({
  head: () => ({ meta: [{ title: "Welcome — Advent" }] }),
  component: Onboarding,
});

type Row = { id: string; name: string };

function Selector({
  label,
  items,
  value,
  onSelect,
  onCreate,
  disabled,
}: {
  label: string;
  items: Row[];
  value: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string) => Promise<void>;
  disabled?: boolean;
}) {
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const filtered = items.filter((i) => i.name.toLowerCase().includes(filter.toLowerCase()));
  const exact = items.some((i) => i.name.toLowerCase() === filter.trim().toLowerCase());

  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">{label}</Label>
      <Input
        placeholder={`Search or add ${label.toLowerCase()}…`}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        disabled={disabled}
      />
      <div className="max-h-44 overflow-y-auto rounded-md border bg-card">
        {filtered.length === 0 && (
          <div className="px-3 py-2 text-sm text-muted-foreground">No matches</div>
        )}
        {filtered.map((i) => (
          <button
            type="button"
            key={i.id}
            onClick={() => onSelect(i.id)}
            className={`flex w-full items-center justify-between border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-accent ${value === i.id ? "bg-accent font-medium" : ""}`}
          >
            <span>{i.name}</span>
            {value === i.id && <Check className="h-4 w-4 text-primary" />}
          </button>
        ))}
      </div>
      {filter.trim() && !exact && !disabled && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={creating}
          onClick={async () => {
            setCreating(true);
            try {
              await onCreate(filter.trim());
              setFilter("");
            } finally {
              setCreating(false);
            }
          }}
        >
          {creating ? "Adding…" : `+ Add "${filter.trim()}"`}
        </Button>
      )}
    </div>
  );
}

function Onboarding() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [conferences, setConferences] = useState<Row[]>([]);
  const [stations, setStations] = useState<Row[]>([]);
  const [districts, setDistricts] = useState<Row[]>([]);
  const [churches, setChurches] = useState<Row[]>([]);
  const [departments, setDepartments] = useState<Row[]>([]);
  const [conf, setConf] = useState<string | null>(null);
  const [station, setStation] = useState<string | null>(null);
  const [district, setDistrict] = useState<string | null>(null);
  const [church, setChurch] = useState<string | null>(null);
  const [depts, setDepts] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) navigate({ to: "/auth" });
      else setUserId(data.user.id);
    });
  }, [navigate]);

  useEffect(() => {
    supabase.from("conferences").select("id, name").order("name").then(({ data }) => setConferences(data ?? []));
    supabase.from("departments").select("id, name").order("name").then(({ data }) => setDepartments(data ?? []));
  }, []);
  useEffect(() => {
    if (!conf) return setStations([]);
    supabase.from("stations").select("id, name").eq("conference_id", conf).order("name").then(({ data }) => setStations(data ?? []));
  }, [conf]);
  useEffect(() => {
    if (!station) return setDistricts([]);
    supabase.from("districts").select("id, name").eq("station_id", station).order("name").then(({ data }) => setDistricts(data ?? []));
  }, [station]);
  useEffect(() => {
    if (!district) return setChurches([]);
    supabase.from("churches").select("id, name").eq("district_id", district).order("name").then(({ data }) => setChurches(data ?? []));
  }, [district]);

  async function addRow(table: "conferences" | "stations" | "districts" | "churches", name: string, parent?: Record<string, string>) {
    if (!userId) return;
    const payload = { name, created_by: userId, ...(parent ?? {}) };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.from(table) as any).insert(payload).select("id, name").single();
    if (error) { toast.error(error.message); return; }
    if (!data) return;
    if (table === "conferences") { setConferences((p) => [...p, data].sort((a, b) => a.name.localeCompare(b.name))); setConf(data.id); }
    if (table === "stations") { setStations((p) => [...p, data].sort((a, b) => a.name.localeCompare(b.name))); setStation(data.id); }
    if (table === "districts") { setDistricts((p) => [...p, data].sort((a, b) => a.name.localeCompare(b.name))); setDistrict(data.id); }
    if (table === "churches") { setChurches((p) => [...p, data].sort((a, b) => a.name.localeCompare(b.name))); setChurch(data.id); }
  }

  async function finish() {
    if (!userId || !church) return;
    setSaving(true);
    try {
      const { error: e1 } = await supabase.from("user_memberships").upsert({
        user_id: userId, conference_id: conf, station_id: station, district_id: district, church_id: church,
      });
      if (e1) throw e1;
      if (depts.size) {
        const rows = [...depts].map((department_id) => ({ user_id: userId, department_id }));
        const { error: e2 } = await supabase.from("user_departments").upsert(rows);
        if (e2) throw e2;
      }
      const { error: e3 } = await supabase.from("profiles").update({ onboarded: true }).eq("id", userId);
      if (e3) throw e3;
      toast.success("Welcome to Advent!");
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const steps = [
    { title: "Conference", value: conf, render: () => (
      <Selector label="Conference" items={conferences} value={conf} onSelect={(id) => { setConf(id); setStation(null); setDistrict(null); setChurch(null); }} onCreate={(n) => addRow("conferences", n)} />
    )},
    { title: "Station", value: station, render: () => (
      <Selector label="Station / Field" items={stations} value={station} onSelect={(id) => { setStation(id); setDistrict(null); setChurch(null); }} onCreate={(n) => addRow("stations", n, { conference_id: conf! })} disabled={!conf} />
    )},
    { title: "District", value: district, render: () => (
      <Selector label="District" items={districts} value={district} onSelect={(id) => { setDistrict(id); setChurch(null); }} onCreate={(n) => addRow("districts", n, { station_id: station! })} disabled={!station} />
    )},
    { title: "Church", value: church, render: () => (
      <Selector label="Local Church" items={churches} value={church} onSelect={setChurch} onCreate={(n) => addRow("churches", n, { district_id: district! })} disabled={!district} />
    )},
    { title: "Departments", value: depts.size ? "y" : null, render: () => (
      <div className="space-y-2">
        <Label>Departments you serve in (optional)</Label>
        <div className="grid grid-cols-2 gap-2">
          {departments.map((d) => {
            const on = depts.has(d.id);
            return (
              <button
                type="button"
                key={d.id}
                onClick={() => setDepts((prev) => { const n = new Set(prev); on ? n.delete(d.id) : n.add(d.id); return n; })}
                className={`rounded-md border p-2 text-left text-sm transition ${on ? "border-primary bg-accent" : "hover:bg-muted"}`}
              >
                <span className="flex items-center justify-between">
                  {d.name}
                  {on && <Check className="h-4 w-4 text-primary" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    )},
  ];

  const current = steps[step];
  const canNext = step < 4 ? !!current.value : true;

  return (
    <div className="min-h-screen bg-gradient-to-b from-accent/40 to-background px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Set up your account</h1>
          <p className="text-sm text-muted-foreground">Step {step + 1} of {steps.length} · {current.title}</p>
          <div className="mt-3 flex gap-1">
            {steps.map((_, i) => (
              <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
            ))}
          </div>
        </div>

        <Card className="p-5">
          {current.render()}

          <div className="mt-6 flex justify-between gap-2">
            <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Back</Button>
            {step < steps.length - 1 ? (
              <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext}>
                Next <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={finish} disabled={!church || saving}>
                {saving ? "Saving…" : "Finish"}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
