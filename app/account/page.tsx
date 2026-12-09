"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, PersonAvatar } from "@/components/expensi/Bits";
import { UpgradeDemoModal } from "@/components/expensi/modals/UpgradeDemoModal";
import { useTheme } from "@/components/expensi/ThemeProvider";
import { useToast } from "@/components/expensi/ToastProvider";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { CURRENCIES, type CurrencyCode } from "@/types";
import { cn, formatDate } from "@/lib/utils";

export default function AccountPage() {
  return (
    <AppLayout>
      <AccountScreen />
    </AppLayout>
  );
}

function Row({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 py-8 first:pt-0 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-10" aria-label={title}>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="rounded-[20px] bg-card p-5 sm:p-6">{children}</div>
    </section>
  );
}

function Alert({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  return (
    <p role={kind === "error" ? "alert" : "status"} className={cn("rounded-[10px] px-3.5 py-2.5 text-sm", kind === "error" ? "bg-destructive/10 text-destructive" : "bg-tint text-tint-ink")}>
      {children}
    </p>
  );
}

function AccountScreen() {
  const router = useRouter();
  const { user, updateUser, changePassword, deleteAccount } = useAuth();
  const data = useExpenses();
  const { theme, setTheme } = useTheme();
  const { addToast } = useToast();
  const me = user!;

  const [name, setName] = useState(me.name);
  const [phone, setPhone] = useState(me.phone ?? "");
  const [currency, setCurrency] = useState<CurrencyCode>(me.defaultCurrency);
  const [profileMsg, setProfileMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const [confirmText, setConfirmText] = useState("");
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const res = await updateUser({ name, phone, defaultCurrency: currency });
    setSavingProfile(false);
    setProfileMsg(res.ok ? { kind: "ok", text: "Saved." } : { kind: "error", text: res.error });
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.next !== pw.confirm) return setPwMsg({ kind: "error", text: "The new passwords do not match." });
    setSavingPw(true);
    const res = await changePassword(pw.current, pw.next);
    setSavingPw(false);
    if (!res.ok) return setPwMsg({ kind: "error", text: res.error });
    setPw({ current: "", next: "", confirm: "" });
    setPwMsg({ kind: "ok", text: "Password changed." });
  };

  const exportData = () => {
    const { expenses, friends, groups, settlements, activities } = data;
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), account: { name: me.name, email: me.email, currency: me.defaultCurrency }, expenses, friends, groups, settlements, activities }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: `expensi-data-${new Date().toISOString().slice(0, 10)}.json` }).click();
    URL.revokeObjectURL(url);
    addToast({ title: "Export ready", description: "Your data was downloaded as a JSON file.", type: "success" });
  };

  const removeAccount = async () => {
    const res = await deleteAccount();
    if (!res.ok) return setDeleteMsg(res.error);
    // Remove this account's data from this browser too.
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`expensi:${me.id}:`))
      .forEach((k) => localStorage.removeItem(k));
    router.push("/");
  };

  return (
    <>
      <PageHeader title="Account settings" finding={me.isDemo ? "This is a demo account. Create a real account to keep its data." : `Signed in as ${me.email}, member since ${formatDate(me.createdAt)}.`} />

      <div className="divide-y divide-border">
        <Row title="Profile" description="Your name is what friends see on shared bills.">
          <form onSubmit={saveProfile} className="grid gap-4" noValidate>
            <div className="flex items-center gap-4">
              <PersonAvatar id={me.id} name={name || me.name} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-semibold">{name || me.name}</p>
                <p className="truncate text-sm text-muted-foreground">{me.isDemo ? "Demo account" : me.email}</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="ac-name">Full name</Label>
                <Input id="ac-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ac-phone">Phone</Label>
                <Input id="ac-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" />
              </div>
            </div>
            <div className="grid gap-2 sm:max-w-[calc(50%-0.5rem)]">
              <Label htmlFor="ac-cur">Default currency</Label>
              <Select value={currency} onValueChange={(v) => setCurrency(v as CurrencyCode)}>
                <SelectTrigger id="ac-cur">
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
            {profileMsg && <Alert kind={profileMsg.kind}>{profileMsg.text}</Alert>}
            <Button type="submit" className="justify-self-start" disabled={savingProfile}>
              {savingProfile ? "Saving…" : "Save profile"}
            </Button>
          </form>
        </Row>

        <Row title="Appearance" description="Light, dark, or follow your device.">
          <div className="inline-flex rounded-full bg-secondary p-1" role="radiogroup" aria-label="Theme">
            {(["light", "dark", "system"] as const).map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={theme === t}
                onClick={() => setTheme(t)}
                className={cn("h-9 rounded-full px-4 text-sm font-semibold", theme === t ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {t === "system" ? "Match device" : t === "light" ? "Light" : "Dark"}
              </button>
            ))}
          </div>
        </Row>

        <Row title="Password" description={me.isDemo ? "A demo has no password. Create an account to set one." : "Use at least 8 characters with a letter and a number."}>
          {me.isDemo ? (
            <Button onClick={() => setUpgradeOpen(true)}>Create an account and keep this data</Button>
          ) : (
            <form onSubmit={savePassword} className="grid gap-4" noValidate>
              <div className="grid gap-2">
                <Label htmlFor="pw-cur">Current password</Label>
                <Input id="pw-cur" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="pw-new">New password</Label>
                  <Input id="pw-new" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="pw-confirm">Repeat new password</Label>
                  <Input id="pw-confirm" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
                </div>
              </div>
              {pwMsg && <Alert kind={pwMsg.kind}>{pwMsg.text}</Alert>}
              <Button type="submit" className="justify-self-start" disabled={savingPw || !pw.current || !pw.next}>
                {savingPw ? "Changing…" : "Change password"}
              </Button>
            </form>
          )}
        </Row>

        <Row title="Your data" description="Download everything in this account, or delete the account for good.">
          <div className="grid gap-6">
            <div>
              <p className="text-sm">
                {data.expenses.length} expenses, {data.groups.length} groups, {data.friends.length} friends and {data.settlements.length} payments.
              </p>
              <Button variant="outline" className="mt-3" onClick={exportData}>
                Download my data (JSON)
              </Button>
            </div>
            <div className="rounded-[14px] bg-destructive/5 p-4">
              <p className="font-semibold">Delete account</p>
              <p className="mt-1 text-sm text-muted-foreground">Your login is removed and this browser&apos;s copy of your data is wiped. Type DELETE to confirm.</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Input aria-label="Type DELETE to confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="sm:max-w-[200px]" />
                <Button variant="destructive" disabled={confirmText !== "DELETE"} onClick={removeAccount}>
                  Delete my account
                </Button>
              </div>
              {deleteMsg && <div className="mt-3"><Alert kind="error">{deleteMsg}</Alert></div>}
            </div>
          </div>
        </Row>
      </div>

      <UpgradeDemoModal open={upgradeOpen} onOpenChange={setUpgradeOpen} />
    </>
  );
}
