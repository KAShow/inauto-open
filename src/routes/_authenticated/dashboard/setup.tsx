import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CircleCheck, CircleDashed, Copy, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/app-header";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { lovableJobsMessage, scheduledJobsSql } from "@/lib/scheduled-jobs";
import { getSetupStatus } from "@/lib/setup.functions";

export const Route = createFileRoute("/_authenticated/dashboard/setup")({
  head: () => ({
    meta: [{ title: "Server setup — InAuto" }],
  }),
  component: Setup,
});

// Created in the browser and shown once; the owner pastes it into the secrets screen.
function randomValue(kind: "base64" | "hex"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return kind === "base64"
    ? btoa(String.fromCharCode(...bytes))
    : Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function CopyValue({ value }: { value: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-2">
      <code
        dir="ltr"
        className="min-w-0 flex-1 break-all rounded-md bg-secondary px-2 py-1 text-xs"
      >
        {value}
      </code>
      <Button
        variant="outline"
        size="icon"
        aria-label={t("setup.copy")}
        onClick={() => {
          navigator.clipboard.writeText(value).then(() => toast.success(t("setup.copied")));
        }}
      >
        <Copy className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

function CopyBlock({ text }: { text: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <pre dir="ltr" className="max-h-56 overflow-auto rounded-md bg-secondary p-3 text-xs">
        {text}
      </pre>
      <Button
        onClick={() => {
          navigator.clipboard.writeText(text).then(() => toast.success(t("setup.copied")));
        }}
      >
        <Copy className="size-4" aria-hidden="true" />
        {t("setup.copy")}
      </Button>
    </div>
  );
}

function StateMark({ ok }: { ok: boolean }) {
  const { t } = useI18n();
  const Icon = ok ? CircleCheck : CircleDashed;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium ${ok ? "text-emerald-600" : "text-amber-600"}`}
    >
      <Icon className="size-4" aria-hidden="true" />
      {ok ? t("setup.done") : t("setup.missing")}
    </span>
  );
}

function SecretRow({
  name,
  help,
  ok,
  suggested,
  generate,
}: {
  name: string;
  help: string;
  ok: boolean;
  suggested?: string;
  generate?: "base64" | "hex";
}) {
  const { t } = useI18n();
  const [generated, setGenerated] = useState<string | null>(null);
  const value = generated ?? suggested;
  return (
    <li className="space-y-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <code dir="ltr" className="text-sm font-semibold">
          {name}
        </code>
        <StateMark ok={ok} />
      </div>
      <p className="text-sm text-muted-foreground">{help}</p>
      {!ok && value ? <CopyValue value={value} /> : null}
      {!ok && generate && !generated ? (
        <Button variant="outline" size="sm" onClick={() => setGenerated(randomValue(generate))}>
          {t("setup.generate")}
        </Button>
      ) : null}
    </li>
  );
}

function Setup() {
  const { t } = useI18n();
  const fetchStatus = useServerFn(getSetupStatus);
  const status = useQuery({ queryKey: ["setup-status"], queryFn: () => fetchStatus() });

  const data = status.data;
  const appUrl = data?.isOwner ? data.appUrl : null;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const links = appUrl
    ? ([
        ["setup.redirectUri", `${appUrl}/api/instagram/callback`],
        ["setup.webhookUrl", `${appUrl}/api/webhooks/instagram`],
        ["setup.deauthorizeUrl", `${appUrl}/api/instagram/deauthorize`],
        ["setup.deletionUrl", `${appUrl}/api/instagram/data-deletion`],
      ] as const)
    : [];

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-6 py-10">
        <PageHeader
          title={t("setup.title")}
          description={t("setup.desc")}
          actions={
            <Button variant="outline" onClick={() => status.refetch()}>
              <RefreshCw
                className={`size-4 ${status.isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {t("setup.refresh")}
            </Button>
          }
        />

        {status.isPending ? <Skeleton className="h-48 w-full" /> : null}
        {status.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t("setup.loadError", { error: status.error.message })}
          </p>
        ) : null}
        {data && !data.isOwner ? (
          <p className="text-sm text-muted-foreground">{t("setup.notOwner")}</p>
        ) : null}

        {data?.isOwner ? (
          <>
            {data.mock ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {t("setup.mockWarning")}
              </p>
            ) : null}

            <Card>
              <CardHeader>
                <CardTitle>{t("setup.secrets")}</CardTitle>
                <CardDescription>{t("setup.secretsDesc")}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  <SecretRow
                    name="APP_URL"
                    help={t("setup.appUrlHelp")}
                    ok={data.appUrl !== null}
                    suggested={origin}
                  />
                  <SecretRow
                    name="TOKEN_ENCRYPTION_KEY"
                    help={t("setup.encryptionHelp")}
                    ok={data.hasEncryptionKey}
                    generate="base64"
                  />
                  <SecretRow
                    name="INSTAGRAM_VERIFY_TOKEN"
                    help={t("setup.verifyHelp")}
                    ok={data.verifyToken !== null}
                    generate="hex"
                  />
                  <SecretRow
                    name="INSTAGRAM_APP_ID"
                    help={t("setup.appIdHelp")}
                    ok={data.hasAppId}
                  />
                  <SecretRow
                    name="INSTAGRAM_APP_SECRET"
                    help={t("setup.appSecretHelp")}
                    ok={data.hasAppSecret}
                  />
                  <SecretRow
                    name="INSTAGRAM_CONFIG_ID"
                    help={t("setup.configIdHelp")}
                    ok={data.unifiedLogin}
                  />
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("setup.meta")}</CardTitle>
                <CardDescription>{t("setup.metaDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {links.map(([label, url]) => (
                  <div key={label} className="space-y-1">
                    <p className="text-sm font-medium">{t(label)}</p>
                    <CopyValue value={url} />
                  </div>
                ))}
                {data.verifyToken ? (
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{t("setup.verifyToken")}</p>
                    <CopyValue value={data.verifyToken} />
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-3">
                  {t("setup.jobs")}
                  <StateMark ok={data.jobsReady} />
                </CardTitle>
                <CardDescription>{t("setup.jobsDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {appUrl ? (
                  <>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">{t("setup.jobsLovable")}</p>
                      <p className="text-sm text-muted-foreground">{t("setup.jobsLovableHelp")}</p>
                      <CopyBlock text={lovableJobsMessage(appUrl)} />
                    </div>
                    <details className="space-y-2">
                      <summary className="cursor-pointer text-sm font-medium">
                        {t("setup.jobsOther")}
                      </summary>
                      <p className="text-sm text-muted-foreground">{t("setup.jobsOtherHelp")}</p>
                      <CopyBlock text={scheduledJobsSql(appUrl)} />
                    </details>
                    <p className="text-sm text-muted-foreground">{t("setup.jobsAfter")}</p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("setup.jobsNeedUrl")}</p>
                )}
              </CardContent>
            </Card>
          </>
        ) : null}
      </main>
    </div>
  );
}
