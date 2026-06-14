import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Home, LogOut, User as UserIcon, Sun, Sparkles, Film, Bookmark, MessageSquare, Users as UsersIcon, Building2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSabbath } from "@/lib/useSabbath";
import { NotificationsBell } from "@/components/NotificationsBell";

export function AppLayout({ children, fullBleed = false }: { children: ReactNode; fullBleed?: boolean }) {
  const navigate = useNavigate();
  const { isSabbath, toggle } = useSabbath();
  const path = useRouterState({ select: (s) => s.location.pathname });

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  const tabs = [
    { to: "/", icon: Home, label: "Home" },
    { to: "/reels", icon: Film, label: "Reels" },
    { to: "/groups", icon: UsersIcon, label: "Groups" },
    { to: "/messages", icon: MessageSquare, label: "Chats" },
    { to: "/profile", icon: UserIcon, label: "Me" },
  ] as const;

  return (
    <div className="min-h-screen bg-background text-foreground pb-16">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground font-bold">A</div>
            <span className="text-lg font-semibold tracking-tight">AdventNet</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link to="/people" className="grid h-9 w-9 place-items-center rounded-full hover:bg-accent" aria-label="People"><UsersIcon className="h-5 w-5" /></Link>
            <Link to="/organizations" className="grid h-9 w-9 place-items-center rounded-full hover:bg-accent" aria-label="Organizations"><Building2 className="h-5 w-5" /></Link>
            <Link to="/saved" className="grid h-9 w-9 place-items-center rounded-full hover:bg-accent" aria-label="Saved"><Bookmark className="h-5 w-5" /></Link>
            <Link to="/advent-ai" className="grid h-9 w-9 place-items-center rounded-full hover:bg-accent" aria-label="AI"><Sparkles className="h-5 w-5" /></Link>
            <NotificationsBell />
            <Link to="/messages" className="grid h-9 w-9 place-items-center rounded-full hover:bg-accent" aria-label="Messages"><MessageSquare className="h-5 w-5" /></Link>
            <button onClick={toggle} aria-label="Toggle Sabbath mode"
              className={`grid h-9 w-9 place-items-center rounded-full hover:bg-accent ${isSabbath ? "text-amber-500" : ""}`}>
              <Sun className="h-5 w-5" />
            </button>
              <Sun className="h-5 w-5" />
            </button>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out"><LogOut className="h-5 w-5" /></Button>
          </div>
        </div>
        {isSabbath && (
          <div className="border-t bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            🕯️ Happy Sabbath — a blessed rest to you and your family.
          </div>
        )}
      </header>
      <main className={fullBleed ? "" : "mx-auto max-w-2xl px-3 py-4 sm:px-4"}>{children}</main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-around">
          {tabs.map((t) => {
            const active = path === t.to;
            const Icon = t.icon;
            return (
              <Link key={t.to} to={t.to} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${active ? "text-primary" : "text-muted-foreground"}`}>
                <Icon className="h-5 w-5" />
                <span>{t.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
