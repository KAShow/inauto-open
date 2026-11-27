// Server-only lead mode for comment campaigns (see ./leads.ts for the rules).
// A matched comment becomes a campaign_leads row; the row doubles as the send
// queue, so the first reply can wait a random delay and go out from
// /api/public/cron/send-queued. After the flow, the contact's DMs are handed to the
// owner (marked "needs reply", never auto-answered), and "إيقاف" / "لا" opts
// the contact out of all automation.
import type { Json } from "@/integrations/supabase/types";

import { fillName, parsePublicReplies, parseSteps, pickVariant, stepToMessage } from "./flow";
import {
  AI_REPLY_DEBOUNCE_MS,
  ANALYSIS_DEBOUNCE_MS,
  HANDOFF_WINDOW_MS,
  isStopMessage,
  parseAiReplies,
} from "./leads";

type AdminClient = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

export type LeadResult = {
  status: "sent" | "skipped" | "failed" | "queued";
  reason?: string;
};

type LogEntry = {
  userId: string;
  accountId: string;
  campaignId?: string | null;
  contactId?: string | null;
  eventType: string;
  status: "matched" | "sent" | "failed" | "skipped";
  error?: string | null;
  payload: Record<string, Json | undefined>;
};

async function insertLog(admin: AdminClient, entry: LogEntry): Promise<void> {
  const { error } = await admin.from("automation_logs").insert({
    user_id: entry.userId,
    account_id: entry.accountId,
    campaign_id: entry.campaignId ?? null,
    contact_id: entry.contactId ?? null,
    event_type: entry.eventType,
    status: entry.status,
    payload: entry.payload as Json,
    error: entry.error ?? null,
  });
  if (error) throw new Error(error.message);
}

function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : "Unknown provider error.").slice(0, 450);
}

// Creates the lead for a matched comment. Returns "skipped" when this person
// already has a lead in the campaign (one private reply per person).
export async function enqueueCommentLead(
  admin: AdminClient,
  input: {
    userId: string;
    accountId: string;
    campaignId: string;
    contactId: string;
    commentId: string;
    commentText: string;
    delayMs: number;
    logPayload: Record<string, Json | undefined>;
  },
): Promise<LeadResult> {
  const now = Date.now();
  const delayed = input.delayMs > 0;
  const { data: lead, error } = await admin
    .from("campaign_leads")
    .insert({
      user_id: input.userId,
      account_id: input.accountId,
      campaign_id: input.campaignId,
      contact_id: input.contactId,
      comment_id: input.commentId,
      comment_text: input.commentText.slice(0, 2000),
      commented_at: new Date(now).toISOString(),
      // Inline sends claim the row straight away; delayed ones wait in the queue.
      status: delayed ? "queued" : "sending",
      reply_due_at: new Date(now + input.delayMs).toISOString(),
    })
    .select("id")
    .single();

  const base = {
    userId: input.userId,
    accountId: input.accountId,
    campaignId: input.campaignId,
    contactId: input.contactId,
    eventType: "comment",
  };
  if (error) {
    if (error.code !== "23505") throw new Error(error.message);
    await insertLog(admin, {
      ...base,
      status: "skipped",
      error: "already_contacted",
      payload: input.logPayload,
    });
    return { status: "skipped", reason: "already_contacted" };
  }

  if (!delayed) return sendLeadReply(admin, lead.id);
  await insertLog(admin, {
    ...base,
    status: "matched",
    error: `queued: reply in ${Math.round(input.delayMs / 1000)}s`,
    payload: { ...input.logPayload, leadId: lead.id },
  });
  return { status: "queued" };
}

