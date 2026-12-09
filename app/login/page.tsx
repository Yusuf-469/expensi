"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Logo } from "@/components/expensi/Logo";
import { useAuth } from "@/contexts/AuthContext";
import { CURRENCIES, type CurrencyCode } from "@/types";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

/** Only allow redirects back into this app, never to another site. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const { login, signup, startDemo } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">(params.get("mode") === "signup" ? "signup" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"form" | "demo" | null>(null);
  const next = safeNext(params.get("next"));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy("form");
    const res = mode === "login" ? await login(email, password) : await signup(name, email, password, currency);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    router.replace(next);
  };

  const demo = async () => {
    setError(null);
    setBusy("demo");
    const res = await startDemo();
    setBusy(null);
    if (!res.ok) return setError(res.error);
    router.replace("/dashboard");
  };

  const switchMode = (m: "login" | "signup") => {
    setMode(m);
    setError(null);
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="flex items-center gap-2 self-start" aria-label="Expensi home">
          <Logo className="size-8" />
          <span className="text-lg font-bold tracking-[-0.02em]">Expensi</span>
        </Link>

        <div className="mx-auto my-auto w-full max-w-[400px] py-10">
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em]">{mode === "login" ? "Log in to Expensi" : "Create your account"}</h1>
          <p className="mt-2 text-muted-foreground">
            {mode === "login" ? "Pick up where your groups left off." : "Free. Split your first bill in a minute."}
          </p>

          <div className="mt-6 inline-flex w-full rounded-full bg-secondary p-1" role="tablist" aria-label="Log in or sign up">
            {(["login", "signup"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={cn("h-10 flex-1 rounded-full text-sm font-semibold", mode === m ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {m === "login" ? "Log in" : "Sign up"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
            {mode === "signup" && (
              <div className="grid gap-2">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby={mode === "signup" ? "pw-rule" : undefined}
                  className="pr-12"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </div>
              {mode === "signup" && (
                <p id="pw-rule" className="text-sm text-muted-foreground">
                  At least 8 characters, with a letter and a number.
                </p>
              )}
            </div>
            {mode === "signup" && (
              <div className="grid gap-2">
                <Label htmlFor="currency">Your currency</Label>
                <Select value={currency} onValueChange={(v) => setCurrency(v as CurrencyCode)}>
                  <SelectTrigger id="currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.symbol} {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-[10px] bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" disabled={busy !== null}>
              {busy === "form" ? (mode === "login" ? "Logging in…" : "Creating account…") : mode === "login" ? "Log in" : "Create account"}
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3 text-sm text-muted-foreground" aria-hidden>
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>

          <Button variant="secondary" size="lg" className="w-full" onClick={demo} disabled={busy !== null}>
            {busy === "demo" ? "Setting up the demo…" : "Try the demo, no sign-up"}
          </Button>
          <p className="mt-3 text-center text-sm text-muted-foreground">A private sandbox with sample groups and bills. It is deleted after 24 hours.</p>
        </div>
      </main>

      {/* A real slice of the product: one group's settle-up, as the app draws it. */}
      <aside className="hidden flex-col justify-center bg-tint p-12 text-tint-ink lg:flex" aria-label="What Expensi does">
        <div className="mx-auto w-full max-w-[460px]">
          <p className="text-[40px] font-semibold leading-[1.05] tracking-[-0.03em]">Five people. Twelve bills. Three payments.</p>
          <p className="mt-4 text-lg">Expensi nets out who owes whom and settles a whole group in the fewest transfers.</p>
          <div className="mt-10 rounded-[20px] bg-card p-6 text-foreground" data-ui>
            <p className="text-sm text-muted-foreground">Goa, December · settle everything in</p>
            <p className="mt-1 text-[56px] font-semibold leading-none tracking-[-0.04em] tabular-nums">3</p>
            <ol className="mt-5 grid gap-2 text-sm">
              {[
                ["Meera", "Kabir", "₹9,412"],
                ["Dev", "Aanya", "₹6,180"],
                ["Rohan", "Kabir", "₹2,964"],
              ].map(([a, b, amt]) => (
                <li key={a} className="flex items-center justify-between rounded-[12px] bg-raised px-4 py-3">
                  <span>
                    <span className="font-semibold">{a}</span> pays <span className="font-semibold">{b}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{amt}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </aside>
    </div>
  );
}
