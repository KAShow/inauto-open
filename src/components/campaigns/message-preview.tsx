import { CornerDownRight, ExternalLink, Instagram } from "lucide-react";

import type { CampaignTrigger } from "@/lib/campaigns.functions";
import type { FlowStep } from "@/lib/automation/flow";
import { useI18n } from "@/lib/i18n";

import { TRIGGER_META } from "./trigger-meta";

// Read-only mock of the Instagram thread: the incoming event that fires the
// campaign, then the first step with its link buttons and quick-reply chips.
export function MessagePreview({
  step,
  triggerType,
  keywords,
  publicReply,
  username,
}: {
  step: FlowStep | undefined;
  triggerType: CampaignTrigger;
  keywords: string[];
  publicReply: string;
  username: string | undefined;
}) {
  const { t } = useI18n();
  const text = step?.text.trim() ?? "";
  const buttons = (step?.buttons ?? []).filter((b) => b.title.trim() !== "");
  const quickReplies = (step?.quick_replies ?? []).filter((q) => q.title.trim() !== "");
  const meta = TRIGGER_META[triggerType];
  const TriggerGlyph = meta.icon;
  const incoming =
    triggerType === "story_mention"
      ? t("editor.previewMention")
      : (keywords[0] ?? t("editor.previewSample"));

  return (
    <div className="overflow-hidden rounded-xl border bg-background">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <span className="flex size-7 items-center justify-center rounded-full bg-muted">
          <Instagram className="size-3.5" aria-hidden="true" />
        </span>
        <span className="truncate text-sm font-medium" dir="ltr">
          {username ? `@${username}` : "InAuto"}
        </span>
      </div>

      <div className="space-y-3 px-4 py-5 text-sm">
        <div className="flex flex-col items-start gap-1">
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <TriggerGlyph
              className={meta.flipRtl ? "size-3 rtl:-scale-x-100" : "size-3"}
              aria-hidden="true"
            />
            {t(meta.label)}
          </span>
          <p
            dir="auto"
            className={
              triggerType === "story_mention"
                ? "max-w-[85%] rounded-2xl rounded-es-md bg-muted px-3 py-2 italic text-muted-foreground"
                : "max-w-[85%] rounded-2xl rounded-es-md bg-muted px-3 py-2"
            }
          >
            {incoming}
          </p>
          {triggerType === "comment" && publicReply.trim() !== "" ? (
            <p className="flex max-w-[85%] items-start gap-1 ps-2 text-xs text-muted-foreground">
              <CornerDownRight
                className="mt-0.5 size-3 shrink-0 rtl:-scale-x-100"
                aria-hidden="true"
              />
              <span dir="auto" className="line-clamp-2">
                {publicReply.trim()}
              </span>
            </p>
          ) : null}
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="w-[85%] max-w-full overflow-hidden rounded-2xl rounded-ee-md border bg-card">
            <p
              dir="auto"
              className={
                text === ""
                  ? "whitespace-pre-wrap break-words px-3 py-2 italic text-muted-foreground"
                  : "whitespace-pre-wrap break-words bg-primary px-3 py-2 text-primary-foreground"
              }
            >
              {text === "" ? t("editor.previewEmpty") : text}
            </p>
            {buttons.map((button, index) => (
              <div
                key={`preview-btn-${index}`}
                className="flex items-center justify-center gap-1.5 border-t px-3 py-2 text-xs font-medium text-primary"
              >
                <span dir="auto" className="truncate">
                  {button.title}
                </span>
                <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
              </div>
            ))}
          </div>
          {quickReplies.length > 0 ? (
            <div className="flex max-w-full flex-wrap justify-end gap-1.5">
              {quickReplies.map((quick, index) => (
                <span
                  key={`preview-qr-${index}`}
                  dir="auto"
                  className="rounded-full border border-primary/40 px-3 py-1 text-xs font-medium text-primary"
                >
                  {quick.title}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
