import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Instagram, Plus, RefreshCw, TriangleAlert, Unplug } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { AppHeader } from "@/components/app-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/account.functions";
import {
  AI_DAILY_LIMIT,
  AI_MODELS,
  AI_REPLIES_ENABLED,
  DEFAULT_AI_MODEL,
  isAiModel,
  MAX_SYSTEM_PROMPT,
} from "@/lib/ai/models";
import {
  type ConnectedAccount,
  disconnectInstagram,
  getAiStatus,
  getAppMode,
  getWebhookInfo,
  startInstagramConnect,
  updateAiSettings,
} from "@/lib/instagram.functions";
import { useI18n } from "@/lib/i18n";
import { ACCOUNTS_QUERY_KEY, useAccounts } from "@/lib/use-accounts";
import { cn } from "@/lib/utils";

// Callback error codes that have a translated message (settings.err.<code>).
const CONNECT_ERRORS = ["account_taken", "invalid_state", "exchange_failed", "missing_params"];

const STATUS_DOT: Record<string, string> = {
  active: "bg-emerald-500",
  expired: "bg-amber-500",
  disconnected: "bg-muted-foreground",
};

export const Route = createFileRoute("/_authenticated/dashboard/settings/instagram")({
  validateSearch: (search: Record<string, unknown>) =>
    z
      .object({ connected: z.coerce.string().optional(), error: z.coerce.string().optional() })
      .parse(search),
  head: () => ({
    meta: [{ title: "Instagram settings — InAuto" }],
  }),
  component: InstagramSettings,
});

function InstagramSettings() {
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const { t, tOr, locale } = useI18n();
  const startConnect = useServerFn(startInstagramConnect);
  const disconnect = useServerFn(disconnectInstagram);
  const fetchWebhook = useServerFn(getWebhookInfo);

  const { accounts, isPending: accountsPending } = useAccounts();
  // Webhook setup values are a developer tool: only shown (and only served) in
  // mock mode, like the Simulate card.
  const fetchMode = useServerFn(getAppMode);
  const mode = useQuery({ queryKey: ["app-mode"], queryFn: () => fetchMode() });
  const showWebhook = mode.data?.mock === true;
  const webhook = useQuery({
    queryKey: ["webhook-info"],
    queryFn: () => fetchWebhook(),
    enabled: showWebhook,
  });

  useEffect(() => {
    if (search.connected === "1") toast.success(t("settings.connectedToast"));
    if (search.error)
      toast.error(
        CONNECT_ERRORS.includes(search.error)
          ? tOr(`settings.err.${search.error}`, search.error)
          : t("settings.err.generic", { error: search.error }),
      );
  }, [search.connected, search.error, t, tOr]);

  // Reconnect keeps the browser's Instagram login; adding another account
  // forces Instagram to ask which account to use.
  const connect = useMutation({
    mutationFn: (addAnother: boolean) => startConnect({ data: { addAnother } }),
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("auth.genericError")),
  });

  const disconnectMut = useMutation({
    mutationFn: (accountId: string) => disconnect({ data: { account_id: accountId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
      toast.success(t("settings.disconnectedToast"));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("auth.genericError")),
  });

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader title={t("nav.settings")} description={t("settings.pageDesc")} />

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("settings.connection")}</CardTitle>
            <CardDescription>{t("settings.connectionDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {accountsPending ? (
              <div className="flex items-center gap-4" aria-busy="true">
                <span className="sr-only">{t("common.loading")}</span>
                <Skeleton className="size-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-56 max-w-full" />
                </div>
              </div>
            ) : accounts.length > 0 ? (
              <>
                <ul className="divide-y rounded-lg border">
                  {accounts.map((acc) => (
                    <li
                      key={acc.id}
                      className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="relative shrink-0">
                          <span
                            className="flex size-12 items-center justify-center rounded-full bg-foreground text-background"
                            aria-hidden="true"
                          >
                            <Instagram className="size-6" />
                          </span>
                          <span
                            className={cn(
                              "absolute -end-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-card",
                              STATUS_DOT[acc.status] ?? "bg-muted-foreground",
                            )}
                            aria-hidden="true"
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium" dir="ltr">
                              @{acc.username}
                            </span>
                            <StatusBadge status={acc.status} />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {t("settings.connected", {
                              date: new Date(acc.connected_at).toLocaleString(locale),
                            })}
                            {acc.token_expires_at
                              ? t("settings.expires", {
                                  date: new Date(acc.token_expires_at).toLocaleDateString(locale),
                                })
                              : null}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <Button
                          variant="outline"
                          onClick={() => connect.mutate(false)}
                          disabled={connect.isPending}
                        >
                          <RefreshCw
                            className={cn(
                              "size-4",
                              connect.isPending && "animate-spin motion-reduce:animate-none",
                            )}
                            aria-hidden="true"
                          />
                          {t("settings.reconnect")}
                        </Button>
                        <Button
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => disconnectMut.mutate(acc.id)}
                          disabled={disconnectMut.isPending}
                        >
                          <Unplug className="size-4" aria-hidden="true" />
                          {t("settings.disconnect")}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => connect.mutate(true)}
                    disabled={connect.isPending}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    {connect.isPending ? t("settings.starting") : t("settings.addAccount")}
                  </Button>
                  <p className="text-xs text-muted-foreground">{t("settings.addAccountHint")}</p>
                </div>
              </>
            ) : (
              <EmptyState
                icon={Instagram}
                title={t("settings.notConnected")}
                description={t("settings.notConnectedDesc")}
                action={
                  <Button onClick={() => connect.mutate(false)} disabled={connect.isPending}>
                    <Instagram className="size-4" aria-hidden="true" />
                    {connect.isPending ? t("settings.starting") : t("dash.connect")}
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        {AI_REPLIES_ENABLED
          ? accounts.map((acc) => (
              <AiRepliesCard key={acc.id} account={acc} showUsername={accounts.length > 1} />
            ))
          : null}

        {showWebhook ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("settings.webhook")}</CardTitle>
              <CardDescription>{t("settings.webhookDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {webhook.isPending ? (
                <div className="space-y-4" aria-busy="true">
                  <span className="sr-only">{t("common.loading")}</span>
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : webhook.isError ? (
                <p className="text-sm text-destructive" role="alert">
                  {t("settings.webhookError")}
                </p>
              ) : (
                <>
                  <CopyField
                    id="webhook-url"
                    label={t("settings.callbackUrl")}
                    value={webhook.data.webhookUrl}
                    copyLabel={t("settings.copyUrl")}
                  />
                  <CopyField
                    id="verify-token"
                    label={t("settings.verifyToken")}
                    value={webhook.data.verifyToken}
                    copyLabel={t("settings.copyToken")}
                  />
                </>
              )}
            </CardContent>
          </Card>
        ) : null}

        <DeleteAccountCard />
      </main>
    </div>
  );
}

// Read-only monospace value with an icon button that copies it and briefly
// shows a check mark.
function CopyField({
  id,
  label,
  value,
  copyLabel,
}: {
  id: string;
  label: string;
  value: string;
  copyLabel: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("common.copied"));
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("common.copyFailed"));
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          readOnly
          value={value}
          dir="ltr"
          className="font-mono text-xs"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0"
          onClick={copy}
          aria-label={copyLabel}
          title={copyLabel}
        >
          {copied ? (
            <Check className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
        </Button>
      </div>
    </div>
  );
}

// Permanently deletes the InAuto account (and all its data) after the user
// types DELETE, then signs out.
function DeleteAccountCard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const deleteFn = useServerFn(deleteMyAccount);
  const { t } = useI18n();
  const [confirm, setConfirm] = useState("");

  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { confirm: "DELETE" } }),
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      toast.success(t("delete.done"));
      navigate({ to: "/", replace: true });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("editor.deleteError")),
  });

  return (
    <section className="space-y-3" aria-labelledby="danger-zone-title">
      <h2
        id="danger-zone-title"
        className="flex items-center gap-2 text-sm font-semibold text-destructive"
      >
        <TriangleAlert className="size-4" aria-hidden="true" />
        {t("settings.dangerZone")}
      </h2>
      <Card className="border-destructive/40 bg-destructive/[0.03]">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium">{t("delete.title")}</p>
            <p className="max-w-md text-sm text-muted-foreground">{t("delete.desc")}</p>
          </div>
          <AlertDialog onOpenChange={() => setConfirm("")}>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" className="shrink-0">
                {t("delete.title")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("delete.confirmTitle")}</AlertDialogTitle>
                <AlertDialogDescription>{t("delete.confirmDesc")}</AlertDialogDescription>
              </AlertDialogHeader>
              <Input
                aria-label={t("delete.confirmDesc")}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="DELETE"
                dir="ltr"
                autoComplete="off"
              />
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  disabled={confirm !== "DELETE" || remove.isPending}
                  onClick={() => remove.mutate()}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {t("delete.title")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </section>
  );
}

