"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Category } from "@/types";
import { CATEGORY_TINT, cn, formatMoneyShort, getInitials, personTint } from "@/lib/utils";

export function PersonAvatar({ id, name, size = "md", className }: { id: string; name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const sizes = { sm: "size-7 text-[11px]", md: "size-10 text-sm", lg: "size-14 text-lg" };
  return (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold", sizes[size], personTint(id), className)}
    >
      {getInitials(name)}
    </span>
  );
}

export function CategoryChip({ category, className }: { category: Category; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold", CATEGORY_TINT[category], className)}>
      {category}
    </span>
  );
}

/**
 * A money figure with quiet polarity: what you are owed is green with a plus, what you owe is ink with a minus,
 * a zero is grey. Never red for ordinary outgoings.
 */
export function Money({
  amount,
  currency,
  signed = false,
  className,
}: {
  amount: number;
  currency: string;
  signed?: boolean;
  className?: string;
}) {
  const zero = Math.abs(amount) < 0.005;
  const text = formatMoneyShort(Math.abs(amount), currency);
  const sign = !signed || zero ? "" : amount > 0 ? "+" : "−";
  return (
    <span
      data-money
      className={cn("tabular-nums", zero ? "text-muted-foreground" : signed && amount > 0 ? "text-positive" : "", className)}
    >
      {sign}
      {text}
    </span>
  );
}

export function PageHeader({ title, finding, children }: { title: string; finding?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
        {finding && <p className="mt-1.5 max-w-2xl text-base text-muted-foreground">{finding}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Panel({
  title,
  action,
  href,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  href?: string;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-[20px] bg-card p-5 sm:p-6", className)}>
      {(title || action || href) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>}
          {action}
          {href && !action && (
            <Link
              href={href}
              className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-expensi hover:bg-tint"
            >
              View all <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function EmptyNote({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-[14px] bg-raised px-5 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
