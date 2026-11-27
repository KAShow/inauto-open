import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  Copy,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  UserRoundSearch,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/app-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { RelativeTime } from "@/components/common/relative-time";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { heatRank } from "@/lib/automation/insights";
import { classifyAnswer } from "@/lib/automation/leads";
import { useI18n } from "@/lib/i18n";
import {
  getAnalysisStatus,
  getLeadConversation,
  type Lead,
  listLeadCampaigns,
  listLeads,
  markLeadHandled,
  requestLeadAnalysis,
} from "@/lib/leads.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/leads")({
  head: () => ({
    meta: [{ title: "Leads — InAuto" }],
  }),
  component: LeadsPage,
});

const ALL = "all";
type View = "all" | "needs_reply";
type Sort = "heat" | "recent";

function lastActivity(lead: Lead): string {
  return lead.last_message_at ?? lead.tapped_at ?? lead.commented_at;
}

// Hottest first, then most recent activity; or simply most recent.
function sortLeads(leads: Lead[], sort: Sort): Lead[] {
  return [...leads].sort((a, b) => {
    if (sort === "heat") {
      const byHeat = heatRank(b.heat) - heatRank(a.heat);
      if (byHeat !== 0) return byHeat;
    }
    return lastActivity(b).localeCompare(lastActivity(a));
  });
}

const HEAT_STYLE: Record<string, string> = {
  hot: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  warm: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  cold: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
};

// Calendar day in the viewer's time zone, e.g. 2026-10-06.
function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type DayRow = { day: string; comments: number; tapped: number; answered: number };

