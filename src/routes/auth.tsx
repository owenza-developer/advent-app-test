import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Check, X, Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — AdventNet" },
      { name: "description", content: "Sign in to AdventNet, the social network built for the worldwide Adventist family." },
    ],
  }),
  component: AuthPage,
});

function cleanUsername(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [uStatus, setUStatus] = useState<"idle" | "checking" | "ok" | "taken" | "short">("idle");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/" });
    });
  }, [navigate]);

  // Live username availability while typing (signup only)
  useEffect(() => {
    if (mode !== "signup") return;
    if (username.length === 0) { setUStatus("idle"); return; }
    if (username.length < 3) { setUStatus("short"); return; }
    setUStatus("checking");
    const t = setTimeout(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any).rpc("username_available", { _username: username });
      setUStatus(data ? "ok" : "taken");
    }, 350);
    return () => clearTimeout(t);
  }, [username, mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        if (uStatus !== "ok") { toast.error("Pick an available username (3–20 chars)"); setBusy(false); return; }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: name || username, username },
          },
        });
        if (error) throw error;
        toast.success("Welcome to AdventNet!");
        navigate({ to: "/" });
      } else {
        // Username -> email lookup, then password sign-in
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: em, error: rpcErr } = await (supabase as any).rpc("email_for_username", { _username: username });
        if (rpcErr) throw rpcErr;
        if (!em) throw new Error("No account found with that username");
        const { error } = await supabase.auth.signInWithPassword({ email: em as string, password });
        if (error) throw error;
        navigate({ to: "/" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <div className="mx-auto max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-2xl bg-primary text-primary-foreground text-3xl font-bold shadow-lg">
            A
          </div>
          <h1 className="text-3xl font-bold tracking-tight">AdventNet</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            The social home for the worldwide Adventist family.
          </p>
        </div>

        <Card className="p-6 shadow-sm">
          <div className="mb-4 flex rounded-md bg-muted p-1 text-sm">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`flex-1 rounded py-1.5 font-medium transition ${mode === "signin" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >Sign in</button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`flex-1 rounded py-1.5 font-medium transition ${mode === "signup" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >Create account</button>
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <div>
                <Label htmlFor="name">Full name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required />
              </div>
            )}
            <div>
              <Label htmlFor="username">Username</Label>
              <div className="relative">
                <Input
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(cleanUsername(e.target.value))}
                  placeholder={mode === "signup" ? "pick_a_username" : "your_username"}
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  minLength={3}
                  maxLength={20}
                />
                {mode === "signup" && username.length >= 3 && (
                  <span className="absolute right-2 top-1/2 -translate-y-1/2">
                    {uStatus === "checking" && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                    {uStatus === "ok" && <Check className="h-4 w-4 text-primary" />}
                    {uStatus === "taken" && <X className="h-4 w-4 text-destructive" />}
                  </span>
                )}
              </div>
              {mode === "signup" && (
                <p className={`mt-1 text-xs ${uStatus === "taken" ? "text-destructive" : "text-muted-foreground"}`}>
                  {uStatus === "taken" ? "That username is taken." :
                   uStatus === "ok" ? "Username is available." :
                   uStatus === "short" ? "Min 3 characters." :
                   "Letters, numbers, underscore. 3–20 chars."}
                </p>
              )}
            </div>
            {mode === "signup" && (
              <div>
                <Label htmlFor="email">Email (for account recovery only)</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
            )}
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>
        </Card>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          By continuing, you agree to use AdventNet respectfully and in the spirit of Christian fellowship.
        </p>
      </div>
    </div>
  );
}
