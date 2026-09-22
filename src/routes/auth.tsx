import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Check, X, Loader2, Eye, EyeOff } from "lucide-react";
import logo from "@/assets/adventnet-logo.png";
import { CountrySelect } from "@/components/CountrySelect";
import { guessCountryCode, toE164 } from "@/lib/countries";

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
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [uStatus, setUStatus] = useState<"idle" | "checking" | "ok" | "taken" | "short">("idle");
  const [identifier, setIdentifier] = useState("");
  const [country, setCountry] = useState<string | null>(null);
  const [phone, setPhone] = useState("");

  useEffect(() => {
    setCountry((c) => c ?? guessCountryCode());
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/" });
    });
  }, [navigate]);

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
        const e164 = phone.trim() ? toE164(phone, country) : null;
        if (phone.trim() && !e164) { toast.error("Enter a valid phone number for your country"); setBusy(false); return; }
        const { data: signUpData, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: name || username, username },
          },
        });
        if (error) throw error;
        const newUser = signUpData.user;
        if (newUser) {
          if (country) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase.from("profiles") as any).update({ country_code: country }).eq("id", newUser.id);
          }
          if (e164) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase.from("user_phones") as any).upsert(
              { user_id: newUser.id, phone_e164: e164 }, { onConflict: "user_id" },
            );
          }
        }
        toast.success("Welcome to AdventNet!");
        navigate({ to: "/" });
      } else {
        const raw = identifier.trim();
        if (!raw) throw new Error("Enter your username, email or phone number");
        const lookup = /^[+\d][\d\s()-]+$/.test(raw) ? (toE164(raw, country) ?? raw) : raw;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: em, error: rpcErr } = await (supabase as any).rpc("email_for_identifier", { _identifier: lookup });
        if (rpcErr) throw rpcErr;
        const loginEmail = (em as string | null) ?? (raw.includes("@") ? raw : null);
        if (!loginEmail) throw new Error("No account found with those details");
        const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
        if (error) throw error;
        navigate({ to: "/" });
      }

    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  const field =
    "h-12 rounded-xl border-0 bg-muted/70 px-4 text-[15px] shadow-none focus-visible:ring-2 focus-visible:ring-primary/40";

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-primary/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-20 h-80 w-80 rounded-full bg-primary/15 blur-3xl" />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6 py-10">
        <div className="mb-8 text-center">
          <img src={logo} alt="AdventNet" className="mx-auto mb-4 h-20 w-20 rounded-3xl object-contain lift" />
          <h1 className="text-3xl font-bold tracking-tight grad-text">AdventNet</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            The social home for the worldwide Adventist family.
          </p>
        </div>

        <div className="rounded-3xl bg-card/80 p-6 backdrop-blur-xl lift">
          <div className="mb-5 flex rounded-full bg-muted p-1 text-sm">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 rounded-full py-2 font-semibold transition ${
                  mode === m ? "bg-card text-foreground soft-shadow" : "text-muted-foreground"
                }`}
              >
                {m === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <Input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" required />
            )}

            {mode === "signin" ? (
              <Input
                className={field}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Username, email or phone"
                autoCapitalize="none"
                autoCorrect="off"
                required
              />
            ) : (
              <>
                <div className="relative">
                  <Input
                    className={field}
                    value={username}
                    onChange={(e) => setUsername(cleanUsername(e.target.value))}
                    placeholder="Username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    required
                    minLength={3}
                    maxLength={20}
                  />
                  {username.length >= 3 && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2">
                      {uStatus === "checking" && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                      {uStatus === "ok" && <Check className="h-4 w-4 text-emerald-500" />}
                      {uStatus === "taken" && <X className="h-4 w-4 text-destructive" />}
                    </span>
                  )}
                </div>
                <p className={`-mt-1 px-1 text-xs ${uStatus === "taken" ? "text-destructive" : "text-muted-foreground"}`}>
                  {uStatus === "taken" ? "That username is taken."
                    : uStatus === "ok" ? "Username is available."
                    : uStatus === "short" ? "Min 3 characters."
                    : "Letters, numbers, underscore. 3–20 chars."}
                </p>

                <Input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (for recovery)" required />

                <CountrySelect value={country} onChange={setCountry} />

                <Input
                  className={field}
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone number (optional)"
                  autoComplete="tel"
                />
              </>
            )}


            <div className="relative">
              <Input
                className={`${field} pr-12`}
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                minLength={6}
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <Button
              type="submit"
              disabled={busy}
              className="h-12 w-full rounded-xl text-[15px] font-semibold grad-brand text-white border-0 lift hover:opacity-95"
            >
              {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          By continuing, you agree to use AdventNet respectfully and in the spirit of Christian fellowship.
        </p>
      </div>
    </div>
  );
}