// Sends a lead's first reply: the private reply (step 1) and one public reply
// variant. The lead must already be claimed (status 'sending'). If the private
// reply fails (e.g. the person does not accept messages), the public reply is
// still posted and the failure is logged.
export async function sendLeadReply(admin: AdminClient, leadId: string): Promise<LeadResult> {
  const { data: lead, error: leadError } = await admin
    .from("campaign_leads")
    .select("*")
    .eq("id", leadId)
    .single();
  if (leadError) throw new Error(leadError.message);

  const [campaignRes, accountRes, contactRes] = await Promise.all([
    admin
      .from("campaigns")
      .select("id, actions, is_active, ends_at")
      .eq("id", lead.campaign_id)
      .maybeSingle(),
    admin
      .from("instagram_accounts")
      .select("id, ig_user_id, status, access_token_enc")
      .eq("id", lead.account_id)
      .maybeSingle(),
    admin
      .from("contacts")
      .select("id, igsid, username, opted_out_at")
      .eq("id", lead.contact_id)
      .maybeSingle(),
  ]);
  for (const res of [campaignRes, accountRes, contactRes]) {
    if (res.error) throw new Error(res.error.message);
  }
  const campaign = campaignRes.data;
  const account = accountRes.data;
  const contact = contactRes.data;

  const payload: Record<string, Json | undefined> = {
    eventKey: `comment:${lead.comment_id ?? lead.id}`,
    text: lead.comment_text ?? "",
    fromId: contact?.igsid ?? "",
    ...(contact?.username ? { fromUsername: contact.username } : {}),
    ...(lead.comment_id ? { commentId: lead.comment_id } : {}),
    leadId: lead.id,
  };
  const base = {
    userId: lead.user_id,
    accountId: lead.account_id,
    campaignId: lead.campaign_id,
    contactId: lead.contact_id,
    eventType: "comment",
    payload,
  };

  const ended = campaign?.ends_at ? new Date(campaign.ends_at).getTime() <= Date.now() : false;
  const cancelReason = !campaign
    ? "campaign_deleted"
    : !campaign.is_active || ended
      ? "campaign_ended"
      : !account || account.status !== "active"
        ? "account_not_active"
        : contact?.opted_out_at
          ? "opted_out"
          : !lead.comment_id || !contact
            ? "missing_comment"
            : null;
  if (cancelReason || !campaign || !account || !contact || !lead.comment_id) {
    const reason = cancelReason ?? "missing_comment";
    await admin
      .from("campaign_leads")
      .update({
        status: reason === "opted_out" ? "opted_out" : "cancelled",
        dm_error: reason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", lead.id);
    await insertLog(admin, { ...base, status: "skipped", error: reason });
    return { status: "skipped", reason };
  }

  const steps = parseSteps(campaign.actions);
  const entry = steps[0];
  if (!entry) {
    await admin
      .from("campaign_leads")
      .update({
        status: "dm_failed",
        dm_error: "missing_dm_text",
        updated_at: new Date().toISOString(),
      })
      .eq("id", lead.id);
    await insertLog(admin, { ...base, status: "failed", error: "missing_dm_text" });
    return { status: "failed", reason: "missing_dm_text" };
  }

  const name = contact.username;
  const step = stepToMessage(entry, steps, campaign.id);
  const message = { ...step, text: fillName(step.text, name) };
  const conversation = await import("./conversation.server");
  const thread = { userId: lead.user_id, accountId: lead.account_id, contactId: lead.contact_id };
  const variant = pickVariant(parsePublicReplies(campaign.actions));
  const publicReply = variant ? fillName(variant, name) : null;

  const [{ decryptToken }, { getInstagramProvider }, { isTokenError }] = await Promise.all([
    import("@/lib/crypto.server"),
    import("@/lib/instagram/provider.server"),
    import("./engine.server"),
  ]);
  const provider = await getInstagramProvider();
  const token = decryptToken(account.access_token_enc);

  let dmError: string | null = null;
  // Recorded before sending so its echo is recognised as the automation's.
  const outgoing = await conversation.recordOutgoing(admin, thread, message.text);
  try {
    const sent = await provider.sendPrivateReplyToComment(
      token,
      account.ig_user_id,
      lead.comment_id,
      message,
    );
    await conversation.confirmOutgoing(admin, outgoing, sent.messageId);
  } catch (err) {
    await conversation.discardOutgoing(admin, outgoing);
    dmError = errorText(err);
    if (isTokenError(err)) {
      await admin
        .from("instagram_accounts")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", account.id);
    }
  }

  let publicSentAt = lead.public_reply_sent_at;
  let publicError: string | null = null;
  if (publicReply && !publicSentAt) {
    try {
      await provider.replyToComment(token, lead.comment_id, publicReply);
      publicSentAt = new Date().toISOString();
    } catch (err) {
      publicError = errorText(err);
    }
  }

  await admin
    .from("campaign_leads")
    .update({
      status: dmError ? "dm_failed" : "dm_sent",
      dm_error: dmError,
      steps_sent: dmError ? lead.steps_sent : [entry.id],
      public_reply_sent_at: publicSentAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", lead.id);

  const notes = [
    dmError ? `dm: ${dmError}` : null,
    publicError ? `public_reply: ${publicError}` : null,
    dmError && publicSentAt ? "public reply posted" : null,
  ].filter(Boolean);
  await insertLog(admin, {
    ...base,
    status: dmError ? "failed" : "sent",
    error: notes.length ? notes.join(" · ").slice(0, 500) : null,
    payload: { ...payload, ...(dmError ? {} : { reply_text: message.text }) },
  });
  return dmError ? { status: "failed", reason: dmError.slice(0, 200) } : { status: "sent" };
}

// Claims due queued leads and sends them. Returns how many were processed.
export async function sendDueLeads(admin: AdminClient, maxRows = 20): Promise<number> {
  const { data: claimed, error } = await admin.rpc("claim_due_leads", { max_rows: maxRows });
  if (error) throw new Error(error.message);
  for (const lead of claimed ?? []) {
    try {
      await sendLeadReply(admin, lead.id);
    } catch (err) {
      console.error("[leads] send failed", lead.id, err);
      await admin
        .from("campaign_leads")
        .update({
          status: "dm_failed",
          dm_error: errorText(err),
          updated_at: new Date().toISOString(),
        })
        .eq("id", lead.id)
        .eq("status", "sending");
    }
  }
  return claimed?.length ?? 0;
}

// A DM from someone with a recent lead goes to the owner: "إيقاف" / "لا" opts
// them out; anything else (including the answer to the last question) marks
// the lead "needs reply" and is never auto-answered. Returns null when the
// contact has no recent lead, so normal DM campaigns run.
export async function handleLeadMessage(
  admin: AdminClient,
  input: {
    userId: string;
    accountId: string;
    contactId: string;
    text: string;
    logPayload: Record<string, Json | undefined>;
  },
): Promise<LeadResult | null> {
  const since = new Date(Date.now() - HANDOFF_WINDOW_MS).toISOString();
  const { data: lead, error } = await admin
    .from("campaign_leads")
    .select("id, campaign_id, status, answer_text, tapped_at, ai_handoff_at, campaigns(actions)")
    .eq("contact_id", input.contactId)
    .neq("status", "cancelled")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!lead) return null;

  const now = new Date().toISOString();
  const base = {
    userId: input.userId,
    accountId: input.accountId,
    campaignId: lead.campaign_id,
    contactId: input.contactId,
    eventType: "message",
    payload: { ...input.logPayload, leadId: lead.id },
  };

  if (isStopMessage(input.text)) {
    const [contactRes, leadsRes] = await Promise.all([
      admin.from("contacts").update({ opted_out_at: now }).eq("id", input.contactId),
      admin
        .from("campaign_leads")
        .update({
          status: "opted_out",
          last_message: input.text,
          last_message_at: now,
          updated_at: now,
        })
        .eq("contact_id", input.contactId),
    ]);
    if (contactRes.error) throw new Error(contactRes.error.message);
    if (leadsRes.error) throw new Error(leadsRes.error.message);
    await insertLog(admin, { ...base, status: "skipped", error: "opted_out" });
    return { status: "skipped", reason: "opted_out" };
  }

  if (lead.status === "opted_out") {
    await insertLog(admin, { ...base, status: "skipped", error: "opted_out" });
    return { status: "skipped", reason: "opted_out" };
  }

  // The first message after the details step is the answer to its question.
  const isAnswer = lead.tapped_at !== null && lead.answer_text === null && input.text.trim() !== "";
  // A lead still waiting for its first reply keeps its queue status, so the
  // reply still goes out; the message is kept for the owner either way.
  const waiting = lead.status === "queued" || lead.status === "sending";
  // AI replies on, and nobody has taken this person over yet: the AI cycle
  // (insights.server) answers or hands over shortly. Otherwise the owner does.
  const campaignActions = (lead.campaigns as { actions: unknown } | null)?.actions;
  const aiHandles =
    !waiting &&
    parseAiReplies(campaignActions) &&
    lead.ai_handoff_at === null &&
    lead.status !== "needs_reply";
  const { error: updateError } = await admin
    .from("campaign_leads")
    .update({
      ...(waiting || aiHandles ? {} : { status: "needs_reply" }),
      analysis_due_at: new Date(
        Date.now() + (aiHandles ? AI_REPLY_DEBOUNCE_MS : ANALYSIS_DEBOUNCE_MS),
      ).toISOString(),
      last_message: input.text.slice(0, 2000) || null,
      last_message_at: now,
      ...(isAnswer ? { answer_text: input.text.slice(0, 2000), answered_at: now } : {}),
      updated_at: now,
    })
    .eq("id", lead.id);
  if (updateError) throw new Error(updateError.message);
  const reason = aiHandles ? "ai_pending" : "needs_reply";
  await insertLog(admin, { ...base, status: "skipped", error: reason });
  return { status: "skipped", reason };
}

// The owner answered from the Instagram app (an echo that is not an automated
// send): the person no longer waits for a reply, and the AI stops answering
// them for good. Their next message raises "needs your reply" again.
export async function markOwnerReplied(admin: AdminClient, contactId: string): Promise<void> {
  const now = new Date().toISOString();
  const [replied, takenOver] = await Promise.all([
    admin
      .from("campaign_leads")
      .update({ status: "handled", updated_at: now })
      .eq("contact_id", contactId)
      .in("status", ["needs_reply", "ai_replied"]),
    admin
      .from("campaign_leads")
      .update({ ai_handoff_at: now, ai_handoff_reason: "owner_replied" })
      .eq("contact_id", contactId)
      .is("ai_handoff_at", null),
  ]);
  if (replied.error) console.error("[leads] mark owner replied", replied.error);
  if (takenOver.error) console.error("[leads] owner takeover", takenOver.error);
}
