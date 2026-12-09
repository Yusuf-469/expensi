/** Expensi mark: a coin cut in two, the halves slightly apart. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden focusable="false">
      <path d="M14.6 2.07A14 14 0 0 0 14.6 29.93Z" fill="var(--expensi)" />
      <path d="M17.4 2.07A14 14 0 0 1 17.4 29.93Z" fill="var(--expensi-light)" />
      <path d="M17.4 2.07A14 14 0 0 1 17.4 29.93Z" fill="var(--foreground)" opacity="0.12" />
    </svg>
  );
}
