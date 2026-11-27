import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Megaphone, Plus, Search, SearchX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/app-header";
import { TriggerIcon } from "@/components/campaigns/trigger-icon";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { formatRelativeTime } from "@/components/common/relative-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  type Campaign,
  createCampaign,
  listCampaigns,
  toggleCampaign,
} from "@/lib/campaigns.functions";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/campaigns/")({
  head: () => ({
    meta: [
      { title: "Campaigns — InAuto" },
      { name: "description", content: "Create and manage your Instagram automations." },
    ],
  }),
  component: CampaignsPage,
});

type StatusFilter = "all" | "active" | "paused";

function CampaignsPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const fetchCampaigns = useServerFn(listCampaigns);
  const addCampaign = useServerFn(createCampaign);
  const toggle = useServerFn(toggleCampaign);
  const [name, setName] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const campaigns = useQuery({ queryKey: ["campaigns"], queryFn: () => fetchCampaigns() });

  const create = useMutation({
    mutationFn: (campaignName: string) => addCampaign({ data: { name: campaignName } }),
    onSuccess: (campaign) => {
      setName("");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      navigate({ to: "/dashboard/campaigns/$id", params: { id: campaign.id } });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("campaigns.createError")),
  });

  const toggleActive = useMutation({
    mutationFn: (input: { id: string; is_active: boolean }) => toggle({ data: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
    onError: (err) => toast.error(err instanceof Error ? err.message : t("campaigns.updateError")),
  });

  const all = campaigns.data ?? [];
  const needle = query.trim().toLowerCase();
  const visible = all.filter((c) => {
    if (filter === "active" && !c.is_active) return false;
    if (filter === "paused" && c.is_active) return false;
    if (needle === "") return true;
    return (
      c.name.toLowerCase().includes(needle) ||
      c.keywords.some((k) => k.toLowerCase().includes(needle))
    );
  });

  const newButton = (
    <Button onClick={() => setDialogOpen(true)}>
      <Plus aria-hidden="true" />
      {t("campaigns.new")}
    </Button>
  );

  const filters: { value: StatusFilter; label: string; count: number }[] = [
    { value: "all", label: t("status.all"), count: all.length },
    { value: "active", label: t("common.active"), count: all.filter((c) => c.is_active).length },
    { value: "paused", label: t("common.paused"), count: all.filter((c) => !c.is_active).length },
  ];

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          title={t("nav.campaigns")}
          description={t("campaigns.subtitle")}
          actions={newButton}
        />

        {campaigns.isSuccess && all.length > 0 ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("campaigns.search")}
                aria-label={t("campaigns.search")}
                className="ps-8"
              />
            </div>
            <div
              role="group"
              aria-label={t("campaigns.filter")}
              className="inline-flex w-fit rounded-lg border bg-muted/40 p-0.5"
            >
              {filters.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    filter === f.value
                      ? "bg-background font-medium text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label}
                  <span className="text-xs tabular-nums text-muted-foreground">{f.count}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {campaigns.isPending ? (
          <Card className="divide-y overflow-hidden" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-4">
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-64 max-w-full" />
                </div>
                <Skeleton className="h-5 w-9 rounded-full" />
              </div>
            ))}
            <span className="sr-only">{t("common.loading")}</span>
          </Card>
        ) : campaigns.isError ? (
          <EmptyState
            icon={AlertCircle}
            title={t("campaigns.loadError")}
            action={
              <Button variant="outline" size="sm" onClick={() => campaigns.refetch()}>
                {t("common.tryAgain")}
              </Button>
            }
          />
        ) : all.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title={t("campaigns.emptyTitle")}
            description={t("campaigns.empty")}
            action={newButton}
            className="py-16"
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={SearchX} title={t("campaigns.noMatch")} />
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y">
              {visible.map((campaign) => (
                <CampaignRow
                  key={campaign.id}
                  campaign={campaign}
                  onToggle={(checked) =>
                    toggleActive.mutate({ id: campaign.id, is_active: checked })
                  }
                />
              ))}
            </ul>
          </Card>
        )}
      </main>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setName("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmed = name.trim();
              if (trimmed) create.mutate(trimmed);
            }}
          >
            <DialogHeader className="pe-8 sm:text-start rtl:ps-8 rtl:pe-0">
              <DialogTitle>{t("campaigns.new")}</DialogTitle>
              <DialogDescription>{t("campaigns.newDesc")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="new-campaign-name">{t("editor.name")}</Label>
              <Input
                id="new-campaign-name"
                autoFocus
                dir="auto"
                maxLength={120}
                placeholder={t("campaigns.namePlaceholder")}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <DialogFooter className="gap-2 sm:space-x-0">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={create.isPending || name.trim() === ""}>
                {create.isPending ? t("common.creating") : t("common.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CampaignRow({
  campaign,
  onToggle,
}: {
  campaign: Campaign;
  onToggle: (checked: boolean) => void;
}) {
  const { t, tOr, locale } = useI18n();
  const keywords = campaign.keywords;
  const shown = keywords.slice(0, 3);
  const extra = keywords.length - shown.length;

  return (
    <li className="relative flex items-center gap-4 px-4 py-4 transition-colors hover:bg-muted/40 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset has-[a:focus-visible]:ring-ring">
      <TriggerIcon trigger={campaign.trigger_type} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/dashboard/campaigns/$id"
            params={{ id: campaign.id }}
            className="truncate text-sm font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {campaign.name}
          </Link>
          <Badge
            variant={campaign.is_active ? "default" : "secondary"}
            className="px-1.5 py-0 text-[11px] font-medium"
          >
            {campaign.is_active ? t("common.active") : t("common.paused")}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <span>{tOr(`trigger.${campaign.trigger_type}`, campaign.trigger_type)}</span>
          <span aria-hidden="true">·</span>
          {shown.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1">
              {shown.map((keyword, i) => (
                <span
                  key={`${keyword}-${i}`}
                  dir="auto"
                  className="max-w-[9rem] truncate rounded bg-muted px-1.5 py-0.5 font-medium text-foreground/80"
                >
                  {keyword}
                </span>
              ))}
              {extra > 0 ? <span className="tabular-nums">+{extra}</span> : null}
            </span>
          ) : (
            <span className="italic">{t("campaigns.anyKeyword")}</span>
          )}
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <time
            dateTime={campaign.updated_at}
            title={new Date(campaign.updated_at).toLocaleString(locale)}
            className="hidden sm:inline"
          >
            {t("campaigns.updated", { time: formatRelativeTime(campaign.updated_at, locale) })}
          </time>
        </div>
      </div>
      <Switch
        className="relative z-10"
        aria-label={t("campaigns.toggle", { name: campaign.name })}
        checked={campaign.is_active}
        onCheckedChange={onToggle}
      />
    </li>
  );
}
