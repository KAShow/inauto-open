import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  AtSign,
  FlaskConical,
  type LucideIcon,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  MousePointerClick,
  Play,
  Reply,
  RotateCcw,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/app-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { RelativeTime } from "@/components/common/relative-time";
import { StatusBadge } from "@/components/common/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import {
  type AutomationLog,
  isRetryableLog,
  listLogs,
  retryFailedLog,
} from "@/lib/activity.functions";
import { getAppMode } from "@/lib/instagram.functions";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const STATUSES = ["all", "received", "matched", "sent", "failed", "skipped"] as const;
type StatusFilter = (typeof STATUSES)[number];

const SIM_TYPES = [
  { value: "comment", label: "sim.typeComment" },
  { value: "dm", label: "sim.typeDm" },
  { value: "story_reply", label: "sim.typeStoryReply" },
  { value: "story_mention", label: "sim.typeStoryMention" },
  { value: "postback", label: "sim.typePostback" },
] as const;
type SimType = (typeof SIM_TYPES)[number]["value"];

// `flip` marks icons that imply a direction and must mirror in RTL.
const EVENT_ICONS: Record<string, { icon: LucideIcon; flip?: boolean }> = {
  comment: { icon: MessageCircle },
  message: { icon: MessagesSquare },
  story_reply: { icon: Reply, flip: true },
  story_mention: { icon: AtSign },
  postback: { icon: MousePointerClick },
  broadcast: { icon: Megaphone },
};

export const Route = createFileRoute("/_authenticated/dashboard/activity")({
  head: () => ({
    meta: [{ title: "Activity — InAuto" }],
  }),
  component: ActivityPage,
});

