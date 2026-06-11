import { Link, useNavigate } from "@tanstack/react-router";
import { Home, LogOut, User as UserIcon, Sun, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSabbath } from "@/lib/useSabbath";

export function AppLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { isSabbath } = useSabbath();

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/70">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground font-bold">
              A
            </div>
            <span className="text-lg font-semibold tracking-tight">Advent</span>
          </Link>
          <div className="flex items-center gap-1">
            {isSabbath && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                <Sun className="h-3 w-3" /> Sabbath
              </span>
            )}
            <Button asChild variant="ghost" size="icon">
              <Link to="/"><Home className="h-5 w-5" /></Link>
            </Button>
            <Button asChild variant="ghost" size="icon">
              <Link to="/advent-ai"><Sparkles className="h-5 w-5" /></Link>
            </Button>
            <Button asChild variant="ghost" size="icon">
              <Link to="/profile"><UserIcon className="h-5 w-5" /></Link>
            </Button>
            <Button variant="ghost" size="icon" onClick={signOut}>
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
      <main className="mx-auto max-w-2xl px-3 py-4 sm:px-4">{children}</main>
    </div>
  );
}
