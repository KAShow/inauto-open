import {
  CircleCheck,
  CircleMinus,
  CircleX,
  Clock,
  Crosshair,
  FilePen,
  Inbox,
  LoaderCircle,
  type LucideIcon,
  MessageCircleWarning,
  MousePointerClick,
  Sparkles,
  Unplug,
} from "lucide-react";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Tone = "success" | "danger" | "warning" | "info" | "accent" | "neutral";

const TONES: Record<Tone, string> = {
  success: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  danger: "border-destructive/25 bg-destructive/10 text-destructive",
  warning: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  info: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  accent: "border-border bg-muted text-foreground",
  neutral: "border-border bg-muted text-muted-foreground",
};

const STATUS: Record<string, { tone: Tone; icon: LucideIcon; spin?: boolean }> = {
  sent: { tone: "success", icon: CircleCheck },
  active: { tone: "success", icon: CircleCheck },
  failed: { tone: "danger", icon: CircleX },
  skipped: { tone: "warning", icon: CircleMinus },
  expired: { tone: "warning", icon: Clock },
  received: { tone: "info", icon: Inbox },
  matched: { tone: "accent", icon: Crosshair },
  sending: { tone: "info", icon: LoaderCircle, spin: true },
  draft: { tone: "neutral", icon: FilePen },
  disconnected: { tone: "neutral", icon: Unplug },
  // Lead statuses
  queued: { tone: "info", icon: Clock },
  dm_sent: { tone: "success", icon: CircleCheck },
  dm_failed: { tone: "danger", icon: CircleX },
  tapped: { tone: "success", icon: MousePointerClick },
  needs_reply: { tone: "warning", icon: MessageCircleWarning },
  handled: { tone: "neutral", icon: CircleCheck },
  opted_out: { tone: "neutral", icon: CircleMinus },
  cancelled: { tone: "neutral", icon: CircleMinus },
  ai_replied: { tone: "info", icon: Sparkles },
};

// Colored pill with an icon for automation-log, broadcast and account statuses.
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { tOr } = useI18n();
  const meta = STATUS[status] ?? { tone: "neutral" as Tone, icon: CircleMinus };
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[meta.tone],
        className,
      )}
    >
      <Icon
        className={cn("size-3.5 shrink-0", meta.spin && "animate-spin motion-reduce:animate-none")}
        aria-hidden="true"
      />
      {tOr(`status.${status}`, status)}
    </span>
  );
}
