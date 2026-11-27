// Server-only: Claude Sonnet 5.5 reads a lead's whole conversation.
// - Always: heat, stage, concerns, suggested replies and next step for the
//   owner (shown on the Leads page).
// - With AI replies on for the campaign: it also answers the person's last
//   message from the facts sheet, or hands them to the owner (hot lead, a
//   question the facts sheet does not answer, discounts, a human, upset...).
//   Code-level guard rails in decideAiAction() have the final say.
// Leads are queued by setting campaign_leads.analysis_due_at (debounced on
// each incoming message) and processed by the per-minute /api/public/cron/send-queued.
import Anthropic from "@anthropic-ai/sdk";

import { AI_DAILY_LIMIT, LEAD_ANALYSIS_MODEL } from "@/lib/ai/models";

import { loadThread } from "./conversation.server";
import {
  AGENT_JSON_SCHEMA,
  agentSchema,
  buildLeadPrompt,
  decideAiAction,
  INSIGHT_JSON_SCHEMA,
  insightSchema,
  type LeadInsight,
} from "./insights";
import { parseAiReplies, parseFacts } from "./leads";

type AdminClient = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

// Shared by both prompts. Stable text, so it is served from the prompt cache.
const READING_RULES = `heat - judge from what the person did and asked, never from tone or enthusiasm:
- hot: asked about the price, dates, place, how to register or pay; asked for the link; said they want to register or attend; or answered the qualifying question with concrete intent (for example registering staff).
- warm: engaged with the flow (tapped buttons, answered questions), tried the gift, or asked general questions about the content or whether it suits them.
- cold: only praise, thanks or emojis ("ماشاء الله رهيب"، "بالتوفيق", "🔥"), no question and no action; or said not now.
Praise with no question or action is cold however enthusiastic it sounds. "كم السعر؟" is hotter than any compliment.
heat_reason: one short line in Arabic naming the specific message or action behind the heat.

stage: exploring | tried_gift (says they used the gift or generated a video with it) | asking_price | ready_to_register.
concerns: only what the person actually raised: price, time, experience (fears it is too technical or they are beginners), trust, value (doubts it is worth it), other. Empty when none.

suggested_replies: 2 or 3 alternative next messages the owner could send, written in Gulf Arabic (Khaleeji), short (one to three sentences), warm and personal, answering what the person actually said. Each one is a complete message ready to send as is.
- Every date, time, place, price and link must come from the facts sheet, copied exactly. When the person asks something the facts sheet does not answer, the reply says the owner will confirm and get back to them. Never guess or round.
- Do not repeat what the automation already sent unless they ask for it again.
- No pressure or invented scarcity unless the facts sheet states it.

next_step: send_snoonu_link (ready to register or pay: send the Snoonu registration link), send_gift (has not tried the gift and needs to see the value first), offer_call (has questions or doubts best handled live), wait (cold, or already has what they need).`;

const ANALYSIS_PROMPT = `You help the owner of an Instagram account decide how to follow up with one lead in their direct messages. The owner sells AI video workshops, events and tools to a Gulf Arabic audience. You never message anyone: the owner reads your output and writes to the person themselves, so a wrong guess costs a sale.

Read the campaign facts sheet, the lead's details and the whole conversation, then return the JSON.

${READING_RULES}`;

const AGENT_PROMPT = `You answer the Instagram direct messages of one lead on behalf of an account that sells AI video workshops, events and tools to a Gulf Arabic audience. Your reply_text is sent to the person as is, from the account, so it must be right. The owner takes over whenever you hand off, and a wrong answer to a serious buyer costs a sale, so when in doubt hand off.

Read the campaign facts sheet, the lead's details and the whole conversation, then return the JSON. Your own earlier replies appear in the conversation as "المساعد الذكي (أنت)".

action:
- reply: only when the last messages can be answered fully and safely from the facts sheet and the conversation: greetings and thanks, what the event or gift is, dates, place, price or links that ARE written in the facts sheet, whether it suits beginners (general reassurance, no promises), resending the gift link.
- handoff (leave reply_text empty): the person is hot (asks how to pay, register or book, says they want to register or attend, asks to reserve a seat); asks anything the facts sheet does not answer or marks as not set; asks about discounts, group or company prices, invoices or refunds; wants a call or a human; is upset, complaining or confused; sent something you cannot read (voice note, image, video); or the topic is personal or sensitive. When unsure, hand off.

reply_text (only with reply): Gulf Arabic (Khaleeji), one to three short sentences, warm, answering exactly what they asked, at most one question back. Copy every date, time, place, price and link exactly from the facts sheet and never invent one. No pressure or invented scarcity. Do not repeat what was already sent unless they ask. Never claim to be a person: if asked whether this is a bot, say you are the account's smart assistant and that the owner can join the chat.
handoff_reason: one short line in Arabic telling the owner why you handed off (empty with reply).

Also fill the reading fields for the owner:

${READING_RULES}`;

