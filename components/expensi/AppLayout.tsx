"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Receipt,
  Users,
  FolderOpen,
  Bell,
  Settings,
  LogOut,
  Plus,
  Sun,
  Moon,
  Monitor,
  BarChart3,
  Database,
  ArrowRightLeft,
  MoreHorizontal,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { cn } from "@/lib/utils";
import { useTheme } from "./ThemeProvider";
import { PersonAvatar } from "./Bits";
import { Logo } from "./Logo";
import { AddExpenseModal } from "./modals/AddExpenseModal";
import { SettleUpModal } from "./modals/SettleUpModal";
import { UpgradeDemoModal } from "./modals/UpgradeDemoModal";
import { KeyboardShortcuts } from "./KeyboardShortcuts";

const navItems = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "Expenses", href: "/expenses", icon: Receipt },
  { name: "Groups", href: "/groups", icon: FolderOpen },
  { name: "Friends", href: "/friends", icon: Users },
  { name: "Analytics", href: "/analytics", icon: BarChart3 },
  { name: "Activity", href: "/activity", icon: Bell },
  { name: "SQL Lab", href: "/sql-lab", icon: Database },
];
const PHONE_TABS = navItems.slice(0, 4);

export function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, logout } = useAuth();
  const { notifications, isReady, loadError, refresh } = useExpenses();
  const { theme, setTheme } = useTheme();
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isSettleUpOpen, setIsSettleUpOpen] = useState(false);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  // The proxy already blocks signed-out visits; this covers a session that ends while the page is open.
  useEffect(() => {
    if (!isLoading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [isLoading, user, router, pathname]);

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  const themeItems = [
    { value: "light" as const, label: "Light", icon: Sun },
    { value: "dark" as const, label: "Dark", icon: Moon },
    { value: "system" as const, label: "Match system", icon: Monitor },
  ];

  const accountMenu = (
    <DropdownMenuContent align="end" side="top" className="w-60">
      <DropdownMenuLabel className="font-normal">
        <span className="block font-semibold">{user?.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{user?.isDemo ? "Demo account" : user?.email}</span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link href="/account">
          <Settings className="size-4" aria-hidden /> Account settings
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Appearance</DropdownMenuLabel>
      {themeItems.map((t) => (
        <DropdownMenuItem key={t.value} onClick={() => setTheme(t.value)}>
          <t.icon className="size-4" aria-hidden /> {t.label}
          {theme === t.value && <Check className="ml-auto size-4" aria-label="Selected" />}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={handleLogout}>
        <LogOut className="size-4" aria-hidden /> {user?.isDemo ? "End demo" : "Log out"}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
    <div className="min-h-dvh bg-background">
      {/* Desktop sidebar: on the page ground, labelled, product named at the top. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col px-4 pb-4 pt-6 lg:flex" aria-label="Main">
        <Link href="/dashboard" className="flex items-center gap-2.5 rounded-full px-2 py-1" aria-label="Expensi overview">
          <Logo className="size-8" />
          <span className="text-lg font-bold tracking-[-0.02em]">Expensi</span>
        </Link>

        <div className="mt-6 grid gap-2">
          <Button onClick={() => setIsAddExpenseOpen(true)} className="w-full justify-start" disabled={!isReady}>
            <Plus className="size-4" aria-hidden /> Add an expense
          </Button>
          <Button variant="outline" onClick={() => setIsSettleUpOpen(true)} className="w-full justify-start" disabled={!isReady}>
            <ArrowRightLeft className="size-4" aria-hidden /> Settle up
          </Button>
        </div>

        <nav className="mt-6 grid gap-0.5" aria-label="Sections">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-full px-3.5 text-[15px] transition-colors",
                  active ? "bg-sidebar-accent font-semibold text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <item.icon className={cn("size-[18px]", active && "text-expensi")} strokeWidth={1.75} aria-hidden />
                {item.name}
                {item.href === "/activity" && unreadCount > 0 && (
                  <span className="ml-auto rounded-full bg-tint px-2 text-xs font-semibold text-tint-ink" aria-label={`${unreadCount} unread`}>
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto">
          {user?.isDemo && (
            <div className="mb-3 rounded-[16px] bg-tint p-4 text-tint-ink">
              <p className="text-sm font-semibold">You are in a demo</p>
              <p className="mt-1 text-sm">Sample data, gone in 24 hours. Keep it by creating an account.</p>
              <Button size="sm" className="mt-3 w-full" onClick={() => setIsUpgradeOpen(true)}>
                Keep my data
              </Button>
            </div>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex w-full items-center gap-3 rounded-full p-1.5 pr-3 text-left hover:bg-sidebar-accent/60" aria-label="Account and appearance">
                <PersonAvatar id={user?.id ?? "me"} name={user?.name ?? "?"} size="sm" className="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{user?.name ?? " "}</span>
                  <span className="block truncate text-xs text-muted-foreground">{user?.isDemo ? "Demo account" : user?.email}</span>
                </span>
                <MoreHorizontal className="size-4 text-muted-foreground" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            {accountMenu}
          </DropdownMenu>
        </div>
      </aside>

      {/* Phone and tablet top bar. */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-background px-4 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2" aria-label="Expensi overview">
          <Logo className="size-7" />
          <span className="font-bold tracking-[-0.02em]">Expensi</span>
        </Link>
        <div className="flex items-center gap-1.5">
          <Button size="sm" onClick={() => setIsAddExpenseOpen(true)} disabled={!isReady}>
            <Plus className="size-4" aria-hidden /> Add
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-full p-0.5" aria-label="Account and appearance">
                <PersonAvatar id={user?.id ?? "me"} name={user?.name ?? "?"} size="sm" className="size-9" />
              </button>
            </DropdownMenuTrigger>
            {accountMenu}
          </DropdownMenu>
        </div>
      </header>

      <div className="lg:pl-[248px]">
        {user?.isDemo && (
          <div className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-[16px] bg-tint px-4 py-3 text-sm text-tint-ink lg:hidden">
            <span>Demo with sample data.</span>
            <button className="font-semibold underline underline-offset-4" onClick={() => setIsUpgradeOpen(true)}>
              Keep my data
            </button>
          </div>
        )}
        <main className="mx-auto max-w-[1240px] px-4 pb-28 pt-4 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">
          {user && !isReady && loadError ? (
            <div role="alert" className="mx-auto mt-16 max-w-md rounded-[20px] bg-card p-6 text-center">
              <p className="text-lg font-semibold">Your data did not load</p>
              <p className="mt-1 text-sm text-muted-foreground">{loadError}</p>
              <Button className="mt-4" onClick={() => void refresh()}>
                Try again
              </Button>
            </div>
          ) : !user || !isReady ? (
            <div role="status" className="grid gap-4" aria-label="Loading your data">
              <div className="h-9 w-56 animate-pulse rounded-full bg-secondary" />
              <div className="h-40 animate-pulse rounded-[20px] bg-card" />
              <div className="grid gap-4 md:grid-cols-2">
                <div className="h-64 animate-pulse rounded-[20px] bg-card" />
                <div className="h-64 animate-pulse rounded-[20px] bg-card" />
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Phone bottom bar: the four places used most, plus everything else in "More". */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Sections"
      >
        {PHONE_TABS.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn("flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold", active ? "text-expensi" : "text-muted-foreground")}
            >
              <item.icon className="size-5" strokeWidth={1.75} aria-hidden />
              {item.name}
            </Link>
          );
        })}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold",
                navItems.slice(4).some((i) => isActive(i.href)) || isActive("/account") ? "text-expensi" : "text-muted-foreground",
              )}
            >
              <MoreHorizontal className="size-5" aria-hidden />
              More
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-56">
            <DropdownMenuItem onClick={() => setIsSettleUpOpen(true)}>
              <ArrowRightLeft className="size-4" aria-hidden /> Settle up
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {navItems.slice(4).map((item) => (
              <DropdownMenuItem key={item.href} asChild>
                <Link href={item.href}>
                  <item.icon className="size-4" aria-hidden /> {item.name}
                  {item.href === "/activity" && unreadCount > 0 && <span className="ml-auto text-xs font-semibold text-expensi">{unreadCount} new</span>}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem asChild>
              <Link href="/account">
                <Settings className="size-4" aria-hidden /> Account settings
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>

      {isReady && (
        <>
          <AddExpenseModal open={isAddExpenseOpen} onOpenChange={setIsAddExpenseOpen} />
          <SettleUpModal open={isSettleUpOpen} onOpenChange={setIsSettleUpOpen} />
        </>
      )}
      <UpgradeDemoModal open={isUpgradeOpen} onOpenChange={setIsUpgradeOpen} />
      <KeyboardShortcuts onAddExpense={() => setIsAddExpenseOpen(true)} onSettleUp={() => setIsSettleUpOpen(true)} />
    </div>
  );
}
