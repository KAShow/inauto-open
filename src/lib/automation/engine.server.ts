// Server-only automation engine: Comment -> DM, keyword DM auto-reply, story
// reply / mention auto-reply, flow steps (quick replies -> postback) and an
// optional AI reply for DMs that match no campaign.
// Takes normalized events (built by the webhook route or the dev simulator),
// matches them against active campaigns, executes provider actions, and logs
// everything to automation_logs.
import { AI_DAILY_LIMIT, AI_REPLIES_ENABLED } from "@/lib/ai/models";

import {
  fillName,
  findStep,
  parsePublicReplies,
  parseQuickReplyPayload,
  parseSteps,
  pickVariant,
  stepToMessage,
} from "./flow";
import { ANALYSIS_DEBOUNCE_MS, parseLeadMode, parseReplyDelay, randomDelayMs } from "./leads";
import { matchKeywords, type MatchMode } from "./match";

export type AutomationTrigger =
  "comment" | "message" | "story_reply" | "story_mention" | "postback" | "echo";

export interface NormalizedInstagramEvent {
  eventKey: string;
  trigger: AutomationTrigger;
  accountIgUserId: string;
  text: string;
  fromId: string;
  fromUsername?: string;
  commentId?: string;
  mediaId?: string;
  messageId?: string;
  storyId?: string;
  // Quick reply / postback payload (`qr:{campaignId}:{stepId}`).
  payload?: string;
  // First attachment type of a DM without text (image, audio, share, ...).
  attachmentType?: string;
}

export type CampaignTriggerType = "comment" | "dm" | "story_reply" | "story_mention";

// campaigns.trigger_type stores "comment" | "dm" | "story_*"; message events use "message".
export function campaignTriggerType(trigger: AutomationTrigger): CampaignTriggerType | null {
  switch (trigger) {
    case "comment":
      return "comment";
    case "message":
      return "dm";
    case "story_reply":
      return "story_reply";
    case "story_mention":
      return "story_mention";
    default:
      return null;
  }
}

export type ProcessResult = {
  status: "sent" | "skipped" | "failed" | "duplicate" | "queued";
  reason?: string;
};

// Meta error code 190 = invalid or expired access token. Matching on the code
// (not the message text) keeps unrelated errors from marking the account
// expired, which would silently stop every automation.
export function isTokenError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 190;
}

