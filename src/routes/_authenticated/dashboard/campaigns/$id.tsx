import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CircleDot,
  Eye,
  ImageIcon,
  Info,
  ListChecks,
  type LucideIcon,
  MessageSquareText,
  Save,
  Trash2,
  Zap,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/app-header";
import { KeywordsInput } from "@/components/campaigns/keywords-input";
import { MessagePreview } from "@/components/campaigns/message-preview";
import { TRIGGER_META } from "@/components/campaigns/trigger-meta";
import { EmptyState } from "@/components/common/empty-state";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StepsEditor } from "@/components/steps-editor";
import {
  asCampaignTrigger,
  CAMPAIGN_TRIGGERS,
  type CampaignStep,
  type CampaignTrigger,
  deleteCampaign,
  getCampaign,
  updateCampaign,
} from "@/lib/campaigns.functions";
import { MAX_PUBLIC_REPLIES, newStep, splitReplyVariants } from "@/lib/automation/flow";
import { DEFAULT_REPLY_DELAY, MAX_FACTS } from "@/lib/automation/leads";
import { listAccountMedia } from "@/lib/instagram.functions";
import { useI18n } from "@/lib/i18n";
import { useAccounts } from "@/lib/use-accounts";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/campaigns/$id")({
  head: () => ({
    meta: [{ title: "Edit campaign — InAuto" }],
  }),
  component: CampaignEditor,
});

// Radio "card" styling shared by the trigger and match-mode pickers. The real
// <input type="radio"> stays in the DOM (visually hidden) for keyboard + a11y.
const OPTION_CARD =
  "relative flex cursor-pointer gap-3 rounded-lg border bg-card p-3 text-start transition-colors hover:bg-muted/40 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring";

