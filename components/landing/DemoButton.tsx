"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

/** Starts a throwaway demo account (or opens the app if already signed in). */
export function DemoButton({ label = "Try the demo", size = "lg", variant = "default", className }: {
  label?: string;
  size?: "default" | "sm" | "lg";
  variant?: "default" | "outline" | "secondary";
  className?: string;
}) {
  const router = useRouter();
  const { user, startDemo } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    if (user) return router.push("/dashboard");
    setBusy(true);
    setError(null);
    const res = await startDemo();
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.push("/dashboard");
  };

  return (
    <span className="inline-flex flex-col">
      <Button size={size} variant={variant} onClick={go} disabled={busy} className={className}>
        {busy ? "Setting up…" : user ? "Open the app" : label}
      </Button>
      {error && (
        <span role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