function ActivityPage() {
  const queryClient = useQueryClient();
  const { t, tOr, lang } = useI18n();
  const fetchLogs = useServerFn(listLogs);
  const fetchMode = useServerFn(getAppMode);
  const mode = useQuery({ queryKey: ["app-mode"], queryFn: () => fetchMode() });
  const [status, setStatus] = useState<StatusFilter>("all");

  const logs = useQuery({
    queryKey: ["logs", status],
    queryFn: () =>
      fetchLogs({ data: { status: status === "all" ? undefined : status, limit: 50 } }),
  });

  const [simType, setSimType] = useState<SimType>("comment");
  const [simText, setSimText] = useState("");
  const [simMediaId, setSimMediaId] = useState("");
  const [simFrom, setSimFrom] = useState("");
  const [simPayload, setSimPayload] = useState("");
  // Story mentions and postbacks carry no meaningful text.
  const needsText = simType === "comment" || simType === "dm" || simType === "story_reply";
  const canSimulate = needsText
    ? simText.trim() !== ""
    : simType === "postback"
      ? simPayload.trim() !== ""
      : true;

  const simulate = useMutation({
    mutationFn: async () => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Not signed in.");
      const response = await fetch("/api/dev/simulate", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          type: simType,
          text: simText,
          ...(simMediaId.trim() !== "" ? { mediaId: simMediaId.trim() } : {}),
          ...(simFrom.trim() !== "" ? { fromUsername: simFrom.trim() } : {}),
          ...(simPayload.trim() !== "" ? { payload: simPayload.trim() } : {}),
        }),
      });
      if (!response.ok) throw new Error(`Simulate failed (${response.status}).`);
      return (await response.json()) as { status: string; reason?: string };
    },
    onSuccess: (result) => {
      toast.success(
        t("sim.result", {
          status: `${tOr(`status.${result.status}`, result.status)}${result.reason ? ` (${result.reason})` : ""}`,
        }),
      );
      setSimText("");
      queryClient.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("sim.failed")),
  });

  const rows = logs.data ?? [];

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader title={t("activity.title")} description={t("activity.desc")} />

        <Tabs
          value={status}
          onValueChange={(v) => setStatus(v as StatusFilter)}
          dir={lang === "ar" ? "rtl" : "ltr"}
          className="space-y-4"
        >
          {/* Scrolls sideways on narrow screens instead of wrapping. */}
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <TabsList aria-label={t("activity.filter")} className="w-max">
              {STATUSES.map((s) => (
                <TabsTrigger key={s} value={s} className="capitalize">
                  {tOr(`status.${s}`, s)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value={status} className="mt-0">
            {logs.isPending ? (
              <LogSkeleton />
            ) : logs.isError ? (
              <Card className="p-6">
                <p className="text-sm text-destructive" role="alert">
                  {t("activity.loadError")}
                </p>
              </Card>
            ) : rows.length === 0 ? (
              <EmptyState
                icon={Activity}
                title={status === "all" ? t("activity.empty") : t("activity.emptyFiltered")}
                description={status === "all" ? t("activity.emptyDesc") : undefined}
              />
            ) : (
              <Card className="overflow-hidden">
                <ul className="divide-y">
                  {rows.map((log) => (
                    <LogRow key={log.id} log={log} />
                  ))}
                </ul>
              </Card>
            )}
          </TabsContent>
        </Tabs>

        {mode.data?.mock ? (
          <Card className="border-dashed">
            <CardHeader className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <FlaskConical className="size-4 text-muted-foreground" aria-hidden="true" />
                <CardTitle className="text-base">{t("sim.title")}</CardTitle>
                <Badge variant="outline" className="font-normal">
                  {t("sim.mockBadge")}
                </Badge>
              </div>
              <CardDescription>{t("sim.desc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-4 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (canSimulate) simulate.mutate();
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="sim-type">{t("sim.type")}</Label>
                  <Select value={simType} onValueChange={(v) => setSimType(v as SimType)}>
                    <SelectTrigger id="sim-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SIM_TYPES.map((simType) => (
                        <SelectItem key={simType.value} value={simType.value}>
                          {t(simType.label)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sim-text">{t("sim.text")}</Label>
                  <Input
                    id="sim-text"
                    value={simText}
                    onChange={(e) => setSimText(e.target.value)}
                    placeholder={t("sim.textPlaceholder")}
                  />
                </div>
                {simType === "postback" ? (
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="sim-payload">{t("sim.payload")}</Label>
                    <Input
                      id="sim-payload"
                      value={simPayload}
                      onChange={(e) => setSimPayload(e.target.value)}
                      placeholder="qr:<campaign id>:<step id>"
                      dir="ltr"
                      className="font-mono text-xs"
                    />
                  </div>
                ) : null}
                <div className="space-y-2">
                  <Label htmlFor="sim-media">{t("sim.media")}</Label>
                  <Input
                    id="sim-media"
                    value={simMediaId}
                    onChange={(e) => setSimMediaId(e.target.value)}
                    placeholder="mock-media-1"
                    dir="ltr"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sim-from">{t("sim.from")}</Label>
                  <Input
                    id="sim-from"
                    value={simFrom}
                    onChange={(e) => setSimFrom(e.target.value)}
                    placeholder="mock_user"
                    dir="ltr"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={simulate.isPending || !canSimulate}>
                    <Play className="size-4" aria-hidden="true" />
                    {simulate.isPending ? t("sim.running") : t("sim.run")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </main>
    </div>
  );
}

function LogRow({ log }: { log: AutomationLog }) {
  const { t, tOr } = useI18n();
  const queryClient = useQueryClient();
  const retryFn = useServerFn(retryFailedLog);
  const retry = useMutation({
    mutationFn: () => retryFn({ data: { id: log.id } }),
    onSuccess: (result) => {
      const message = t("activity.retryResult", {
        status: `${tOr(`status.${result.status}`, result.status)}${result.reason ? ` (${result.reason})` : ""}`,
      });
      if (result.status === "sent") toast.success(message);
      else toast.error(message);
      queryClient.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("activity.retryError")),
  });
  const event = EVENT_ICONS[log.event_type] ?? { icon: Activity };
  const EventIcon = event.icon;
  // A sent log can carry a warning too (the DM went out, the public reply failed).
  const showReason = Boolean(log.error);

  return (
    <li className="flex gap-3 px-4 py-3.5 sm:gap-4">
      <span
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
        aria-hidden="true"
      >
        <EventIcon className={cn("size-4", event.flip && "rtl:-scale-x-100")} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 text-sm">
            <span className="font-medium capitalize">
              {tOr(`event.${log.event_type}`, log.event_type)}
            </span>
            <span className="text-muted-foreground" aria-hidden="true">
              {" · "}
            </span>
            <span className={cn(!log.campaign_name && "text-muted-foreground")}>
              {log.campaign_name ?? t("activity.noCampaign")}
            </span>
          </p>
          <div className="flex shrink-0 items-center gap-3">
            <StatusBadge status={log.status} />
            <RelativeTime value={log.created_at} className="text-xs text-muted-foreground" />
          </div>
        </div>
        {log.contact_username ? (
          <p className="truncate text-xs text-muted-foreground">@{log.contact_username}</p>
        ) : null}
        {showReason ? (
          <p
            className={cn(
              "mt-1.5 rounded-md border px-2.5 py-1.5 text-xs break-words",
              log.status === "failed"
                ? "border-destructive/20 bg-destructive/5 text-destructive"
                : "border-amber-500/20 bg-amber-500/5 text-amber-800 dark:text-amber-300",
            )}
          >
            <span className="font-medium">{t("activity.reason")}: </span>
            {log.error === "media_not_in_campaign" ? t("activity.mediaNotInCampaign") : log.error}
          </p>
        ) : null}
        {isRetryableLog(log) ? (
          <Button
            variant="outline"
            size="sm"
            className="mt-1.5 h-7"
            onClick={() => retry.mutate()}
            disabled={retry.isPending}
          >
            <RotateCcw
              className={cn(
                "size-3.5",
                retry.isPending && "animate-spin motion-reduce:animate-none",
              )}
              aria-hidden="true"
            />
            {retry.isPending ? t("activity.retrying") : t("activity.retry")}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function LogSkeleton() {
  const { t } = useI18n();
  return (
    <Card className="divide-y" aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-48 max-w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
      <span className="sr-only">{t("common.loading")}</span>
    </Card>
  );
}
