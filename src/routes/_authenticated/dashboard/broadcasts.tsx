import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Info, Megaphone, Plus, RotateCw, Save, Send, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/app-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { RelativeTime } from "@/components/common/relative-time";
import { StatusBadge } from "@/components/common/status-badge";
import { ButtonsEditor } from "@/components/steps-editor";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { FlowButton } from "@/lib/automation/flow";
import {
  type Broadcast,
  createBroadcast,
  deleteBroadcast,
  listBroadcasts,
  MAX_RECIPIENTS,
  previewAudience,
  RECENT_WINDOW_HOURS,
  sendBroadcastBatch,
} from "@/lib/broadcasts.functions";
import { useI18n } from "@/lib/i18n";
import { useAccounts } from "@/lib/use-accounts";
import { cn } from "@/lib/utils";

const MAX_TEXT = 1000;

export const Route = createFileRoute("/_authenticated/dashboard/broadcasts")({
  head: () => ({
    meta: [{ title: "Broadcasts — InAuto" }],
  }),
  component: BroadcastsPage,
});

function BroadcastsPage() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const fetchBroadcasts = useServerFn(listBroadcasts);
  const createFn = useServerFn(createBroadcast);
  const sendFn = useServerFn(sendBroadcastBatch);
  const removeFn = useServerFn(deleteBroadcast);
  const previewFn = useServerFn(previewAudience);

  const accounts = useAccounts();
  const account = { isPending: accounts.isPending, data: accounts.selected };
  const broadcasts = useQuery({ queryKey: ["broadcasts"], queryFn: () => fetchBroadcasts() });

  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [buttons, setButtons] = useState<FlowButton[]>([]);
  // Live progress of the broadcast currently being sent from this tab.
  const [progress, setProgress] = useState<{ id: string; done: number; total: number } | null>(
    null,
  );

  const accountId = account.data?.status === "active" ? account.data.id : null;
  const preview = useQuery({
    queryKey: ["broadcast-audience", accountId],
    queryFn: () => previewFn({ data: { account_id: accountId as string } }),
    enabled: accountId !== null,
  });

  const cleanButtons = buttons
    .map((b) => ({ title: b.title.trim(), url: b.url.trim() }))
    .filter((b) => b.title !== "" && b.url !== "");

  const create = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          account_id: accountId as string,
          name: name.trim(),
          text: text.trim(),
          ...(cleanButtons.length ? { buttons: cleanButtons } : {}),
          audience: "recent",
        },
      }),
    onSuccess: () => {
      setName("");
      setText("");
      setButtons([]);
      queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
      toast.success(t("bc.saved"));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("campaigns.createError")),
  });

  // Sends batch after batch until the server reports done. Also used to
  // resume a broadcast left in "sending" (e.g. the tab was closed).
  const send = useMutation({
    mutationFn: async (id: string) => {
      for (;;) {
        const { broadcast, done } = await sendFn({ data: { id } });
        setProgress({
          id,
          done: broadcast.sent_count + broadcast.failed_count,
          total: broadcast.total_count,
        });
        queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
        if (done) return broadcast;
      }
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["logs"] });
      toast.success(t("bc.done", { sent: result.sent_count, total: result.total_count }));
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
      toast.error(err instanceof Error ? err.message : t("bc.sendError"));
    },
    onSettled: () => setProgress(null),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ data: { id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["broadcasts"] }),
    onError: (err) => toast.error(err instanceof Error ? err.message : t("editor.deleteError")),
  });

  const list = broadcasts.data ?? [];
  const recipientCount = preview.data ? Math.min(preview.data.count, MAX_RECIPIENTS) : null;
  const capped = preview.data ? preview.data.count > MAX_RECIPIENTS : false;

  function focusComposer() {
    const input = document.getElementById("bc-name");
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    input?.focus({ preventScroll: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          title={t("nav.broadcasts")}
          description={t("bc.pageDesc")}
          actions={
            accountId ? (
              <Button onClick={focusComposer}>
                <Plus className="size-4" aria-hidden="true" />
                {t("bc.new")}
              </Button>
            ) : null
          }
        />

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("bc.new")}</CardTitle>
            <CardDescription>{t("bc.composerDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {account.isPending ? (
              <div className="space-y-4" aria-busy="true">
                <span className="sr-only">{t("common.loading")}</span>
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-9 w-32" />
              </div>
            ) : !accountId ? (
              <EmptyState icon={Megaphone} title={t("bc.needAccount")} />
            ) : (
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <form
                  className="space-y-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim() !== "" && text.trim() !== "") create.mutate();
                  }}
                >
                  <div className="space-y-2">
                    <Label htmlFor="bc-name">{t("bc.name")}</Label>
                    <Input
                      id="bc-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={120}
                      placeholder={t("bc.namePlaceholder")}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <Label htmlFor="bc-text">{t("bc.message")}</Label>
                      <span
                        id="bc-text-count"
                        className={cn(
                          "text-xs tabular-nums text-muted-foreground",
                          text.length >= MAX_TEXT * 0.9 && "text-amber-700 dark:text-amber-400",
                        )}
                      >
                        {t("bc.charCount", { count: text.length, max: MAX_TEXT })}
                      </span>
                    </div>
                    <Textarea
                      id="bc-text"
                      dir="auto"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      maxLength={MAX_TEXT}
                      rows={5}
                      aria-describedby="bc-text-count"
                      className="resize-y"
                    />
                  </div>

                  <ButtonsEditor stepId="broadcast" buttons={buttons} onChange={setButtons} />

                  <div className="space-y-3 rounded-lg border p-4">
                    <div className="flex items-center gap-3">
                      <span
                        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                        aria-hidden="true"
                      >
                        <Users className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-muted-foreground">{t("bc.recipientsTitle")}</p>
                        <p className="text-sm font-medium" aria-live="polite">
                          {recipientCount !== null
                            ? t("bc.recipients", { count: recipientCount })
                            : t("bc.counting")}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("bc.audienceWindow", { hours: RECENT_WINDOW_HOURS })}
                      {capped ? ` · ${t("bc.capped", { max: MAX_RECIPIENTS })}` : null}
                    </p>
                    <div className="flex gap-2 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                      <Info className="mt-px size-4 shrink-0" aria-hidden="true" />
                      <p>{t("bc.desc", { hours: RECENT_WINDOW_HOURS, max: MAX_RECIPIENTS })}</p>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={create.isPending || name.trim() === "" || text.trim() === ""}
                  >
                    <Save className="size-4" aria-hidden="true" />
                    {create.isPending ? t("common.saving") : t("bc.saveDraft")}
                  </Button>
                </form>

                <aside className="space-y-2 lg:sticky lg:top-6 lg:self-start">
                  <p className="text-sm font-medium">{t("bc.preview")}</p>
                  <p className="text-xs text-muted-foreground">{t("bc.previewHint")}</p>
                  <DmPreview
                    username={account.data?.username ?? ""}
                    text={text}
                    buttons={buttons}
                  />
                </aside>
              </div>
            )}
          </CardContent>
        </Card>

        <section className="space-y-3" aria-labelledby="bc-list-title">
          <h2 id="bc-list-title" className="text-base font-semibold">
            {t("bc.list")}
          </h2>
          {broadcasts.isPending ? (
            <Card className="divide-y" aria-busy="true">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="space-y-2 p-4">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-full max-w-md" />
                  <Skeleton className="h-3 w-32" />
                </div>
              ))}
              <span className="sr-only">{t("common.loading")}</span>
            </Card>
          ) : broadcasts.isError ? (
            <Card className="p-6">
              <p className="text-sm text-destructive" role="alert">
                {t("bc.loadError")}
              </p>
            </Card>
          ) : list.length === 0 ? (
            <EmptyState icon={Megaphone} title={t("bc.empty")} description={t("bc.emptyDesc")} />
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y">
                {list.map((b) => (
                  <BroadcastRow
                    key={b.id}
                    broadcast={b}
                    sending={send.isPending && send.variables === b.id}
                    progress={progress?.id === b.id ? progress : null}
                    busy={send.isPending}
                    onSend={() => send.mutate(b.id)}
                    onDelete={() => remove.mutate(b.id)}
                  />
                ))}
              </ul>
            </Card>
          )}
        </section>
      </main>
    </div>
  );
}