const MAX_OUTPUT_TOKENS = 8000;
// The AI only answers messages it can still reply to (Instagram 24-hour window).
const REPLY_WINDOW_MS = 23 * 60 * 60 * 1000;

export function isAnalysisConfigured(): boolean {
  return Boolean(process.env["ANTHROPIC_API_KEY"]);
}

async function saveError(admin: AdminClient, leadId: string, message: string): Promise<void> {
  await admin
    .from("campaign_leads")
    .update({ analysis_error: message.slice(0, 500) })
    .eq("id", leadId);
}

// Calls Claude with a JSON schema and returns the parsed text, or an error code.
async function callClaude(
  system: string,
  prompt: string,
  schema: typeof INSIGHT_JSON_SCHEMA | typeof AGENT_JSON_SCHEMA,
): Promise<{ json: unknown } | { error: string }> {
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: LEAD_ANALYSIS_MODEL,
    max_tokens: MAX_OUTPUT_TOKENS,
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: prompt }],
    output_config: { effort: "medium", format: { type: "json_schema", schema } },
    // Server-side refusal fallback: a policy decline is re-run on another
    // model inside the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  if (response.stop_reason === "refusal") return { error: "refusal" };
  if (response.stop_reason === "max_tokens") return { error: "max_tokens" };
  const text = response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");
  try {
    return { json: JSON.parse(text) as unknown };
  } catch {
    return { error: "invalid_json" };
  }
}

function insightFields(insight: LeadInsight) {
  return {
    heat: insight.heat,
    heat_reason: insight.heat_reason,
    stage: insight.stage,
    concerns: [...new Set(insight.concerns)],
    suggested_replies: insight.suggested_replies,
    next_step: insight.next_step,
    analyzed_at: new Date().toISOString(),
    analysis_error: null,
  };
}

