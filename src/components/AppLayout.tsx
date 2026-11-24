import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Home, LogOut, User as UserIcon, Sun, Moon, MonitorSmartphone, Sparkles, Film,
  Bookmark, MessageSquare, Users as UsersIcon, Building2, MoreHorizontal, Search, CalendarDays,
  BadgeCheck, ShieldCheck, BookOpen, Music4, Radio, Church,
} from "lucide-react";

import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSabbath } from "@/lib/useSabbath";
import { useTheme } from "@/lib/useTheme";
import { usePresence } from "@/lib/usePresence";
import { usePlatformRole } from "@/lib/official";

import { NotificationsBell } from "@/components/NotificationsBell";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import logo from "@/assets/adventnet-logo.png";

export function AppLayout({ children, fullBleed = false }: { children: ReactNode; fullBleed?: boolean }) {
  const navigate = useNavigate();
  const { isSabbath, toggle } = useSabbath();
  const { mode, cycle } = useTheme();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUid(s?.user?.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);
  usePresence(uid);

  // Enforce suspensions, bans and forced sign-outs set by administrators.
  useEffect(() => {
    if (!uid) return;
    supabase.from("user_moderation").select("status, suspended_until, force_logout_at").eq("user_id", uid).maybeSingle()
      .then(async ({ data }) => {
        if (!data) return;
        const { data: u } = await supabase.auth.getUser();
        const signedInAt = u.user?.last_sign_in_at ? new Date(u.user.last_sign_in_at).getTime() : 0;
        const suspended = data.status === "suspended" && (!data.suspended_until || new Date(data.suspended_until) > new Date());
        const forced = data.force_logout_at && new Date(data.force_logout_at).getTime() > signedInAt;
        if (forced && !suspended && data.status !== "banned") {
          await supabase.auth.signOut();
          navigate({ to: "/auth" });
        } else if (data.status === "banned" || suspended) {
          navigate({ to: "/appeal" });
        }
      });
  }, [uid, navigate]);
  const { isPlatformAdmin } = usePlatformRole(uid);


  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  const tabs = [
    { to: "/", icon: Home, label: "Home" },
    { to: "/reels", icon: Film, label: "Reels" },
    { to: "/events", icon: CalendarDays, label: "Events" },
    { to: "/messages", icon: MessageSquare, label: "Chats" },
    { to: "/profile", icon: UserIcon, label: "Me" },
  ] as const;

  const ThemeIcon = mode === "dark" ? Moon : mode === "system" ? MonitorSmartphone : Sun;

  return (
    <div className="min-h-dvh text-foreground pb-24">
      <header className="sticky top-0 z-30 bg-card/70 backdrop-blur-xl supports-[backdrop-filter]:bg-card/60 border-b border-border/40">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="AdventNet" className="h-9 w-9 rounded-2xl soft-shadow" />
            <span className="text-xl font-bold tracking-tight grad-text">AdventNet</span>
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
              <DropdownMenuContent align="end" className="w-56 rounded-2xl border-border/40 soft-shadow">
                <DropdownMenuLabel>Explore</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => navigate({ to: "/plus" })}>
                  <Sparkles className="mr-2 h-4 w-4" /> AdventNet Plus
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/live" })}>
                  <Radio className="mr-2 h-4 w-4 text-rose-500" /> Live
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/resources" })}>
                  <Sparkles className="mr-2 h-4 w-4" /> Resources
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/bible" })}>
                  <BookOpen className="mr-2 h-4 w-4" /> Bible
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/quiz" })}>
                  <Music4 className="mr-2 h-4 w-4" /> Bible Game
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/groups" })}>
                  <UsersIcon className="mr-2 h-4 w-4" /> Groups
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/saved" })}>
                  <Bookmark className="mr-2 h-4 w-4" /> Saved
                </DropdownMenuItem>

                <DropdownMenuItem onClick={() => navigate({ to: "/organizations" })}>
                  <Building2 className="mr-2 h-4 w-4" /> Organizations
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/churches" })}>
                  <Church className="mr-2 h-4 w-4" /> Churches
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/conferences" })}>
                  <Building2 className="mr-2 h-4 w-4" /> Conferences
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ to: "/people" })}>
                  <UsersIcon className="mr-2 h-4 w-4" /> People
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Official</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => navigate({ to: "/official" })}>
                  <BadgeCheck className="mr-2 h-4 w-4" /> Official account request
                </DropdownMenuItem>
                {isPlatformAdmin && (
                  <DropdownMenuItem onClick={() => navigate({ to: "/admin" })}>
                    <ShieldCheck className="mr-2 h-4 w-4 text-amber-500" /> Admin dashboard
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />

                <DropdownMenuItem onClick={cycle}>
                  <ThemeIcon className="mr-2 h-4 w-4" />
                  Theme: {mode.charAt(0).toUpperCase() + mode.slice(1)}
                </DropdownMenuItem>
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
          <div className="bg-amber-50/80 dark:bg-amber-950/40 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:text-amber-200">
            🕯️ Happy Sabbath — a blessed rest to you and your family.
          </div>
        )}
      </header>

      <main className={fullBleed ? "" : "mx-auto max-w-2xl px-0 py-3 sm:px-4"}>{children}</main>

      {!(path === "/advent-ai" || path.startsWith("/messages/") || path.startsWith("/call/")) && (
        <Link
          to="/advent-ai"
          aria-label="Advent AI"
          className="fixed right-3 z-20 grid h-12 w-12 place-items-center rounded-full grad-brand text-white/95 opacity-90 lift transition-transform hover:scale-105"
          style={{ bottom: `calc(7.5rem + env(safe-area-inset-bottom))` }}
        >
          <Sparkles className="h-5 w-5" />
        </Link>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-card/80 backdrop-blur-xl supports-[backdrop-filter]:bg-card/70 border-t border-border/40 pb-[env(safe-area-inset-bottom)]">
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
                {active && <span className="absolute top-0 h-0.5 w-10 rounded-b-full grad-brand" />}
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
