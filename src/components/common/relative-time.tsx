import { useEffect, useState } from "react";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

// Plain-string variant for places that compose the label into other text.
export function formatRelativeTime(value: string | Date, locale: string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? "" : formatRelative(date, locale);
}

// "3 minutes ago" / "منذ 3 دقائق", or "now" under ~45 seconds.
function formatRelative(date: Date, locale: string, now: number = Date.now()): string {
  const diff = (date.getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 45) return rtf.format(0, "second");
  for (const [unit, seconds] of UNITS) {
    if (abs >= seconds) return rtf.format(Math.round(diff / seconds), unit);
  }
  return rtf.format(Math.round(diff), "second");
}

// Re-renders once a minute so "2 minutes ago" stays accurate.
function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

// Relative time with the full localized date on hover (and for assistive tech
// through the <time> element's datetime attribute).
export function RelativeTime({ value, className }: { value: string; className?: string }) {
  const { locale } = useI18n();
  const now = useNow();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return <span className={className}>—</span>;
  const full = date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  return (
    <time
      dateTime={date.toISOString()}
      title={full}
      className={cn("whitespace-nowrap tabular-nums", className)}
    >
      {formatRelative(date, locale, now)}
    </time>
  );
}
