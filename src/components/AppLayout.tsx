import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Home, LogOut, User as UserIcon, Sun, Sparkles, Film, Bookmark, MessageSquare,
  Users as UsersIcon, Building2, MoreHorizontal, Search,
} from "lucide-react";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSabbath } from "@/lib/useSabbath";
import { NotificationsBell } from "@/components/NotificationsBell";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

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
    <div className="min-h-dvh bg-muted/30 text-foreground pb-20">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground text-lg font-bold shadow-sm shadow-primary/20">
              A
            </div>
            <span className="text-xl font-bold tracking-tight text-foreground">AdventNet</span>
          </Link>

          <div className="ml-auto flex items-center gap-1">
            <Link
              to="/people"
              className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Search people"
            >
              <Search className="h-5 w-5" />
            </Link>
            <NotificationsBell />

            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="More"
                className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <MoreHorizontal className="h-5 w-5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Explore</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => navigate({ to: "/saved" })}>
                  <Bookmark className="mr-2 h-4 w-4" /> Saved
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/organizations" })}>
                  <Building2 className="mr-2 h-4 w-4" /> Organizations
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/people" })}>
                  <UsersIcon className="mr-2 h-4 w-4" /> People
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={toggle}>
                  <Sun className={`mr-2 h-4 w-4 ${isSabbath ? "text-amber-500" : ""}`} />
                  {isSabbath ? "Turn off Sabbath mode" : "Sabbath mode"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {isSabbath && (
          <div className="border-t bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            🕯️ Happy Sabbath — a blessed rest to you and your family.
          </div>
        )}
      </header>

      <main className={fullBleed ? "" : "mx-auto max-w-2xl px-0 py-3 sm:px-4"}>{children}</main>

      {path !== "/advent-ai" && (
        <Link
          to="/advent-ai"
          aria-label="Advent AI"
          className="fixed right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 hover:scale-105 transition-transform"
          style={{ bottom: `calc(5rem + env(safe-area-inset-bottom))` }}
        >
          <Sparkles className="h-6 w-6" />
        </Link>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-border/60 bg-card/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-2xl items-center justify-around">
          {tabs.map((t) => {
            const active = path === t.to;
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                className={`relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold transition-colors ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-primary" />}
                <Icon className={`h-6 w-6 ${active ? "" : "stroke-[1.75]"}`} />
                <span>{t.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
