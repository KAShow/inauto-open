import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  ArrowRight,
  AtSign,
  Check,
  Instagram,
  type LucideIcon,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  MousePointerClick,
  Plus,
  Reply,
  Send,
  Users,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";

import { AppHeader } from "@/components/app-header";
import { SetupBanner } from "@/components/setup-banner";
import { TriggerIcon } from "@/components/campaigns/trigger-icon";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { formatRelativeTime } from "@/components/common/relative-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDashboardStats, listLogs } from "@/lib/activity.functions";
import { listCampaigns } from "@/lib/campaigns.functions";
import { useI18n } from "@/lib/i18n";
import { useAccounts } from "@/lib/use-accounts";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  head: () => ({
    meta: [
      { title: "Dashboard — InAuto" },
      { name: "description", content: "Overview of your Instagram automation." },
      { property: "og:title", content: "Dashboard — InAuto" },
      {
        property: "og:description",
        content: "Overview of your Instagram automation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const EVENT_ICONS: Record<string, { icon: LucideIcon; flipRtl?: boolean }> = {
  comment: { icon: MessageCircle },
  message: { icon: MessagesSquare },
  story_reply: { icon: Reply, flipRtl: true },
  story_mention: { icon: AtSign },
  postback: { icon: MousePointerClick },
  broadcast: { icon: Megaphone },
};

const STATUS_DOT: Record<string, string> = {
  sent: "bg-emerald-500",
  failed: "bg-destructive",
  matched: "bg-sky-500",
  received: "bg-muted-foreground/60",
  skipped: "bg-muted-foreground/40",
};

function Dashboard() {
  const { t, tOr, locale } = useI18n();
  const fetchCampaigns = useServerFn(listCampaigns);
  const fetchLogs = useServerFn(listLogs);
  const fetchStats = useServerFn(getDashboardStats);

  const accounts = useAccounts();
  const campaigns = useQuery({ queryKey: ["campaigns"], queryFn: () => fetchCampaigns() });
  const logs = useQuery({
    queryKey: ["logs", "recent"],
    queryFn: () => fetchLogs({ data: { limit: 10 } }),
  });

  const stats = useQuery({ queryKey: ["dashboard-stats"], queryFn: () => fetchStats() });

  const campaignList = campaigns.data ?? [];
  const activeCount = campaignList.filter((c) => c.is_active).length;
  const numberFormat = new Intl.NumberFormat(locale);

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <SetupBanner />
        <PageHeader
          title={t("dash.title")}
          description={t("dash.subtitle")}
          actions={
            <Button asChild>
              <Link to="/dashboard/campaigns">
                <Plus aria-hidden="true" />
                {t("campaigns.new")}
              </Link>
            </Button>
          }
        />

        {!accounts.isPending && campaigns.isSuccess && stats.isSuccess ? (
          <GettingStarted
            connected={accounts.accounts.some((a) => a.status === "active")}
            hasActiveCampaign={activeCount > 0}
            hasSent={stats.data.sentTotal > 0}
          />
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            icon={Zap}
            label={t("dash.activeCampaigns")}
            loading={campaigns.isPending}
            value={numberFormat.format(activeCount)}
            hint={t("dash.activeOf", { total: numberFormat.format(campaignList.length) })}
          />
          <StatCard
            icon={Send}
            label={t("dash.sentToday")}
            loading={stats.isPending}
            value={stats.data ? numberFormat.format(stats.data.sentToday) : "–"}
            hint={
              stats.data
                ? t("dash.sentAllTime", { total: numberFormat.format(stats.data.sentTotal) })
                : undefined
            }
          />
          <StatCard
            icon={Users}
            label={t("nav.contacts")}
            loading={stats.isPending}
            value={stats.data ? numberFormat.format(stats.data.contacts) : "–"}
            hint={t("dash.contactsHint")}
          />
        </div>

        {accounts.accounts.length > 1 ? (
          accounts.accounts.map((a) => (
            <AccountCard key={a.id} loading={false} username={a.username} status={a.status} />
          ))
        ) : (
          <AccountCard
            loading={accounts.isPending}
            username={accounts.accounts[0]?.username}
            status={accounts.accounts[0]?.status}
          />
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="flex flex-col">
            <ListHeader
              title={t("dash.recentCampaigns")}
              to="/dashboard/campaigns"
              linkLabel={t("dash.viewAll")}
            />
            <CardContent className="flex-1">
              {campaigns.isPending ? (
                <ListSkeleton />
              ) : campaignList.length === 0 ? (
                <EmptyState
                  icon={Megaphone}
                  title={t("dash.noCampaigns")}
                  description={t("dash.noCampaignsDesc")}
                  action={
                    <Button asChild size="sm">
                      <Link to="/dashboard/campaigns">
                        <Plus aria-hidden="true" />
                        {t("campaigns.new")}
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="-mx-2">
                  {campaignList.slice(0, 5).map((campaign) => (
                    <li key={campaign.id}>
                      <Link
                        to="/dashboard/campaigns/$id"
                        params={{ id: campaign.id }}
                        className="flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <TriggerIcon trigger={campaign.trigger_type} className="size-8" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {campaign.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {tOr(`trigger.${campaign.trigger_type}`, campaign.trigger_type)}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              campaign.is_active ? "bg-emerald-500" : "bg-muted-foreground/40",
                            )}
                            aria-hidden="true"
                          />
                          {campaign.is_active ? t("common.active") : t("common.paused")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="flex flex-col">
            <ListHeader
              title={t("dash.recentActivity")}
              to="/dashboard/activity"
              linkLabel={t("dash.viewAll")}
            />
            <CardContent className="flex-1">
              {logs.isPending ? (
                <ListSkeleton />
              ) : logs.data && logs.data.length > 0 ? (
                <ul className="space-y-1">
                  {logs.data.map((log) => {
                    const eventMeta = EVENT_ICONS[log.event_type] ?? { icon: Activity };
                    const EventIcon = eventMeta.icon;
                    return (
                      <li key={log.id} className="flex items-center gap-3 py-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                          <EventIcon
                            className={cn("size-4", eventMeta.flipRtl && "rtl:-scale-x-100")}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm">
                            <span className="font-medium">
                              {tOr(`event.${log.event_type}`, log.event_type)}
                            </span>
                            {log.contact_username ? (
                              <span className="text-muted-foreground" dir="ltr">
                                {" "}
                                @{log.contact_username}
                              </span>
                            ) : null}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {log.campaign_name ?? t("dash.noCampaignShort")} ·{" "}
                            <time
                              dateTime={log.created_at}
                              title={new Date(log.created_at).toLocaleString(locale)}
                            >
                              {formatRelativeTime(log.created_at, locale)}
                            </time>
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              STATUS_DOT[log.status] ?? "bg-muted-foreground/40",
                            )}
                            aria-hidden="true"
                          />
                          {tOr(`status.${log.status}`, log.status)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState
                  icon={Activity}
                  title={t("dash.noActivity")}
                  description={t("dash.noActivityDesc")}
                />
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  loading,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string | undefined;
  loading: boolean;
}) {
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        </div>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-28" />
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
            {hint ? <p className="truncate text-xs text-muted-foreground">{hint}</p> : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ListHeader({
  title,
  to,
  linkLabel,
}: {
  title: string;
  to: "/dashboard/campaigns" | "/dashboard/activity";
  linkLabel: string;
}) {
  return (
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
      <CardTitle className="text-base">{title}</CardTitle>
      <Button asChild variant="ghost" size="sm" className="-me-2 text-muted-foreground">
        <Link to={to}>
          {linkLabel}
          <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
        </Link>
      </Button>
    </CardHeader>
  );
}

function ListSkeleton() {
  const { t } = useI18n();
  return (
    <div className="space-y-4 py-1" aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-3 w-12" />
        </div>
      ))}
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}

function AccountCard({
  loading,
  username,
  status,
}: {
  loading: boolean;
  username: string | undefined;
  status: string | undefined;
}) {
  const { t, tOr } = useI18n();
  let body: ReactNode;
  if (loading) {
    body = (
      <div className="flex items-center gap-4">
        <Skeleton className="size-11 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
    );
  } else if (username) {
    const active = status === "active";
    body = (
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
          <Instagram className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{t("dash.connectedAs")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold" dir="ltr">
              @{username}
            </span>
            <Badge
              variant={active ? "secondary" : "destructive"}
              className="gap-1.5 px-2 py-0 text-[11px] font-medium"
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  active ? "bg-emerald-500" : "bg-destructive-foreground",
                )}
                aria-hidden="true"
              />
              {tOr(`status.${status ?? ""}`, status ?? "")}
            </Badge>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/dashboard/settings/instagram">{t("common.manage")}</Link>
        </Button>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground">
          <Instagram className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm font-semibold">{t("dash.connectTitle")}</p>
          <p className="text-sm text-muted-foreground">{t("dash.connectHint")}</p>
        </div>
        <Button asChild size="sm">
          <Link to="/dashboard/settings/instagram">{t("dash.connect")}</Link>
        </Button>
      </div>
    );
  }
  return (
    <Card aria-label={t("dash.account")}>
      <CardContent className="p-5">{body}</CardContent>
    </Card>
  );
}

// Shown until the first automation has been sent.
function GettingStarted({
  connected,
  hasActiveCampaign,
  hasSent,
}: {
  connected: boolean;
  hasActiveCampaign: boolean;
  hasSent: boolean;
}) {
  const { t } = useI18n();
  if (connected && hasActiveCampaign && hasSent) return null;
  const steps: {
    done: boolean;
    title: string;
    to: "/dashboard/settings/instagram" | "/dashboard/campaigns" | "/dashboard/activity";
    cta: string;
  }[] = [
    {
      done: connected,
      title: t("onboarding.connect"),
      to: "/dashboard/settings/instagram",
      cta: t("onboarding.connectBtn"),
    },
    {
      done: hasActiveCampaign,
      title: t("onboarding.campaign"),
      to: "/dashboard/campaigns",
      cta: t("common.create"),
    },
    {
      done: hasSent,
      title: t("onboarding.test"),
      to: "/dashboard/activity",
      cta: t("onboarding.testBtn"),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const percent = Math.round((doneCount / steps.length) * 100);
  // The first unfinished step is the one to act on now.
  const currentIndex = steps.findIndex((s) => !s.done);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1.5">
            <CardTitle className="text-base">{t("onboarding.title")}</CardTitle>
            <CardDescription>{t("onboarding.desc")}</CardDescription>
          </div>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {t("onboarding.progress", { done: doneCount, total: steps.length })}
          </span>
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={doneCount}
          aria-label={t("onboarding.title")}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <ol className="divide-y rounded-lg border">
          {steps.map((step, index) => {
            const current = index === currentIndex;
            return (
              <li
                key={step.title}
                className={cn(
                  "flex flex-wrap items-center gap-3 px-4 py-3 text-sm sm:flex-nowrap",
                  current && "bg-muted/40",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    step.done
                      ? "bg-primary text-primary-foreground"
                      : current
                        ? "border-2 border-primary text-primary"
                        : "border text-muted-foreground",
                  )}
                >
                  {step.done ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1",
                    step.done && "text-muted-foreground line-through",
                    current && "font-medium",
                  )}
                >
                  {step.title}
                  {step.done ? <span className="sr-only"> — {t("onboarding.done")}</span> : null}
                </span>
                {!step.done ? (
                  <Button asChild size="sm" variant={current ? "default" : "outline"}>
                    <Link to={step.to}>{step.cta}</Link>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
