import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/departments")({
  head: () => ({ meta: [{ title: "Departments — AdventNet" }] }),
  component: DeptIndex,
});

type Dept = { id: string; name: string; slug: string | null };

function slugForName(name: string) { return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""); }

function DeptIndex() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Dept[]>([]);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { navigate({ to: "/auth" }); return; }
      const { data } = await supabase.from("departments").select("id, name, slug").order("name");
      setItems((data ?? []) as Dept[]);
    })();
  }, [navigate]);

  return (
    <AppLayout>
      <h1 className="mb-3 text-xl font-semibold">Departments</h1>
      <div className="grid grid-cols-2 gap-2">
        {items.map((d) => (
          <Link key={d.id} to="/d/$slug" params={{ slug: d.slug ?? slugForName(d.name) }}>
            <Card className="p-4 hover:bg-accent">
              <p className="font-medium">{d.name}</p>
            </Card>
          </Link>
        ))}
        {items.length === 0 && (
          <div className="col-span-2 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No departments yet.
          </div>
        )}
      </div>
    </AppLayout>
  );
}
