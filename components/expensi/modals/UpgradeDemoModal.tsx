"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "../ToastProvider";

/** Turn the demo into a real account. The same account id is kept, so everything entered stays. */
export function UpgradeDemoModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { upgradeDemo } = useAuth();
  const { addToast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await upgradeDemo(name, email, password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    addToast({ title: "Account created", description: "Your demo data is now saved to your account.", type: "success" });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-xl">Keep what you have entered</DialogTitle>
          <DialogDescription>Create an account and the groups, friends and expenses in this demo stay with you.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="up-name">Full name</Label>
            <Input id="up-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="up-email">Email</Label>
            <Input id="up-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="up-password">Password</Label>
            <Input
              id="up-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="up-password-rule"
              required
            />
            <p id="up-password-rule" className="text-sm text-muted-foreground">
              At least 8 characters, with a letter and a number.
            </p>
          </div>
          {error && (
            <p role="alert" className="rounded-[10px] bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? "Creating your account…" : "Create account and keep data"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