function dailySummary(leads: Lead[]): DayRow[] {
  const days = new Map<string, DayRow>();
  const row = (iso: string) => {
    const day = dayKey(iso);
    let entry = days.get(day);
    if (!entry) {
      entry = { day, comments: 0, tapped: 0, answered: 0 };
      days.set(day, entry);
    }
    return entry;
  };
  for (const lead of leads) {
    row(lead.commented_at).comments += 1;
    if (lead.tapped_at) row(lead.tapped_at).tapped += 1;
    if (lead.answered_at) row(lead.answered_at).answered += 1;
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}

function LeadsPage() {
  const { t, locale } = useI18n();
  const fetchCampaigns = useServerFn(listLeadCampaigns);
  const fetchLeads = useServerFn(listLeads);
  const [campaignId, setCampaignId] = useState<string>(ALL);
  const [view, setView] = useState<View>("all");
  const [sort, setSort] = useState<Sort>("heat");
  const fetchAnalysis = useServerFn(getAnalysisStatus);
  const analysis = useQuery({ queryKey: ["analysis-status"], queryFn: () => fetchAnalysis() });

  const campaigns = useQuery({ queryKey: ["lead-campaigns"], queryFn: () => fetchCampaigns() });
  const leads = useQuery({
    queryKey: ["leads", campaignId],
    queryFn: () => fetchLeads({ data: { campaign_id: campaignId === ALL ? null : campaignId } }),
    // New comments and replies show up without reloading the page.
    refetchInterval: 30_000,
  });

  const all = leads.data ?? [];
  const needsReply = all.filter((l) => l.status === "needs_reply");
  const shown = sortLeads(view === "needs_reply" ? needsReply : all, sort);
  const days = dailySummary(all);
  const totals = days.reduce(
    (acc, d) => ({
      comments: acc.comments + d.comments,
      tapped: acc.tapped + d.tapped,
      answered: acc.answered + d.answered,
    }),
    { comments: 0, tapped: 0, answered: 0 },
  );

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader title={t("leads.title")} description={t("leads.desc")} />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Select value={campaignId} onValueChange={setCampaignId}>
            <SelectTrigger className="w-full sm:w-72" aria-label={t("leads.campaign")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("leads.allCampaigns")}</SelectItem>
              {(campaigns.data ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger className="w-40" aria-label={t("leads.sort")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="heat">{t("leads.sortHeat")}</SelectItem>
                <SelectItem value="recent">{t("leads.sortRecent")}</SelectItem>
              </SelectContent>
            </Select>
            <Tabs value={view} onValueChange={(v) => setView(v as View)}>
              <TabsList>
                <TabsTrigger value="all">{t("leads.viewAll")}</TabsTrigger>
                <TabsTrigger value="needs_reply">
                  {t("leads.viewNeedsReply")}
                  {needsReply.length > 0 ? (
                    <span className="ms-1.5 rounded-full bg-destructive px-1.5 text-[11px] leading-4 text-white tabular-nums">
                      {needsReply.length}
                    </span>
                  ) : null}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        {analysis.data && !analysis.data.configured ? (
          <p className="flex gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
            <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("leads.analysisOff")}</span>
          </p>
        ) : null}

        {leads.isPending ? (
          <Card className="space-y-3 p-6" aria-busy="true">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <span className="sr-only">{t("common.loading")}</span>
          </Card>
        ) : leads.isError ? (
          <Card className="p-6">
            <p className="text-sm text-destructive" role="alert">
              {t("leads.loadError")}
            </p>
          </Card>
        ) : all.length === 0 ? (
          <EmptyState
            icon={UserRoundSearch}
            title={t("leads.empty")}
            description={t("leads.emptyDesc")}
          />
        ) : (
          <>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{t("leads.daily")}</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("leads.day")}</TableHead>
                      <TableHead className="text-end">{t("leads.comments")}</TableHead>
                      <TableHead className="text-end">{t("leads.tapped")}</TableHead>
                      <TableHead className="text-end">{t("leads.answered")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {days.map((d) => (
                      <TableRow key={d.day}>
                        <TableCell>
                          {new Date(`${d.day}T12:00:00`).toLocaleDateString(locale, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                          })}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{d.comments}</TableCell>
                        <TableCell className="text-end tabular-nums">{d.tapped}</TableCell>
                        <TableCell className="text-end tabular-nums">{d.answered}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="font-medium">
                      <TableCell>{t("leads.total")}</TableCell>
                      <TableCell className="text-end tabular-nums">{totals.comments}</TableCell>
                      <TableCell className="text-end tabular-nums">{totals.tapped}</TableCell>
                      <TableCell className="text-end tabular-nums">{totals.answered}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {shown.length === 0 ? (
              <EmptyState icon={CircleCheck} title={t("leads.noneNeedReply")} />
            ) : (
              <Card className="overflow-hidden">
                <ul className="divide-y">
                  {shown.map((lead) => (
                    <LeadRow key={lead.id} lead={lead} showCampaign={campaignId === ALL} />
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function LeadRow({ lead, showCampaign }: { lead: Lead; showCampaign: boolean }) {
  const { t, tOr } = useI18n();
  const queryClient = useQueryClient();
  const handledFn = useServerFn(markLeadHandled);
  const handled = useMutation({
    mutationFn: () => handledFn({ data: { id: lead.id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["leads"] }),
    onError: (err) => toast.error(err instanceof Error ? err.message : t("auth.genericError")),
  });
  const [open, setOpen] = useState(false);
  const answerKind = lead.answer_text ? classifyAnswer(lead.answer_text) : null;
  const needsReply = lead.status === "needs_reply";

  return (
    <li className={cn("space-y-2 px-4 py-3.5", needsReply && "bg-amber-500/5")}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          {lead.username ? (
            <a
              href={`https://instagram.com/${lead.username}`}
              target="_blank"
              rel="noreferrer"
              className="truncate font-medium hover:underline"
              dir="ltr"
            >
              @{lead.username}
            </a>
          ) : (
            <span className="text-muted-foreground">{t("leads.unknownUser")}</span>
          )}
          <HeatBadge heat={lead.heat} />
          {showCampaign && lead.campaign_name ? (
            <span className="truncate text-xs text-muted-foreground">· {lead.campaign_name}</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <StatusBadge status={lead.status} />
          <RelativeTime value={lead.commented_at} className="text-xs text-muted-foreground" />
        </div>
      </div>

      {lead.comment_text ? (
        <p className="text-sm text-muted-foreground" dir="auto">
          «{lead.comment_text}»
        </p>
      ) : null}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1">
          {lead.tapped_at ? (
            <Check className="size-3.5 text-emerald-600" aria-hidden="true" />
          ) : (
            <CircleDashed className="size-3.5 text-muted-foreground" aria-hidden="true" />
          )}
          {lead.tapped_at ? t("leads.didTap") : t("leads.didNotTap")}
        </span>
        {lead.answer_text ? (
          <span className="inline-flex items-center gap-1">
            <MessageSquareText className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="font-medium">
              {answerKind ? t(`leads.answer.${answerKind}`) : t("leads.answer.other")}:
            </span>
            <span dir="auto">{lead.answer_text}</span>
          </span>
        ) : null}
        {lead.dm_error && lead.status === "dm_failed" ? (
          <span className="text-destructive" dir="auto">
            {lead.dm_error}
          </span>
        ) : null}
      </div>

      {lead.last_message && lead.last_message !== lead.answer_text ? (
        <p className="rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs" dir="auto">
          <span className="font-medium">{t("leads.lastMessage")}: </span>
          {lead.last_message}
        </p>
      ) : null}

      {lead.ai_handoff_at && lead.ai_handoff_reason ? (
        <p
          className="rounded-md border border-amber-500/20 bg-amber-500/5 px-2.5 py-1.5 text-xs"
          dir="auto"
        >
          <span className="font-medium">{t("leads.handoff")}: </span>
          {tOr(
            `leads.handoffReason.${lead.ai_handoff_reason.split(":")[0]}`,
            lead.ai_handoff_reason,
          )}
        </p>
      ) : null}

      {lead.heat_reason ? (
        <p className="text-xs" dir="auto">
          <span className="font-medium">{t("leads.why")}: </span>
          {lead.heat_reason}
        </p>
      ) : null}

      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex flex-wrap items-center gap-2">
          {needsReply ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              onClick={() => handled.mutate()}
              disabled={handled.isPending}
            >
              <Check className="size-3.5" aria-hidden="true" />
              {t("leads.markHandled")}
            </Button>
          ) : null}
          <CollapsibleTrigger asChild>
            <Button size="sm" variant="ghost" className="h-7">
              <ChevronDown
                className={cn("size-3.5 transition-transform", open && "rotate-180")}
                aria-hidden="true"
              />
              {open ? t("leads.hideDetails") : t("leads.showDetails")}
            </Button>
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent className="mt-3 space-y-4">
          <LeadInsight lead={lead} />
          {open ? <LeadConversation leadId={lead.id} /> : null}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function HeatBadge({ heat }: { heat: string | null }) {
  const { tOr } = useI18n();
  if (!heat) return null;
  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        HEAT_STYLE[heat] ?? "border-border bg-muted",
      )}
    >
      {tOr(`leads.heat.${heat}`, heat)}
    </span>
  );
}

function LeadInsight({ lead }: { lead: Lead }) {
  const { t, tOr } = useI18n();
  const queryClient = useQueryClient();
  const analyseFn = useServerFn(requestLeadAnalysis);
  const analyse = useMutation({
    mutationFn: () => analyseFn({ data: { id: lead.id } }),
    onSuccess: () => {
      toast.success(t("leads.analysisQueued"));
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("auth.genericError")),
  });
  const pending = lead.analysis_due_at !== null;

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("common.copied"));
    } catch {
      toast.error(t("common.copyFailed"));
    }
  }

  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
          {t("leads.insight")}
        </p>
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          onClick={() => analyse.mutate()}
          disabled={analyse.isPending || pending}
        >
          <RefreshCw
            className={cn("size-3.5", pending && "animate-spin motion-reduce:animate-none")}
            aria-hidden="true"
          />
          {pending ? t("leads.analysing") : t("leads.reanalyse")}
        </Button>
      </div>

      {lead.analysis_error && !pending ? (
        <p className="text-xs text-destructive" dir="auto">
          {t("leads.analysisFailed")}: {lead.analysis_error}
        </p>
      ) : null}

      {!lead.analyzed_at ? (
        <p className="text-xs text-muted-foreground">{t("leads.notAnalysed")}</p>
      ) : (
        <>
          <dl className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-[auto_1fr]">
            <dt className="font-medium">{t("leads.stage")}</dt>
            <dd>{lead.stage ? tOr(`leads.stage.${lead.stage}`, lead.stage) : "—"}</dd>
            <dt className="font-medium">{t("leads.concerns")}</dt>
            <dd className="flex flex-wrap gap-1">
              {lead.concerns.length === 0
                ? t("leads.noConcerns")
                : lead.concerns.map((c) => (
                    <span key={c} className="rounded-full border bg-background px-2 py-0.5">
                      {tOr(`leads.concern.${c}`, c)}
                    </span>
                  ))}
            </dd>
            <dt className="font-medium">{t("leads.nextStep")}</dt>
            <dd>{lead.next_step ? tOr(`leads.next.${lead.next_step}`, lead.next_step) : "—"}</dd>
          </dl>
          {lead.suggested_replies.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium">{t("leads.suggestions")}</p>
              {lead.suggested_replies.map((reply, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-md border bg-background p-2.5"
                >
                  <p className="flex-1 text-sm whitespace-pre-wrap" dir="auto">
                    {reply}
                  </p>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 shrink-0"
                    onClick={() => copy(reply)}
                    aria-label={t("common.copy")}
                  >
                    <Copy className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">{t("leads.suggestionsNote")}</p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

const AUTHOR_KEY = {
  contact: "leads.author.contact",
  bot: "leads.author.bot",
  owner: "leads.author.owner",
  ai: "leads.author.ai",
} as const;

function LeadConversation({ leadId }: { leadId: string }) {
  const { t, tOr } = useI18n();
  const fetchConversation = useServerFn(getLeadConversation);
  const conversation = useQuery({
    queryKey: ["lead-conversation", leadId],
    queryFn: () => fetchConversation({ data: { id: leadId } }),
    refetchInterval: 30_000,
  });
  const messages = conversation.data ?? [];

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("leads.conversation")}</p>
      {conversation.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : messages.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("leads.noConversation")}</p>
      ) : (
        <ol className="flex max-h-96 flex-col gap-1.5 overflow-y-auto rounded-md border p-2.5">
          {messages.map((m, i) => (
            <li
              key={i}
              className={cn(
                "max-w-[85%] rounded-lg px-2.5 py-1.5 text-sm",
                m.author === "contact" ? "me-auto bg-muted" : "ms-auto",
                m.author === "owner" && "bg-primary text-primary-foreground",
                m.author === "bot" && "border bg-background text-muted-foreground",
                m.author === "ai" && "border border-violet-500/30 bg-violet-500/10",
              )}
            >
              <p className="mb-0.5 text-[10px] opacity-70">
                {t(AUTHOR_KEY[m.author])}
                {m.kind !== "text" ? " · " + tOr(`leads.kind.${m.kind}`, m.kind) : ""}
                {" · "}
                <RelativeTime value={m.created_at} />
              </p>
              <p className="whitespace-pre-wrap" dir="auto">
                {m.text}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
