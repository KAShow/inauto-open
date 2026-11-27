import { asCampaignTrigger } from "@/lib/campaigns.functions";
import { cn } from "@/lib/utils";

import { TRIGGER_META } from "./trigger-meta";

// Rounded tile with the trigger's icon. Accepts the raw stored trigger string.
export function TriggerIcon({
  trigger,
  className,
  iconClassName,
}: {
  trigger: string;
  className?: string;
  iconClassName?: string;
}) {
  const meta = TRIGGER_META[asCampaignTrigger(trigger)];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-foreground",
        className,
      )}
      aria-hidden="true"
    >
      <Icon className={cn("size-4", meta.flipRtl && "rtl:-scale-x-100", iconClassName)} />
    </span>
  );
}