// How the DM lands in the recipient's inbox: an incoming bubble from the
// connected account, with link buttons stacked underneath.
function DmPreview({
  username,
  text,
  buttons,
}: {
  username: string;
  text: string;
  buttons: FlowButton[];
}) {
  const { t } = useI18n();
  const titles = buttons.map((b) => b.title.trim()).filter((title) => title !== "");
  const initial = username ? username.charAt(0).toUpperCase() : "?";
  return (
    <div className="overflow-hidden rounded-2xl border bg-muted/30">
      <div className="flex items-center gap-2 border-b bg-card px-4 py-3">
        <span
          className="flex size-7 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background"
          aria-hidden="true"
        >
          {initial}
        </span>
        <span className="truncate text-sm font-medium">{username ? `@${username}` : "—"}</span>
      </div>
      <div className="flex min-h-40 items-end gap-2 p-4">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[10px] font-semibold text-background"
          aria-hidden="true"
        >
          {initial}
        </span>
        <div className="min-w-0 max-w-[85%] space-y-1.5">
          <div
            dir="auto"
            className="rounded-2xl rounded-es-md border bg-card px-3.5 py-2 text-sm break-words whitespace-pre-wrap"
          >
            {text.trim() !== "" ? (
              text
            ) : (
              <span className="text-muted-foreground">{t("bc.previewEmpty")}</span>
            )}
          </div>
          {titles.map((title, i) => (
            <div
              key={i}
              dir="auto"
              className="truncate rounded-xl border bg-card px-3 py-2 text-center text-sm font-medium"
            >
              {title}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BroadcastRow({
  broadcast,
  sending,
  progress,
  busy,
  onSend,
  onDelete,
}: {
  broadcast: Broadcast;
  sending: boolean;
  progress: { done: number; total: number } | null;
  busy: boolean;
  onSend: () => void;
  onDelete: () => void;
}) {
  const b = broadcast;
  const { t } = useI18n();
  const showProgress = progress !== null || b.status === "sending";
  const done = progress?.done ?? b.sent_count + b.failed_count;
  const total = progress?.total ?? b.total_count;
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 truncate font-medium">{b.name}</p>
            <StatusBadge status={b.status} />
          </div>
          <p
            dir="auto"
            className="line-clamp-2 text-sm break-words text-muted-foreground"
            title={b.message.text}
          >
            {b.message.text}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" aria-hidden="true" />
              {t("bc.recentShort", { hours: RECENT_WINDOW_HOURS })}
            </span>
            <RelativeTime value={b.created_at} />
            {b.status !== "draft" && !showProgress ? (
              <span className="tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-400">
                  {t("bc.statSent", { count: b.sent_count })}
                </span>{" "}
                {t("bc.statTotal", { count: b.total_count })}
                {b.failed_count > 0 ? (
                  <span className="text-destructive">
                    {" · "}
                    {t("bc.statFailed", { count: b.failed_count })}
                  </span>
                ) : null}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {b.status === "sending" && !sending ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={onSend}>
              <RotateCw className="size-4" aria-hidden="true" />
              {t("bc.resume")}
            </Button>
          ) : null}
          {b.status === "draft" ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" disabled={busy}>
                  <Send className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                  {sending ? t("bc.sending") : t("bc.send")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("bc.confirmTitle", { name: b.name })}</AlertDialogTitle>
                  <AlertDialogDescription>{t("bc.confirmDesc")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                  <AlertDialogAction onClick={onSend}>{t("bc.send")}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}
          {b.status !== "sending" ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {t("common.delete")}
            </Button>
          ) : null}
        </div>
      </div>

      {showProgress ? (
        <div className="space-y-1.5">
          <Progress
            value={pct}
            aria-label={t("bc.progressLabel")}
            className="h-1.5 rtl:-scale-x-100"
          />
          <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {progress
              ? t("bc.sendingProgress", { done: progress.done, total: progress.total })
              : `${done} / ${total}`}
          </p>
        </div>
      ) : null}
    </li>
  );
}
