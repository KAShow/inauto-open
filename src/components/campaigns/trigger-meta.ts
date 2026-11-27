import { AtSign, type LucideIcon, MessageCircle, MessagesSquare, Reply } from "lucide-react";

import type { CampaignTrigger } from "@/lib/campaigns.functions";
import type { DictKey } from "@/lib/i18n-dict";

// Icon + labels per campaign trigger, shared by the list and the editor.
// `flipRtl` marks direction-implying icons that should mirror in Arabic.
export const TRIGGER_META: Record<
  CampaignTrigger,
  { icon: LucideIcon; label: DictKey; hint: DictKey; flipRtl?: boolean }
> = {
  comment: {
    icon: MessageCircle,
    label: "trigger.comment",
    hint: "editor.triggerHint.comment",
  },
  dm: {
    icon: MessagesSquare,
    label: "trigger.dm",
    hint: "editor.triggerHint.dm",
  },
  story_reply: {
    icon: Reply,
    flipRtl: true,
    label: "trigger.story_reply",
    hint: "editor.triggerHint.story_reply",
  },
  story_mention: {
    icon: AtSign,
    label: "trigger.story_mention",
    hint: "editor.triggerHint.story_mention",
  },
};