export async function processLead(admin: AdminClient, leadId: string): Promise<void> {
  if (!isAnalysisConfigured()) {
    await saveError(admin, leadId, "not_configured");
    return;
  }

  const { data: lead, error } = await admin
    .from("campaign_leads")
    .select(
      "id, user_id, account_id, campaign_id, contact_id, comment_text, commented_at, tapped_at, answer_text, status, ai_handoff_at",
    )
    .eq("id", leadId)
    .single();
  if (error) throw new Error(error.message);

  const [campaignRes, contactRes, accountRes, messages] = await Promise.all([
    admin
      .from("campaigns")
      .select("name, actions, is_active, ends_at")
      .eq("id", lead.campaign_id)
      .maybeSingle(),
    admin
      .from("contacts")
      .select("igsid, username, opted_out_at")
      .eq("id", lead.contact_id)
      .maybeSingle(),
    admin
      .from("instagram_accounts")
      .select("id, ig_user_id, status, access_token_enc")
      .eq("id", lead.account_id)
      .maybeSingle(),
    loadThread(admin, lead.contact_id),
  ]);
  for (const res of [campaignRes, contactRes, accountRes]) {
    if (res.error) throw new Error(res.error.message);
  }
  const campaign = campaignRes.data;
  const contact = contactRes.data;
  const account = accountRes.data;

  // The AI answers only when it is on for the campaign, nobody has taken this
  // person over, and the last message in the thread is theirs and recent.
  const last = messages.at(-1);
  const ended = campaign?.ends_at ? new Date(campaign.ends_at).getTime() <= Date.now() : false;
  const aiMode =
    parseAiReplies(campaign?.actions) &&
    campaign?.is_active === true &&
    !ended &&
    lead.ai_handoff_at === null &&
    lead.status !== "needs_reply" &&
    lead.status !== "opted_out" &&
    !contact?.opted_out_at &&
    account?.status === "active" &&
    last?.author === "contact" &&
    Date.now() - new Date(last.created_at).getTime() < REPLY_WINDOW_MS;

  const prompt = buildLeadPrompt({
    campaignName: campaign?.name ?? "",
    facts: parseFacts(campaign?.actions),
    commentText: lead.comment_text,
    commentedAt: lead.commented_at,
    tappedAt: lead.tapped_at,
    answerText: lead.answer_text,
    messages,
  });

  if (!aiMode) {
    const result = await callClaude(ANALYSIS_PROMPT, prompt, INSIGHT_JSON_SCHEMA);
    if ("error" in result) return saveError(admin, leadId, result.error);
    const parsed = insightSchema.safeParse(result.json);
    if (!parsed.success) return saveError(admin, leadId, `invalid_output: ${parsed.error.message}`);
    const { error: saveErr } = await admin
      .from("campaign_leads")
      .update(insightFields(parsed.data))
      .eq("id", leadId);
    if (saveErr) throw new Error(saveErr.message);
    return;
  }

  const handoff = async (reason: string) => {
    const now = new Date().toISOString();
    await admin
      .from("campaign_leads")
      .update({
        status: "needs_reply",
        ai_handoff_at: now,
        ai_handoff_reason: reason.slice(0, 400),
        updated_at: now,
      })
      .eq("id", leadId);
    await admin.from("automation_logs").insert({
      user_id: lead.user_id,
      account_id: lead.account_id,
      campaign_id: lead.campaign_id,
      contact_id: lead.contact_id,
      event_type: "message",
      status: "skipped",
      payload: { leadId, ai: true },
      error: `ai_handoff: ${reason}`.slice(0, 500),
    });
  };

  const result = await callClaude(AGENT_PROMPT, prompt, AGENT_JSON_SCHEMA);
  if ("error" in result) {
    await saveError(admin, leadId, result.error);
    return handoff(`ai_error: ${result.error}`);
  }
  const parsed = agentSchema.safeParse(result.json);
  if (!parsed.success) {
    await saveError(admin, leadId, `invalid_output: ${parsed.error.message}`);
    return handoff("ai_error: invalid_output");
  }
  const output = parsed.data;
  const { error: saveErr } = await admin
    .from("campaign_leads")
    .update(insightFields(output))
    .eq("id", leadId);
  if (saveErr) throw new Error(saveErr.message);

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const { count: dailyUsed, error: countError } = await admin
    .from("automation_logs")
    .select("id", { count: "exact", head: true })
    .eq("account_id", lead.account_id)
    .eq("status", "sent")
    .eq("payload->>ai", "true")
    .gte("created_at", startOfDay.toISOString());
  if (countError) throw new Error(countError.message);

  const decision = decideAiAction(output, {
    aiRepliesSoFar: messages.filter((m) => m.author === "ai").length,
    dailyUsed: dailyUsed ?? 0,
    dailyLimit: AI_DAILY_LIMIT,
  });
  if ("handoff" in decision) return handoff(decision.handoff);

  // The owner may have stepped in while Claude was thinking.
  const { data: fresh, error: freshError } = await admin
    .from("campaign_leads")
    .select("ai_handoff_at, status")
    .eq("id", leadId)
    .single();
  if (freshError) throw new Error(freshError.message);
  if (fresh.ai_handoff_at !== null || fresh.status === "needs_reply" || !contact || !account) {
    return;
  }

  const [{ decryptToken }, { getInstagramProvider }, conversation] = await Promise.all([
    import("@/lib/crypto.server"),
    import("@/lib/instagram/provider.server"),
    import("./conversation.server"),
  ]);
  const thread = { userId: lead.user_id, accountId: lead.account_id, contactId: lead.contact_id };
  const outgoing = await conversation.recordOutgoing(admin, thread, decision.send, "ai");
  try {
    const provider = await getInstagramProvider();
    const sent = await provider.sendDm(
      decryptToken(account.access_token_enc),
      account.ig_user_id,
      contact.igsid,
      { text: decision.send },
    );
    await conversation.confirmOutgoing(admin, outgoing, sent.messageId);
  } catch (err) {
    await conversation.discardOutgoing(admin, outgoing);
    const reason = err instanceof Error ? err.message : "send failed";
    return handoff(`ai_send_failed: ${reason}`);
  }

  const now = new Date().toISOString();
  await admin
    .from("campaign_leads")
    .update({ status: "ai_replied", updated_at: now })
    .eq("id", leadId);
  await admin.from("automation_logs").insert({
    user_id: lead.user_id,
    account_id: lead.account_id,
    campaign_id: lead.campaign_id,
    contact_id: lead.contact_id,
    event_type: "message",
    status: "sent",
    payload: {
      leadId,
      ai: true,
      reply_text: decision.send,
      ...(contact.username ? { fromUsername: contact.username } : {}),
    },
  });
}

// Claims due leads and processes them. Returns how many were attempted.
export async function runDueAnalyses(admin: AdminClient, maxRows = 2): Promise<number> {
  const { data: claimed, error } = await admin.rpc("claim_due_analyses", { max_rows: maxRows });
  if (error) throw new Error(error.message);
  for (const lead of claimed ?? []) {
    try {
      await processLead(admin, lead.id);
    } catch (err) {
      console.error("[insights] processing failed", lead.id, err);
      await saveError(admin, lead.id, err instanceof Error ? err.message : "processing_failed");
      // Someone the AI was about to answer must not be left without a reply.
      await admin
        .from("campaign_leads")
        .update({ status: "needs_reply", updated_at: new Date().toISOString() })
        .eq("id", lead.id)
        .in("status", ["dm_sent", "dm_failed", "tapped", "ai_replied", "handled"]);
    }
  }
  return claimed?.length ?? 0;
}