// AI replies answer DMs that match no campaign keyword.
function AiRepliesCard({
  account,
  showUsername,
}: {
  account: ConnectedAccount;
  showUsername: boolean;
}) {
  const queryClient = useQueryClient();
  const saveFn = useServerFn(updateAiSettings);
  const { t } = useI18n();
  const fetchStatus = useServerFn(getAiStatus);
  const status = useQuery({ queryKey: ["ai-status"], queryFn: () => fetchStatus() });

  const [enabled, setEnabled] = useState(account.ai_enabled);
  const [prompt, setPrompt] = useState(account.ai_system_prompt ?? "");
  const [model, setModel] = useState(
    isAiModel(account.ai_model) ? account.ai_model : DEFAULT_AI_MODEL,
  );

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          account_id: account.id,
          ai_enabled: enabled,
          ai_system_prompt: prompt.trim(),
          ai_model: model,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
      toast.success(t("ai.saved"));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("editor.saveError")),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {showUsername ? t("ai.titleFor", { username: account.username }) : t("ai.title")}
        </CardTitle>
        <CardDescription>{t("ai.desc", { limit: AI_DAILY_LIMIT })}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {status.data && !status.data.configured ? (
          <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            {t("ai.noKey")}
          </p>
        ) : null}
        <div className="flex items-center justify-between">
          <Label htmlFor={`ai-enabled-${account.id}`}>{t("ai.enable")}</Label>
          <Switch id={`ai-enabled-${account.id}`} checked={enabled} onCheckedChange={setEnabled} />
        </div>
        <div className="space-y-2">
          <Label>{t("ai.model")}</Label>
          <Select
            value={model}
            onValueChange={(v) => setModel(isAiModel(v) ? v : DEFAULT_AI_MODEL)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AI_MODELS.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`ai-prompt-${account.id}`}>{t("ai.instructions")}</Label>
          <Textarea
            id={`ai-prompt-${account.id}`}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={MAX_SYSTEM_PROMPT}
            rows={5}
            placeholder={t("ai.placeholder", { username: account.username })}
          />
        </div>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? t("common.saving") : t("ai.save")}
        </Button>
      </CardContent>
    </Card>
  );
}
