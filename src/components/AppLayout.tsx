import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Home, LogOut, User as UserIcon, Sun, Sparkles, Film, Bookmark } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSabbath } from "@/lib/useSabbath";

export function AppLayout({ children, fullBleed = false }: { children: ReactNode; fullBleed?: boolean }) {
  const navigate = useNavigate();
  const { isSabbath } = useSabbath();
  const path = useRouterState({ select: (s) => s.location.pathname });

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  const tabs = [
    { to: "/", icon: Home, label: "Feed" },
    { to: "/reels", icon: Film, label: "Reels" },
    { to: "/advent-ai", icon: Sparkles, label: "Advent AI" },
    { to: "/saved", icon: Bookmark, label: "Saved" },
    { to: "/profile", icon: UserIcon, label: "Me" },
  ] as const;

  return (
    <div className="min-h-screen bg-background text-foreground pb-16">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/70">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground font-bold">A</div>
            <span className="text-lg font-semibold tracking-tight">Advent</span>
          </Link>
          <div className="flex items-center gap-1">
            {isSabbath && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                <Sun className="h-3 w-3" /> Sabbath
              </span>
            )}
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
        {isSabbath && (
          <div className="border-t bg-accent/60 px-4 py-2 text-center text-sm text-accent-foreground">
            🕯️ Happy Sabbath — a blessed rest to you and your family.
          </div>
        )}
      </header>
      <main className={fullBleed ? "" : "mx-auto max-w-2xl px-3 py-4 sm:px-4"}>{children}</main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex max-w-2xl items-center justify-around">
          {tabs.map((t) => {
            const active = path === t.to;
            const Icon = t.icon;
            return (
              <Link key={t.to} to={t.to} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${active ? "text-primary" : "text-muted-foreground"}`}>
                <Icon className={`h-5 w-5 ${active ? "fill-current/10" : ""}`} />
                <span>{t.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