function CampaignEditor() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const fetchCampaign = useServerFn(getCampaign);
  const saveFn = useServerFn(updateCampaign);
  const removeFn = useServerFn(deleteCampaign);
  const fetchMedia = useServerFn(listAccountMedia);

  const campaign = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => fetchCampaign({ data: { id } }),
  });
  const accounts = useAccounts();
  // The campaign's own account wins over the header's selection, so opening an
  // old campaign never moves it to another account. An explicit pick in the
  // editor overrides both.
  const [pickedAccountId, setPickedAccountId] = useState<string | null>(null);
  const campaignAccountId = campaign.data?.account_id ?? null;
  const wantedAccountId = pickedAccountId ?? campaignAccountId;
  const account =
    accounts.accounts.find((a) => a.id === wantedAccountId) ??
    (wantedAccountId === null ? accounts.selected : null);
  const accountId = account?.id ?? null;
  const media = useQuery({
    queryKey: ["account-media", accountId],
    queryFn: () => fetchMedia({ data: { account_id: accountId as string } }),
    enabled: accountId !== null,
    retry: false,
  });

  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState<CampaignTrigger>("comment");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [matchMode, setMatchMode] = useState<"contains" | "exact">("contains");
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [steps, setSteps] = useState<CampaignStep[]>([newStep("start")]);
  const [publicReply, setPublicReply] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [endsAt, setEndsAt] = useState("");
  const [leadMode, setLeadMode] = useState(false);
  const [replyDelay, setReplyDelay] = useState(false);
  const [facts, setFacts] = useState("");
  const [aiReplies, setAiReplies] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (campaign.data && !initialized) {
      setName(campaign.data.name);
      setTriggerType(asCampaignTrigger(campaign.data.trigger_type));
      setKeywords((campaign.data.keywords ?? []).map((k) => k.trim()).filter((k) => k !== ""));
      setMatchMode(campaign.data.match_mode === "exact" ? "exact" : "contains");
      setMediaIds(campaign.data.media_ids ?? []);
      setSteps(
        campaign.data.actions.steps?.length ? campaign.data.actions.steps : [newStep("start")],
      );
      setPublicReply((campaign.data.actions.public_replies ?? []).join("\n"));
      setIsActive(campaign.data.is_active);
      setEndsAt(toLocalInput(campaign.data.ends_at));
      setLeadMode(campaign.data.actions.lead_mode === true);
      setReplyDelay(Boolean(campaign.data.actions.reply_delay));
      setFacts(campaign.data.actions.facts ?? "");
      setAiReplies(campaign.data.actions.ai_replies === true);
      setInitialized(true);
    }
  }, [campaign.data, initialized]);

  // Unsaved-changes tracking: compare the editable state to the last saved one.
  const snapshot = JSON.stringify({
    name,
    triggerType,
    keywords,
    matchMode,
    mediaIds,
    steps,
    publicReply,
    isActive,
    endsAt,
    leadMode,
    replyDelay,
    facts,
    aiReplies,
    pickedAccountId,
  });
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const savingSnapshot = useRef<string | null>(null);
  useEffect(() => {
    if (initialized && savedSnapshot === null) setSavedSnapshot(snapshot);
  }, [initialized, savedSnapshot, snapshot]);
  const dirty = savedSnapshot !== null && snapshot !== savedSnapshot;

  // Drop empty buttons / quick replies before validation.
  const cleanSteps: CampaignStep[] = steps.map((step) => {
    const buttons = (step.buttons ?? [])
      .map((b) => ({ title: b.title.trim(), url: b.url.trim() }))
      .filter((b) => b.title !== "" && b.url !== "");
    const quick = (step.quick_replies ?? [])
      .map((q) => ({ title: q.title.trim(), next: q.next }))
      .filter((q) => q.title !== "" && q.next !== "");
    return {
      id: step.id,
      text: step.text.trim(),
      ...(buttons.length ? { buttons } : {}),
      ...(quick.length ? { quick_replies: quick } : {}),
    };
  });
  const entryText = cleanSteps[0]?.text ?? "";
  const publicReplies = splitReplyVariants(publicReply);

  const save = useMutation({
    mutationFn: (opts?: { draft?: boolean }) =>
      saveFn({
        data: {
          id,
          name: name.trim(),
          account_id: accountId ?? campaignAccountId,
          trigger_type: triggerType,
          keywords: keywords.map((k) => k.trim()).filter((k) => k !== ""),
          match_mode: matchMode,
          media_ids: triggerType === "comment" ? mediaIds : [],
          actions: {
            steps: cleanSteps,
            ...(publicReplies.length ? { public_replies: publicReplies } : {}),
            ...(triggerType === "comment" && leadMode ? { lead_mode: true } : {}),
            ...(triggerType === "comment" && replyDelay
              ? { reply_delay: DEFAULT_REPLY_DELAY }
              : {}),
            ...(facts.trim() !== "" ? { facts: facts.trim() } : {}),
            ...(triggerType === "comment" && leadMode && aiReplies ? { ai_replies: true } : {}),
          },
          // Drafts are always saved paused so an incomplete campaign never runs.
          is_active: opts?.draft ? false : isActive,
          ends_at: fromLocalInput(endsAt),
        },
      }),
    onSuccess: (_data, opts) => {
      if (opts?.draft) {
        setIsActive(false);
        // Re-baseline after isActive flips so the page shows "all saved".
        setSavedSnapshot(null);
      } else if (savingSnapshot.current !== null) setSavedSnapshot(savingSnapshot.current);
      queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success(opts?.draft ? t("editor.draftSaved") : t("editor.saved"));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("editor.saveError")),
  });

  const remove = useMutation({
    mutationFn: () => removeFn({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      navigate({ to: "/dashboard/campaigns" });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("editor.deleteError")),
  });

  function toggleMedia(mediaId: string, checked: boolean) {
    setMediaIds((prev) => (checked ? [...prev, mediaId] : prev.filter((m) => m !== mediaId)));
  }

  function doSave() {
    savingSnapshot.current = snapshot;
    save.mutate({});
  }

  // Empty keywords match every message, so an active campaign with no keywords
  // (and, for comments, no selected posts) replies to everyone: confirm first.
  const noKeywords = keywords.every((k) => k.trim() === "");
  const catchAll =
    isActive &&
    noKeywords &&
    ((triggerType === "comment" && mediaIds.length === 0) || triggerType === "dm");
  const [confirmCatchAll, setConfirmCatchAll] = useState(false);

  function handleSave() {
    if (catchAll) setConfirmCatchAll(true);
    else doSave();
  }

  const blocker =
    name.trim() === "" ? t("editor.needName") : entryText === "" ? t("editor.needText") : null;
  // Wait for the account query: saving before it resolves would store no account.
  const canSave = !save.isPending && !accounts.isPending && blocker === null;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <Button asChild variant="ghost" size="sm" className="-ms-2 text-muted-foreground">
          <Link to="/dashboard/campaigns">
            <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
            {t("editor.back")}
          </Link>
        </Button>

        {campaign.isPending ? (
          <EditorSkeleton />
        ) : campaign.isError ? (
          <EmptyState
            icon={AlertCircle}
            title={t("editor.loadError")}
            className="mt-6"
            action={
              <Button variant="outline" size="sm" onClick={() => campaign.refetch()}>
                {t("common.tryAgain")}
              </Button>
            }
          />
        ) : (
          <>
            <div className="mt-4 mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
                  <TriggerGlyph trigger={triggerType} className="size-5" />
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-2xl font-semibold tracking-tight" dir="auto">
                    {name.trim() || t("editor.untitled")}
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    {t(TRIGGER_META[triggerType].label)}
                  </p>
                </div>
              </div>
              <label
                htmlFor="active"
                className="flex w-fit cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 py-2"
              >
                <span
                  className={cn(
                    "size-2 rounded-full",
                    isActive ? "bg-emerald-500" : "bg-muted-foreground/40",
                  )}
                  aria-hidden="true"
                />
                <span className="text-sm font-medium">{t("editor.active")}</span>
                <Switch id="active" checked={isActive} onCheckedChange={setIsActive} />
              </label>
            </div>

            {!accounts.isPending && !account ? (
              <p
                role="alert"
                className="mb-6 flex gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-800 dark:text-amber-300"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{t("editor.noAccount")}</span>
              </p>
            ) : null}

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="min-w-0 space-y-6">
                <Section
                  n={1}
                  icon={Zap}
                  title={t("editor.trigger")}
                  description={t("editor.triggerDesc")}
                >
                  {accounts.accounts.length > 1 || (accounts.accounts.length > 0 && !account) ? (
                    <div className="space-y-2">
                      <Label htmlFor="campaign-account">{t("editor.account")}</Label>
                      <Select
                        {...(accountId ? { value: accountId } : {})}
                        onValueChange={(value) => {
                          setPickedAccountId(value);
                          // Posts belong to one account: the old selection no longer applies.
                          setMediaIds([]);
                        }}
                      >
                        <SelectTrigger id="campaign-account">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.accounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              <span dir="ltr">@{a.username}</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">{t("editor.accountHint")}</p>
                    </div>
                  ) : null}
                  <div className="space-y-2">
                    <Label htmlFor="name">{t("editor.name")}</Label>
                    <Input
                      id="name"
                      dir="auto"
                      value={name}
                      placeholder={t("campaigns.namePlaceholder")}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={120}
                    />
                  </div>
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium">{t("editor.trigger")}</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {CAMPAIGN_TRIGGERS.map((trigger) => {
                        const meta = TRIGGER_META[trigger];
                        return (
                          <label key={trigger} className={OPTION_CARD}>
                            <input
                              type="radio"
                              name="trigger"
                              value={trigger}
                              checked={triggerType === trigger}
                              onChange={() => setTriggerType(trigger)}
                              className="peer sr-only"
                            />
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground peer-checked:bg-primary peer-checked:text-primary-foreground">
                              <TriggerGlyph trigger={trigger} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">{t(meta.label)}</span>
                              <span className="block text-xs text-muted-foreground">
                                {t(meta.hint)}
                              </span>
                            </span>
                            <Check
                              className="invisible absolute end-3 top-3 size-4 text-primary peer-checked:visible"
                              aria-hidden="true"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                  {triggerType === "story_mention" || triggerType === "story_reply" ? (
                    <p className="flex gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {triggerType === "story_mention"
                          ? t("editor.mentionHelp")
                          : t("editor.storyReplyHelp")}
                      </span>
                    </p>
                  ) : null}
                </Section>

                <Section
                  n={2}
                  icon={CircleDot}
                  title={t("editor.matching")}
                  description={t("editor.matchingDesc")}
                >
                  <div className="space-y-2">
                    <Label htmlFor="keywords">{t("editor.keywords")}</Label>
                    <KeywordsInput
                      id="keywords"
                      value={keywords}
                      onChange={setKeywords}
                      describedBy="keywords-help"
                    />
                    <p id="keywords-help" className="text-xs text-muted-foreground">
                      {t("editor.keywordsHelp")}
                    </p>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium">{t("editor.matchMode")}</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(
                        [
                          ["contains", t("editor.contains"), t("editor.containsHint")],
                          ["exact", t("editor.exact"), t("editor.exactHint")],
                        ] as const
                      ).map(([mode, label, hint]) => (
                        <label key={mode} className={OPTION_CARD}>
                          <input
                            type="radio"
                            name="match-mode"
                            value={mode}
                            checked={matchMode === mode}
                            onChange={() => setMatchMode(mode)}
                            className="peer sr-only"
                          />
                          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border peer-checked:border-[5px] peer-checked:border-primary" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium">{label}</span>
                            <span className="block text-xs text-muted-foreground">{hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {triggerType === "comment" ? (
                    <PostsPicker
                      loading={media.isPending}
                      unavailable={media.isError}
                      items={media.data ?? []}
                      selected={mediaIds}
                      onToggle={toggleMedia}
                      onClear={() => setMediaIds([])}
                    />
                  ) : null}
                </Section>

                <Section
                  n={3}
                  icon={MessageSquareText}
                  title={t("editor.messages")}
                  description={t("editor.messagesDesc")}
                >
                  <StepsEditor steps={steps} onChange={setSteps} />
                  {triggerType === "comment" ? (
                    <div className="space-y-2 border-t pt-5">
                      <Label htmlFor="reply">{t("editor.publicReply")}</Label>
                      <Textarea
                        id="reply"
                        dir="auto"
                        value={publicReply}
                        onChange={(e) => setPublicReply(e.target.value)}
                        maxLength={4000}
                        rows={3}
                        aria-describedby="reply-help"
                      />
                      <p id="reply-help" className="text-xs text-muted-foreground">
                        {t("editor.publicReplyHelp", { max: MAX_PUBLIC_REPLIES })}
                      </p>
                    </div>
                  ) : null}
                </Section>

                <Section
                  n={4}
                  icon={ListChecks}
                  title={t("editor.rules")}
                  description={t("editor.rulesDesc")}
                >
                  <div className="space-y-2">
                    <Label htmlFor="ends-at">{t("editor.endsAt")}</Label>
                    <Input
                      id="ends-at"
                      type="datetime-local"
                      dir="ltr"
                      className="w-full sm:w-64"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                      aria-describedby="ends-at-help"
                    />
                    <p id="ends-at-help" className="text-xs text-muted-foreground">
                      {t("editor.endsAtHelp")}
                    </p>
                    {endsAt && new Date(endsAt).getTime() <= Date.now() ? (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        {t("editor.ended")}
                      </p>
                    ) : null}
                  </div>
                  {triggerType === "comment" ? (
                    <>
                      <RuleSwitch
                        id="lead-mode"
                        checked={leadMode}
                        onChange={setLeadMode}
                        label={t("editor.leadMode")}
                        help={t("editor.leadModeHelp")}
                      />
                      {leadMode ? (
                        <div className="space-y-2 border-t pt-5">
                          <Label htmlFor="facts">{t("editor.facts")}</Label>
                          <Textarea
                            id="facts"
                            dir="auto"
                            value={facts}
                            onChange={(e) => setFacts(e.target.value)}
                            maxLength={MAX_FACTS}
                            rows={7}
                            placeholder={t("editor.factsPlaceholder")}
                            aria-describedby="facts-help"
                          />
                          <p id="facts-help" className="text-xs text-muted-foreground">
                            {t("editor.factsHelp")}
                          </p>
                        </div>
                      ) : null}
                      {leadMode ? (
                        <RuleSwitch
                          id="ai-replies"
                          checked={aiReplies}
                          onChange={setAiReplies}
                          label={t("editor.aiReplies")}
                          help={t("editor.aiRepliesHelp")}
                        />
                      ) : null}
                      <RuleSwitch
                        id="reply-delay"
                        checked={replyDelay}
                        onChange={setReplyDelay}
                        label={t("editor.replyDelay")}
                        help={t("editor.replyDelayHelp")}
                      />
                    </>
                  ) : null}
                </Section>
              </div>

              <aside className="space-y-3 lg:sticky lg:top-20">
                <div className="flex items-center gap-2">
                  <Eye className="size-4 text-muted-foreground" aria-hidden="true" />
                  <h2 className="text-sm font-medium">{t("editor.preview")}</h2>
                </div>
                <p className="text-xs text-muted-foreground">{t("editor.previewDesc")}</p>
                <MessagePreview
                  step={steps[0]}
                  triggerType={triggerType}
                  keywords={keywords}
                  publicReply={publicReplies[0] ?? ""}
                  username={account?.username}
                />
              </aside>
            </div>

            <div className="sticky bottom-0 z-20 -mx-4 mt-8 border-t bg-background/90 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/75 sm:-mx-6 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 aria-hidden="true" />
                      {t("common.delete")}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader className="sm:text-start">
                      <AlertDialogTitle>{t("editor.deleteTitle")}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {t("editor.deleteDesc", { name: campaign.data?.name ?? "" })}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 sm:space-x-0">
                      <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => remove.mutate()}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        {t("common.delete")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <p
                    className={cn(
                      "flex items-center gap-1.5 text-xs",
                      blocker ? "text-destructive" : "text-muted-foreground",
                    )}
                    aria-live="polite"
                  >
                    {blocker ? (
                      <>
                        <AlertCircle className="size-3.5" aria-hidden="true" />
                        {blocker}
                      </>
                    ) : dirty ? (
                      <>
                        <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                        {t("editor.unsaved")}
                      </>
                    ) : savedSnapshot !== null ? (
                      <>
                        <Check className="size-3.5" aria-hidden="true" />
                        {t("editor.allSaved")}
                      </>
                    ) : null}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => save.mutate({ draft: true })}
                    disabled={save.isPending || accounts.isPending || name.trim() === ""}
                  >
                    {t("editor.saveDraft")}
                  </Button>
                  <Button onClick={handleSave} disabled={!canSave}>
                    <Save aria-hidden="true" />
                    {save.isPending ? t("common.saving") : t("common.save")}
                  </Button>
                  <AlertDialog open={confirmCatchAll} onOpenChange={setConfirmCatchAll}>
                    <AlertDialogContent>
                      <AlertDialogHeader className="sm:text-start">
                        <AlertDialogTitle>{t("editor.catchAllTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {triggerType === "dm"
                            ? t("editor.catchAllDm")
                            : t("editor.catchAllComment")}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter className="gap-2 sm:space-x-0">
                        <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                        <AlertDialogAction onClick={doSave}>
                          {t("editor.catchAllConfirm")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

// <input type="datetime-local"> works in the viewer's local time zone.
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function RuleSwitch({
  id,
  checked,
  onChange,
  label,
  help,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  help: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-t pt-5">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-describedby={`${id}-help`}
      />
    </div>
  );
}

function TriggerGlyph({ trigger, className }: { trigger: CampaignTrigger; className?: string }) {
  const meta = TRIGGER_META[trigger];
  const Icon = meta.icon;
  return (
    <Icon
      className={cn("size-4", meta.flipRtl && "rtl:-scale-x-100", className)}
      aria-hidden="true"
    />
  );
}

function Section({
  n,
  icon: Icon,
  title,
  description,
  children,
}: {
  n: number;
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-3 space-y-0 border-b pb-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-base">
            <span className="me-1.5 text-muted-foreground tabular-nums">{n}.</span>
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-5">{children}</CardContent>
    </Card>
  );
}

function PostsPicker({
  loading,
  unavailable,
  items,
  selected,
  onToggle,
  onClear,
}: {
  loading: boolean;
  unavailable: boolean;
  items: { id: string; caption?: string; thumbnailUrl?: string; permalink: string }[];
  selected: string[];
  onToggle: (id: string, checked: boolean) => void;
  onClear: () => void;
}) {
  const { t } = useI18n();
  return (
    <div role="group" aria-labelledby="posts-label" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="posts-label" className="text-sm font-medium">
          {t("editor.posts")}
        </p>
        {!loading && !unavailable && items.length > 0 ? (
          selected.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" className="h-7" onClick={onClear}>
              {t("editor.selectedPosts", { n: selected.length })} · {t("editor.allPosts")}
            </Button>
          ) : (
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {t("editor.allPosts")}
            </span>
          )
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{t("editor.postsHelp")}</p>
      {loading ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="aspect-square w-full rounded-lg" />
          ))}
          <span className="sr-only">{t("editor.loadingPosts")}</span>
        </div>
      ) : unavailable ? (
        <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          {t("editor.connectForPosts")}
        </p>
      ) : items.length === 0 ? (
        <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          {t("editor.noPosts")}
        </p>
      ) : (
        <div className="grid max-h-[26rem] grid-cols-2 gap-2 overflow-y-auto p-0.5 sm:grid-cols-3">
          {items.map((item) => {
            const checked = selected.includes(item.id);
            return (
              <label
                key={item.id}
                className={cn(
                  "group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-card text-start transition-colors hover:border-foreground/30 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  checked && "border-primary ring-1 ring-primary",
                )}
              >
                <span className="relative block aspect-square w-full bg-muted">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center text-muted-foreground">
                      <ImageIcon className="size-6" aria-hidden="true" />
                    </span>
                  )}
                  <span className="absolute start-2 top-2 rounded-sm bg-background/90 p-0.5 shadow-sm">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(value) => onToggle(item.id, value === true)}
                      aria-label={item.caption ?? item.permalink}
                    />
                  </span>
                </span>
                <span
                  dir="auto"
                  className="line-clamp-2 px-2 py-1.5 text-xs text-muted-foreground"
                  title={item.caption ?? item.permalink}
                >
                  {item.caption ?? item.permalink}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EditorSkeleton() {
  const { t } = useI18n();
  return (
    <div className="mt-4 space-y-6" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-lg" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {[0, 1].map((i) => (
            <Card key={i}>
              <CardContent className="space-y-4 p-6">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-full" />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Skeleton className="hidden h-72 w-full rounded-xl lg:block" />
      </div>
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}
