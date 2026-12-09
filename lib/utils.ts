import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Category } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const LOCALE_FOR: Record<string, string> = { INR: "en-IN", USD: "en-US", EUR: "de-DE", GBP: "en-GB", JPY: "ja-JP" };

export function formatCurrency(amount: number, currency: string = "INR"): string {
  return new Intl.NumberFormat(LOCALE_FOR[currency] ?? "en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: currency === "JPY" ? 0 : 2,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(Math.abs(amount) < 0.005 ? 0 : amount);
}

/** Whole-unit money for headline figures: ₹54,000 rather than ₹54,000.00 when there are no paise. */
export function formatMoneyShort(amount: number, currency: string = "INR"): string {
  const whole = Math.abs(amount - Math.round(amount)) < 0.005;
  return new Intl.NumberFormat(LOCALE_FOR[currency] ?? "en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(Math.abs(amount) < 0.005 ? 0 : amount);
}

export function formatDate(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

export function formatRelativeDate(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "Last week";
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  return formatDate(d);
}

export function generateId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

export function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?"
  );
}

/**
 * Pale tile + dark ink of the same hue. People keep one tint everywhere; neighbouring hues sit
 * at least 60 degrees apart. Light and dark variants are applied with the `dark:` classes.
 */
const PERSON_TINTS = [
  "bg-[#dcefff] text-[#0a3a80] dark:bg-[#132a45] dark:text-[#a9cfff]",
  "bg-[#fdecd2] text-[#7a4300] dark:bg-[#3a2a10] dark:text-[#f6c886]",
  "bg-[#fbe0e6] text-[#8a1c3b] dark:bg-[#3d1822] dark:text-[#f6a9bd]",
  "bg-[#d7f3ee] text-[#0b5a4e] dark:bg-[#10332e] dark:text-[#8fe0d1]",
  "bg-[#ece5fb] text-[#4b2a8a] dark:bg-[#2a2140] dark:text-[#c9b6f5]",
  "bg-[#e6f3d3] text-[#3f5a0b] dark:bg-[#24311a] dark:text-[#c3e38e]",
];

export function personTint(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PERSON_TINTS[h % PERSON_TINTS.length];
}

export const CATEGORY_TINT: Record<Category, string> = {
  Food: "bg-[#fdecd2] text-[#7a4300] dark:bg-[#3a2a10] dark:text-[#f6c886]",
  Travel: "bg-[#dcefff] text-[#0a3a80] dark:bg-[#132a45] dark:text-[#a9cfff]",
  Rent: "bg-[#e6f0e8] text-[#1f4a30] dark:bg-[#1a2e22] dark:text-[#a8dcb9]",
  Utilities: "bg-[#fbf3c9] text-[#5e4b00] dark:bg-[#332d10] dark:text-[#eedc7e]",
  Entertainment: "bg-[#fbe0e6] text-[#8a1c3b] dark:bg-[#3d1822] dark:text-[#f6a9bd]",
  Shopping: "bg-[#d7f3ee] text-[#0b5a4e] dark:bg-[#10332e] dark:text-[#8fe0d1]",
  Health: "bg-[#fde4dc] text-[#8a2f12] dark:bg-[#3d1d14] dark:text-[#f7b29c]",
  Other: "bg-[#eceeeb] text-[#3d4540] dark:bg-[#252b28] dark:text-[#c3cbc6]",
};

/** Chart colour per category, at least 3:1 on the card in both themes. */
export const CATEGORY_HUE: Record<Category, string> = {
  Food: "#c7861a",
  Travel: "#1d5fbf",
  Rent: "#1d9c5a",
  Utilities: "#a68a00",
  Entertainment: "#c2455a",
  Shopping: "#2b8f86",
  Health: "#d0603a",
  Other: "#7a837e",
};