export async function processInstagramEvent(
  event: NormalizedInstagramEvent,
): Promise<ProcessResult> {
  const [{ supabaseAdmin }] = await Promise.all([import("@/integrations/supabase/client.server")]);

  // Idempotency: same Meta event delivered twice is processed once.
  const { error: dedupError } = await supabaseAdmin
    .from("webhook_events")
    .insert({ event_key: event.eventKey });
  if (dedupError) {
    if (dedupError.code === "23505") return { status: "duplicate", reason: "already_processed" };
    throw new Error(dedupError.message);
  }

  const { data: account, error: accountError } = await supabaseAdmin
    .from("instagram_accounts")
    .select("id, user_id, ig_user_id, username, ai_enabled, ai_system_prompt, ai_model")
    .eq("ig_user_id", event.accountIgUserId)
    .eq("status", "active")
    .maybeSingle();
  if (accountError) throw new Error(accountError.message);
  // No user context for unknown accounts, so nothing can be logged.
  if (!account) return { status: "skipped", reason: "unknown_account" };
  const userId = account.user_id;
  const accountId = account.id;

  async function log(entry: {
    campaignId?: string | undefined;
    contactId?: string;
    status: "sent" | "failed" | "skipped";
    error?: string;
    replyText?: string;
    ai?: boolean;
  }): Promise<void> {
    const { error } = await supabaseAdmin.from("automation_logs").insert({
      user_id: userId,
      account_id: accountId,
      campaign_id: entry.campaignId ?? null,
      contact_id: entry.contactId ?? null,
      event_type: event.trigger,
      status: entry.status,
      payload: {
        eventKey: event.eventKey,
        text: event.text,
        fromId: event.fromId,
        ...(event.fromUsername ? { fromUsername: event.fromUsername } : {}),
        ...(event.commentId ? { commentId: event.commentId } : {}),
        ...(event.mediaId ? { mediaId: event.mediaId } : {}),
        ...(event.messageId ? { messageId: event.messageId } : {}),
        ...(event.storyId ? { storyId: event.storyId } : {}),
        ...(event.payload ? { postback: event.payload } : {}),
        ...(entry.replyText ? { reply_text: entry.replyText } : {}),
        ...(entry.ai ? { ai: true } : {}),
      },
      error: entry.error ?? null,
    });
    if (error) throw new Error(error.message);
  }

  const conversation = await import("./conversation.server");

  // Messages the account sent (automation, or the owner typing in the
  // Instagram app) come back as echoes: stored in the thread, never answered.
  // An owner reply takes the person out of "needs your reply".
  if (event.trigger === "echo") {
    if (!event.messageId) return { status: "skipped", reason: "echo" };
    const { data: echoContact, error: echoContactError } = await supabaseAdmin
      .from("contacts")
      .upsert(
        { user_id: account.user_id, account_id: account.id, igsid: event.fromId },
        { onConflict: "account_id,igsid" },
      )
      .select("id")
      .single();
    if (echoContactError) throw new Error(echoContactError.message);
    const author = await conversation.recordEcho(
      supabaseAdmin,
      { userId, accountId, contactId: echoContact.id },
      {
        text: event.text || event.attachmentType || "",
        mid: event.messageId,
        kind: event.text ? "text" : "attachment",
      },
    );
    if (author === "owner") {
      const { markOwnerReplied } = await import("./leads.server");
      await markOwnerReplied(supabaseAdmin, echoContact.id);
    }
    return { status: "skipped", reason: "echo" };
  }

  // Ignore echoes of the account's own messages.
  if (event.fromId === event.accountIgUserId) {
    await log({ status: "skipped", error: "echo" });
    return { status: "skipped", reason: "echo" };
  }

  const { data: contact, error: contactError } = await supabaseAdmin
    .from("contacts")
    .upsert(
      {
        user_id: account.user_id,
        account_id: account.id,
        igsid: event.fromId,
        // DM and postback webhooks carry no username; omitting the column keeps
        // the one already stored instead of wiping it on every message.
        ...(event.fromUsername ? { username: event.fromUsername } : {}),
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "account_id,igsid" },
    )
    .select("id, username, opted_out_at")
    .single();
  if (contactError) throw new Error(contactError.message);
  const contactName = event.fromUsername ?? contact.username;
  const thread = { userId, accountId, contactId: contact.id };

  await conversation.recordIncoming(supabaseAdmin, thread, {
    kind:
      event.trigger === "comment"
        ? "comment"
        : event.trigger === "postback"
          ? "quick_reply"
          : event.trigger === "story_reply" || event.trigger === "story_mention"
            ? "story"
            : event.text
              ? "text"
              : "attachment",
    text: event.text || event.attachmentType || "",
    mid: event.messageId,
  });

  // Replied "إيقاف" / "لا" to a lead flow: never message them again.
  if (contact.opted_out_at) {
    await log({ contactId: contact.id, status: "skipped", error: "opted_out" });
    return { status: "skipped", reason: "opted_out" };
  }

  const leads = await import("./leads.server");
  const logPayload = {
    eventKey: event.eventKey,
    text: event.text,
    fromId: event.fromId,
    ...(event.fromUsername ? { fromUsername: event.fromUsername } : {}),
    ...(event.commentId ? { commentId: event.commentId } : {}),
    ...(event.mediaId ? { mediaId: event.mediaId } : {}),
    ...(event.messageId ? { messageId: event.messageId } : {}),
  };

  // DMs from someone in a lead flow go to the owner, not to DM campaigns or AI.
  if (event.trigger === "message") {
    const handoff = await leads.handleLeadMessage(supabaseAdmin, {
      userId,
      accountId,
      contactId: contact.id,
      text: event.text,
      logPayload,
    });
    if (handoff) return handoff;
  }

  // Campaigns past their end time no longer match (or answer button taps).
  const notEnded = `ends_at.is.null,ends_at.gt.${new Date().toISOString()}`;

  // Resolves the campaign + step to send. Postbacks jump straight to a step;
  // everything else matches the first active campaign for the trigger.
  type Plan = {
    campaignId: string;
    message: ReturnType<typeof stepToMessage>;
    publicReply: string | null;
    // Lead-mode button tap: record the step on the lead once it is sent.
    lead?: { id: string; stepId: string; stepsSent: string[]; tappedAt: string | null };
  };
  let plan: Plan | null = null;
  // Set when a comment hit a campaign keyword but was on a post outside that campaign.
  let mediaMiss = false;

  if (event.trigger === "postback") {
    const ref = event.payload ? parseQuickReplyPayload(event.payload) : null;
    if (!ref) {
      await log({ contactId: contact.id, status: "skipped", error: "unknown_postback" });
      return { status: "skipped", reason: "unknown_postback" };
    }
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from("campaigns")
      .select("id, actions")
      .eq("id", ref.campaignId)
      .eq("account_id", account.id)
      .eq("user_id", userId)
      .eq("is_active", true)
      .or(notEnded)
      .maybeSingle();
    if (campaignError) throw new Error(campaignError.message);
    const steps = campaign ? parseSteps(campaign.actions) : [];
    const step = findStep(steps, ref.stepId);
    if (!campaign || !step) {
      await log({ contactId: contact.id, status: "skipped", error: "unknown_step" });
      return { status: "skipped", reason: "unknown_step" };
    }
    let leadRef: Plan["lead"];
    if (parseLeadMode(campaign.actions)) {
      // Each step goes to a person once: a second tap sends nothing.
      const { data: lead, error: leadError } = await supabaseAdmin
        .from("campaign_leads")
        .select("id, steps_sent, tapped_at")
        .eq("campaign_id", campaign.id)
        .eq("contact_id", contact.id)
        .maybeSingle();
      if (leadError) throw new Error(leadError.message);
      if (lead?.steps_sent.includes(step.id)) {
        await log({
          campaignId: campaign.id,
          contactId: contact.id,
          status: "skipped",
          error: "step_already_sent",
        });
        return { status: "skipped", reason: "step_already_sent" };
      }
      if (lead) {
        leadRef = {
          id: lead.id,
          stepId: step.id,
          stepsSent: lead.steps_sent,
          tappedAt: lead.tapped_at,
        };
      }
    }
    plan = {
      campaignId: campaign.id,
      message: stepToMessage(step, steps, campaign.id),
      publicReply: null,
      ...(leadRef ? { lead: leadRef } : {}),
    };
  } else {
    const triggerType = campaignTriggerType(event.trigger);
    if (!triggerType) {
      await log({ contactId: contact.id, status: "skipped", error: "unknown_trigger" });
      return { status: "skipped", reason: "unknown_trigger" };
    }
    const { data: campaigns, error: campaignsError } = await supabaseAdmin
      .from("campaigns")
      .select("id, keywords, match_mode, media_ids, actions")
      .eq("account_id", account.id)
      .eq("user_id", userId)
      .eq("is_active", true)
      .eq("trigger_type", triggerType)
      .or(notEnded)
      .order("created_at", { ascending: true });
    if (campaignsError) throw new Error(campaignsError.message);

    const matched = (campaigns ?? []).find((campaign) => {
      const mode: MatchMode = campaign.match_mode === "exact" ? "exact" : "contains";
      const keywordHit = matchKeywords(event.text, campaign.keywords, mode);
      if (event.trigger === "comment" && event.mediaId) {
        if (campaign.media_ids.length > 0 && !campaign.media_ids.includes(event.mediaId)) {
          if (keywordHit) mediaMiss = true;
          return false;
        }
      }
      return keywordHit;
    });

    if (matched) {
      const steps = parseSteps(matched.actions);
      const entry = steps[0];
      if (!entry) {
        await log({
          campaignId: matched.id,
          contactId: contact.id,
          status: "failed",
          error: "missing_dm_text",
        });
        return { status: "failed", reason: "missing_dm_text" };
      }
      if (event.trigger === "comment" && !event.commentId) {
        await log({
          campaignId: matched.id,
          contactId: contact.id,
          status: "failed",
          error: "missing_comment_id",
        });
        return { status: "failed", reason: "missing_comment_id" };
      }
      if (event.trigger === "comment" && event.commentId && parseLeadMode(matched.actions)) {
        return leads.enqueueCommentLead(supabaseAdmin, {
          userId,
          accountId,
          campaignId: matched.id,
          contactId: contact.id,
          commentId: event.commentId,
          commentText: event.text,
          delayMs: randomDelayMs(parseReplyDelay(matched.actions)),
          logPayload,
        });
      }
      plan = {
        campaignId: matched.id,
        message: stepToMessage(entry, steps, matched.id),
        publicReply: pickVariant(parsePublicReplies(matched.actions)) ?? null,
      };
    }
  }

  // No campaign matched: optionally answer DMs with AI, otherwise skip.
  let aiReply: string | null = null;
  if (!plan) {
    const aiEligible =
      AI_REPLIES_ENABLED &&
      event.trigger === "message" &&
      account.ai_enabled &&
      event.text.trim() !== "";
    if (!aiEligible) {
      const reason = mediaMiss ? "media_not_in_campaign" : "no_match";
      await log({ contactId: contact.id, status: "skipped", error: reason });
      return { status: "skipped", reason };
    }
    // Free-beta cost guard: cap AI replies per account per UTC day.
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const { count: aiToday, error: aiCountError } = await supabaseAdmin
      .from("automation_logs")
      .select("id", { count: "exact", head: true })
      .eq("account_id", accountId)
      .eq("payload->>ai", "true")
      .gte("created_at", startOfDay.toISOString());
    if (aiCountError) throw new Error(aiCountError.message);
    if ((aiToday ?? 0) >= AI_DAILY_LIMIT) {
      await log({ contactId: contact.id, status: "skipped", error: "ai_daily_limit" });
      return { status: "skipped", reason: "ai_daily_limit" };
    }
    try {
      const { generateAiReply, isAiConfigured } = await import("@/lib/ai/reply.server");
      if (!isAiConfigured()) throw new Error("ANTHROPIC_API_KEY is not configured.");
      const history = await loadConversation(supabaseAdmin, contact.id, event.eventKey);
      aiReply = await generateAiReply({
        model: account.ai_model,
        systemPrompt: account.ai_system_prompt,
        accountUsername: account.username,
        history,
        text: event.text,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI reply failed.";
      await log({
        contactId: contact.id,
        status: "failed",
        error: `ai: ${message}`.slice(0, 500),
        ai: true,
      });
      return { status: "failed", reason: message.slice(0, 200) };
    }
    if (!aiReply) {
      await log({ contactId: contact.id, status: "skipped", error: "ai_no_reply", ai: true });
      return { status: "skipped", reason: "ai_no_reply" };
    }
  }

  const campaignId = plan?.campaignId;
  const message = plan
    ? { ...plan.message, text: fillName(plan.message.text, contactName) }
    : { text: aiReply as string };
  const publicReply = plan?.publicReply ? fillName(plan.publicReply, contactName) : null;

  let publicReplyError: string | null = null;
  try {
    const [{ decryptToken }, { getInstagramProvider }] = await Promise.all([
      import("@/lib/crypto.server"),
      import("@/lib/instagram/provider.server"),
    ]);
    const { data: secret, error: secretError } = await supabaseAdmin
      .from("instagram_accounts")
      .select("access_token_enc")
      .eq("id", account.id)
      .single();
    if (secretError) throw new Error(secretError.message);

    const provider = await getInstagramProvider();
    const token = decryptToken(secret.access_token_enc);
    // Recorded before sending so its echo is recognised as the automation's.
    const outgoing = await conversation.recordOutgoing(supabaseAdmin, thread, message.text);
    const send = async (fn: () => Promise<{ messageId?: string }>) => {
      try {
        const sent = await fn();
        await conversation.confirmOutgoing(supabaseAdmin, outgoing, sent.messageId);
      } catch (err) {
        await conversation.discardOutgoing(supabaseAdmin, outgoing);
        throw err;
      }
    };
    if (event.trigger === "comment" && event.commentId) {
      const commentId = event.commentId;
      await send(() =>
        provider.sendPrivateReplyToComment(token, event.accountIgUserId, commentId, message),
      );
      // The DM is already delivered here, so a failed public reply must not
      // mark the event failed: a manual retry would resend the private reply,
      // which Meta allows only once per comment.
      if (publicReply) {
        try {
          await provider.replyToComment(token, event.commentId, publicReply);
        } catch (err) {
          const reason = err instanceof Error ? err.message : "Unknown provider error.";
          publicReplyError = `public_reply: ${reason}`.slice(0, 500);
        }
      }
    } else {
      await send(() => provider.sendDm(token, event.accountIgUserId, event.fromId, message));
    }

    await log({
      campaignId,
      contactId: contact.id,
      status: "sent",
      ...(publicReplyError ? { error: publicReplyError } : {}),
      replyText: message.text,
      ai: aiReply !== null,
    });

    if (plan?.lead) {
      const now = new Date().toISOString();
      const { error: leadUpdateError } = await supabaseAdmin
        .from("campaign_leads")
        .update({
          status: "tapped",
          steps_sent: [...plan.lead.stepsSent, plan.lead.stepId],
          tapped_at: plan.lead.tappedAt ?? now,
          // A tap is a buying signal: refresh the AI reading of this lead.
          analysis_due_at: new Date(Date.now() + ANALYSIS_DEBOUNCE_MS).toISOString(),
          updated_at: now,
        })
        .eq("id", plan.lead.id);
      if (leadUpdateError) console.error("[automation] lead update failed", leadUpdateError);
    }

    // DM webhooks carry no username; look it up once so Contacts is readable.
    if (!event.fromUsername) {
      try {
        const profile = await provider.getProfile(token, event.fromId);
        if (profile.username) {
          await supabaseAdmin
            .from("contacts")
            .update({ username: profile.username })
            .eq("id", contact.id)
            .is("username", null);
        }
      } catch (err) {
        console.warn("[automation] profile lookup failed", event.fromId, err);
      }
    }
    return { status: "sent" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown provider error.";
    if (isTokenError(err)) {
      await supabaseAdmin
        .from("instagram_accounts")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", account.id);
    }
    await log({
      campaignId,
      contactId: contact.id,
      status: "failed",
      error: message.slice(0, 500),
      ai: aiReply !== null,
    });
    return { status: "failed", reason: message.slice(0, 200) };
  }
}

type AdminClient = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

// Last 10 DM turns with this contact, oldest first, as AI conversation history.
// Each log row holds the inbound text and (when something was sent) our reply.
async function loadConversation(
  supabaseAdmin: AdminClient,
  contactId: string,
  currentEventKey: string,
): Promise<{ role: "user" | "assistant"; text: string }[]> {
  const { data, error } = await supabaseAdmin
    .from("automation_logs")
    .select("payload, status")
    .eq("contact_id", contactId)
    .in("event_type", ["message", "postback", "story_reply", "story_mention"])
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw new Error(error.message);

  const turns: { role: "user" | "assistant"; text: string }[] = [];
  for (const row of (data ?? []).reverse()) {
    const payload = (row.payload ?? {}) as {
      eventKey?: unknown;
      text?: unknown;
      reply_text?: unknown;
    };
    if (payload.eventKey === currentEventKey) continue;
    if (typeof payload.text === "string" && payload.text.trim() !== "") {
      turns.push({ role: "user", text: payload.text });
    }
    if (row.status === "sent" && typeof payload.reply_text === "string") {
      turns.push({ role: "assistant", text: payload.reply_text });
    }
  }
  return turns;
}
