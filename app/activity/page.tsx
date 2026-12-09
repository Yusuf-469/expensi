"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { EmptyNote, PageHeader, PersonAvatar } from "@/components/expensi/Bits";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import type { ActivityType } from "@/types";
import { cn, formatMoneyShort, formatRelativeDate } from "@/lib/utils";

export default function ActivityPage() {
  return (
    <AppLayout>
      <ActivityScreen />
    </AppLayout>
  );
}

const FILTERS: { value: "all" | "expenses" | "payments" | "people"; label: string; types: ActivityType[] | null }[] = [
  { value: "all", label: "Everything", types: null },
  { value: "expenses", label: "Expenses", types: ["expense_created", "expense_updated", "expense_deleted"] },
  { value: "payments", label: "Payments", types: ["settlement"] },
  { value: "people", label: "Friends and groups", types: ["friend_added", "group_created", "group_joined"] },
];

function dayLabel(iso: string) {
  const r = formatRelativeDate(iso);
  if (r === "Today" || r === "Yesterday") return r;
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: sameYear ? undefined : "numeric" });
}

function ActivityScreen() {
  const { user } = useAuth();
  const { activities, notifications, markNotificationRead, markAllNotificationsRead, deleteNotification, clearActivity } = useExpenses();
  const me = user!;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
  const [confirmClear, setConfirmClear] = useState(false);
  const unread = notifications.filter((n) => !n.read);

  const days = useMemo(() => {
    const types = FILTERS.find((f) => f.value === filter)!.types;
    const list = activities.filter((a) => !types || types.includes(a.type));
    const out: { label: string; items: typeof list }[] = [];
    for (const a of list) {
      const label = dayLabel(a.createdAt);
      const last = out[out.length - 1];
      if (last?.label === label) last.items.push(a);
      else out.push({ label, items: [a] });
    }
    return out;
  }, [activities, filter]);

  return (
    <>
      <PageHeader
        title="Activity"
        finding={unread.length ? `${unread.length} unread ${unread.length === 1 ? "notification" : "notifications"}.` : "Everything that happened in your groups and with your friends."}
      >
        {unread.length > 0 && (
          <Button variant="outline" onClick={markAllNotificationsRead}>
            Mark all as read
          </Button>
        )}
        {activities.length > 0 &&
          (confirmClear ? (
            <>
              <Button
                variant="destructive"
                onClick={() => {
                  clearActivity();
                  setConfirmClear(false);
                }}
              >
                Clear history
              </Button>
              <Button variant="ghost" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmClear(true)}>
              Clear history
            </Button>
          ))}
      </PageHeader>

      {notifications.length > 0 && (
        <section className="mb-4 rounded-[20px] bg-card p-3 sm:p-4" aria-labelledby="notif-h">
          <h2 id="notif-h" className="px-2 pb-2 pt-1 text-lg font-semibold">
            Notifications
          </h2>
          <ul className="grid grid-cols-1 gap-1">
            {notifications.slice(0, 8).map((n) => (
              <li key={n.id} className={cn("flex min-h-14 items-center gap-3 rounded-[14px] px-3 py-2", !n.read && "bg-tint/60")}>
                <span className={cn("size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-expensi")} aria-hidden />
                <button className="min-w-0 flex-1 text-left text-sm" onClick={() => markNotificationRead(n.id)} aria-label={`${n.title}. ${n.message}${n.read ? "" : ". Mark as read"}`}>
                  <span className="block font-semibold">{n.title}</span>
                  <span className="block text-muted-foreground">
                    {n.message} · {formatRelativeDate(n.createdAt)}
                  </span>
                </button>
                <Button variant="ghost" size="icon-sm" onClick={() => deleteNotification(n.id)} aria-label={`Dismiss ${n.title}`}>
                  <X className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Show">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            role="radio"
            aria-checked={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-semibold", filter === f.value ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:text-foreground")}
          >
            {f.label}
          </button>
        ))}
      </div>

      {days.length === 0 ? (
        <EmptyNote title={activities.length === 0 ? "Nothing has happened yet" : "Nothing of this kind yet"}>
          Expenses, payments and new groups appear here as they happen.
        </EmptyNote>
      ) : (
        <div className="grid grid-cols-1 gap-5 rounded-[20px] bg-card p-3 sm:p-5">
          {days.map((d) => (
            <section key={d.label} aria-label={d.label}>
              <h2 className="px-2 pb-1 text-sm font-semibold text-muted-foreground">{d.label}</h2>
              <ul className="grid grid-cols-1 gap-1">
                {d.items.map((a) => (
                  <li key={a.id} className="flex min-h-14 items-center gap-3 px-2 py-1.5">
                    <PersonAvatar id={a.userId} name={a.user.name} size="sm" className="size-9" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-semibold">{a.userId === me.id ? "You" : a.user.name}</span> {a.description}
                      <span className="block text-xs text-muted-foreground">
                        {new Date(a.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                      </span>
                    </span>
                    {a.metadata?.amount !== undefined && (
                      <span className={cn("text-sm font-semibold tabular-nums", a.type === "settlement" && "text-positive", a.type === "expense_deleted" && "text-muted-foreground line-through")}>
                        {formatMoneyShort(a.metadata.amount, a.metadata.currency ?? me.defaultCurrency)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
