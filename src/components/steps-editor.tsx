import { ArrowRight, CornerDownRight, Link2, MessageSquareReply, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  type FlowButton,
  type FlowQuickReply,
  type FlowStep,
  MAX_BUTTONS,
  MAX_QUICK_REPLIES,
  MAX_STEPS,
  newStep,
} from "@/lib/automation/flow";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const MAX_TEXT = 1000;

function nextStepId(steps: FlowStep[]): string {
  let n = steps.length + 1;
  while (steps.some((s) => s.id === `step-${n}`)) n += 1;
  return `step-${n}`;
}

function stepAnchor(stepId: string): string {
  return `flow-step-${stepId}`;
}

function StepNumber({ n, className }: { n: number; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums",
        className,
      )}
      aria-hidden="true"
    >
      {n}
    </span>
  );
}

// Editor for a campaign's message steps: text + link buttons + quick replies
// that jump to another step. Step 1 is the entry message.
export function StepsEditor({
  steps,
  onChange,
}: {
  steps: FlowStep[];
  onChange: (steps: FlowStep[]) => void;
}) {
  const { t } = useI18n();
  function patchStep(index: number, patch: Partial<FlowStep>) {
    onChange(steps.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function removeStep(index: number) {
    const removed = steps[index];
    if (!removed) return;
    // Drop quick replies that pointed at the removed step.
    onChange(
      steps
        .filter((_, i) => i !== index)
        .map((s) => ({
          ...s,
          quick_replies: (s.quick_replies ?? []).filter((q) => q.next !== removed.id),
        })),
    );
  }

  // Which quick replies (on which steps) lead to each step, for the
  // "sent when tapped" hint on follow-ups.
  const incoming = new Map<string, { from: number; title: string }[]>();
  steps.forEach((step, index) => {
    for (const quick of step.quick_replies ?? []) {
      if (quick.next === "") continue;
      const list = incoming.get(quick.next) ?? [];
      list.push({ from: index + 1, title: quick.title.trim() });
      incoming.set(quick.next, list);
    }
  });

  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {steps.map((step, index) => {
          const n = index + 1;
          const sources = incoming.get(step.id) ?? [];
          return (
            <li
              key={step.id}
              id={stepAnchor(step.id)}
              className="scroll-mt-24 rounded-lg border bg-card shadow-sm"
            >
              <div className="flex items-center gap-3 border-b px-4 py-3">
                <StepNumber n={n} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {index === 0 ? t("steps.entry") : t("steps.followUp")}
                  </p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground" dir="ltr">
                    {step.id}
                  </p>
                </div>
                {index > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    onClick={() => removeStep(index)}
                    aria-label={t("steps.removeN", { n })}
                    title={t("steps.remove")}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>

              <div className="space-y-5 p-4">
                {index > 0 ? (
                  sources.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <CornerDownRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                      <span>{t("steps.reachedFrom")}</span>
                      {sources.map((source, i) => (
                        <span
                          key={`${source.from}-${i}`}
                          className="inline-flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 ps-1 pe-2"
                        >
                          <StepNumber n={source.from} className="size-4 text-[10px]" />
                          <span dir="auto" className="max-w-[10rem] truncate">
                            {source.title === "" ? "…" : source.title}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-md border border-dashed bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                      {t("steps.unlinked")}
                    </p>
                  )
                ) : null}

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`step-text-${step.id}`}>{t("steps.text")}</Label>
                    <span
                      className="text-[11px] tabular-nums text-muted-foreground"
                      aria-hidden="true"
                    >
                      {step.text.length}/{MAX_TEXT}
                    </span>
                  </div>
                  <Textarea
                    id={`step-text-${step.id}`}
                    value={step.text}
                    dir="auto"
                    placeholder={index === 0 ? t("steps.textPlaceholder") : undefined}
                    onChange={(e) => patchStep(index, { text: e.target.value })}
                    maxLength={MAX_TEXT}
                    rows={3}
                    aria-describedby={`step-text-help-${step.id}`}
                  />
                  <p id={`step-text-help-${step.id}`} className="text-xs text-muted-foreground">
                    {t("steps.textHelp")}
                  </p>
                </div>

                <ButtonsEditor
                  stepId={step.id}
                  buttons={step.buttons ?? []}
                  onChange={(buttons) => patchStep(index, { buttons })}
                />

                <QuickRepliesEditor
                  stepId={step.id}
                  quickReplies={step.quick_replies ?? []}
                  steps={steps}
                  onChange={(quick_replies) => patchStep(index, { quick_replies })}
                />
              </div>
            </li>
          );
        })}
      </ol>

      {steps.length < MAX_STEPS ? (
        <button
          type="button"
          onClick={() => onChange([...steps, newStep(nextStepId(steps))])}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-4" aria-hidden="true" />
          {t("steps.add")}
          <span className="text-xs font-normal tabular-nums">
            ({t("steps.count", { n: steps.length, max: MAX_STEPS })})
          </span>
        </button>
      ) : (
        <p className="text-center text-xs text-muted-foreground">
          {t("steps.count", { n: steps.length, max: MAX_STEPS })}
        </p>
      )}
    </div>
  );
}

function SectionLabel({
  icon: Icon,
  label,
  count,
  max,
  action,
}: {
  icon: typeof Link2;
  label: string;
  count: number;
  max: number;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        <Label>{label}</Label>
        {count > 0 ? (
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {count}/{max}
          </span>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function ButtonsEditor({
  stepId,
  buttons,
  onChange,
}: {
  stepId: string;
  buttons: FlowButton[];
  onChange: (buttons: FlowButton[]) => void;
}) {
  const { t } = useI18n();
  function update(index: number, patch: Partial<FlowButton>) {
    onChange(buttons.map((b, i) => (i === index ? { ...b, ...patch } : b)));
  }
  return (
    <div className="space-y-2">
      <SectionLabel
        icon={Link2}
        label={t("steps.buttons", { max: MAX_BUTTONS })}
        count={buttons.length}
        max={MAX_BUTTONS}
        action={
          buttons.length < MAX_BUTTONS ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8"
              onClick={() => onChange([...buttons, { title: "", url: "" }])}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("steps.addButton")}
            </Button>
          ) : null
        }
      />
      {buttons.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("steps.buttonsHelp")}</p>
      ) : (
        <ul className="space-y-2">
          {buttons.map((button, index) => (
            <li
              key={`${stepId}-btn-${index}`}
              className="flex flex-col gap-2 rounded-md border bg-muted/30 p-2 sm:flex-row sm:items-center"
            >
              <Input
                aria-label={t("steps.buttonTitleAria", { n: index + 1 })}
                placeholder={t("steps.buttonTitle")}
                maxLength={20}
                dir="auto"
                value={button.title}
                onChange={(e) => update(index, { title: e.target.value })}
                className="bg-background sm:w-44"
              />
              <div className="flex flex-1 items-center gap-2">
                <Input
                  aria-label={t("steps.buttonUrlAria", { n: index + 1 })}
                  placeholder="https://…"
                  type="url"
                  dir="ltr"
                  value={button.url}
                  onChange={(e) => update(index, { url: e.target.value })}
                  className="flex-1 bg-background"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => onChange(buttons.filter((_, i) => i !== index))}
                  aria-label={t("steps.removeButton", { n: index + 1 })}
                  title={t("common.remove")}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuickRepliesEditor({
  stepId,
  quickReplies,
  steps,
  onChange,
}: {
  stepId: string;
  quickReplies: FlowQuickReply[];
  steps: FlowStep[];
  onChange: (quickReplies: FlowQuickReply[]) => void;
}) {
  const { t } = useI18n();
  const targets = steps
    .map((step, index) => ({ step, n: index + 1 }))
    .filter(({ step }) => step.id !== stepId);

  function update(index: number, patch: Partial<FlowQuickReply>) {
    onChange(quickReplies.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  function jumpTo(targetId: string) {
    const el = document.getElementById(stepAnchor(targetId));
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true });
  }

  return (
    <div className="space-y-2">
      <SectionLabel
        icon={MessageSquareReply}
        label={t("steps.quick", { max: MAX_QUICK_REPLIES })}
        count={quickReplies.length}
        max={MAX_QUICK_REPLIES}
        action={
          quickReplies.length < MAX_QUICK_REPLIES ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8"
              disabled={targets.length === 0}
              onClick={() =>
                onChange([...quickReplies, { title: "", next: targets[0]?.step.id ?? "" }])
              }
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("steps.addQuick")}
            </Button>
          ) : null
        }
      />
      {targets.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("steps.quickNeedStep")}</p>
      ) : quickReplies.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("steps.quickHelp")}</p>
      ) : null}
      {quickReplies.length > 0 ? (
        <ul className="space-y-2">
          {quickReplies.map((quick, index) => {
            const target = targets.find(({ step }) => step.id === quick.next);
            return (
              <li
                key={`${stepId}-qr-${index}`}
                className="flex flex-col gap-2 rounded-md border bg-muted/30 p-2 sm:flex-row sm:items-center"
              >
                <Input
                  aria-label={t("steps.quickTitleAria", { n: index + 1 })}
                  placeholder={t("steps.quickTitle")}
                  maxLength={20}
                  dir="auto"
                  value={quick.title}
                  onChange={(e) => update(index, { title: e.target.value })}
                  className="rounded-full bg-background sm:w-44"
                />
                <div className="flex flex-1 items-center gap-2">
                  <ArrowRight
                    className="hidden size-4 shrink-0 text-muted-foreground sm:block rtl:rotate-180"
                    aria-hidden="true"
                  />
                  <Select value={quick.next} onValueChange={(v) => update(index, { next: v })}>
                    <SelectTrigger
                      aria-label={t("steps.quickTargetAria", { n: index + 1 })}
                      className="min-w-0 flex-1 bg-background"
                    >
                      <SelectValue placeholder={t("steps.goTo")} />
                    </SelectTrigger>
                    <SelectContent>
                      {targets.map(({ step: targetStep, n }) => (
                        <SelectItem key={targetStep.id} value={targetStep.id}>
                          <span className="font-medium">{t("steps.nth", { n })}</span>
                          <span className="text-muted-foreground">
                            {" — "}
                            {targetStep.text.trim() !== ""
                              ? targetStep.text.trim().slice(0, 40)
                              : t("steps.emptyText")}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {target ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0 text-muted-foreground"
                      onClick={() => jumpTo(target.step.id)}
                      aria-label={t("steps.jumpTo", { step: t("steps.nth", { n: target.n }) })}
                      title={t("steps.jumpTo", { step: t("steps.nth", { n: target.n }) })}
                    >
                      <CornerDownRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => onChange(quickReplies.filter((_, i) => i !== index))}
                    aria-label={t("steps.removeQuick", { n: index + 1 })}
                    title={t("common.remove")}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
