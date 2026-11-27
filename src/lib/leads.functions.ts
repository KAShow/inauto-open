import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Lead = {
  id: string;
  campaign_id: string;
  campaign_name: string | null;
  username: string | null;
  comment_text: string | null;
  commented_at: string;
  status: string;
  dm_error: string | null;
  tapped_at: string | null;
  answer_text: string | null;
  answered_at: string | null;
  last_message: string | null;
  last_message_at: string | null;
  // AI reading (null until analysed).
  heat: string | null;
  heat_reason: string | null;
  stage: string | null;
  concerns: string[];
  suggested_replies: string[];
  next_step: string | null;
  analyzed_at: string | null;
  analysis_due_at: string | null;
  analysis_error: string | null;
  ai_handoff_at: string | null;
  ai_handoff_reason: string | null;
};

export type LeadCampaign = { id: string; name: string; ends_at: string | null };

// Comment campaigns with lead mode on, for the Leads page filter.
export const listLeadCampaigns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LeadCampaign[]> => {
    const { data, error } = await context.supabase
      .from("campaigns")
      .select("id, name, ends_at")
      .eq("trigger_type", "comment")
      .eq("actions->>lead_mode", "true")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ campaign_id: z.string().uuid().nullable() }).parse(data),
  )
  .handler(async ({ data, context }): Promise<Lead[]> => {
    let query = context.supabase
      .from("campaign_leads")
      .select(
        "id, campaign_id, comment_text, commented_at, status, dm_error, tapped_at, answer_text, answered_at, last_message, last_message_at, heat, heat_reason, stage, concerns, suggested_replies, next_step, analyzed_at, analysis_due_at, analysis_error, ai_handoff_at, ai_handoff_reason, campaigns(name), contacts(username)",
      )
      .order("commented_at", { ascending: false })
      .limit(1000);
    if (data.campaign_id) query = query.eq("campaign_id", data.campaign_id);

    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return (
      (rows ?? []) as Array<
        Omit<Lead, "campaign_name" | "username" | "suggested_replies"> & {
          suggested_replies: unknown;
          campaigns: { name: string } | null;
          contacts: { username: string | null } | null;
        }
      >
    ).map(({ campaigns, contacts, suggested_replies, ...row }) => ({
      ...row,
      suggested_replies: Array.isArray(suggested_replies)
        ? suggested_replies.filter((r): r is string => typeof r === "string")
        : [],
      campaign_name: campaigns?.name ?? null,
      username: contacts?.username ?? null,
    }));
  });

// The owner answered the person: clear the "needs reply" flag. A later DM
// from them raises it again.
export const markLeadHandled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("campaign_leads")
      .update({ status: "handled", updated_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("status", "needs_reply");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type ThreadMessage = {
  author: "contact" | "bot" | "owner" | "ai";
  kind: string;
  text: string;
  created_at: string;
};

// The whole DM thread with a lead's contact, oldest first.
export const getLeadConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<ThreadMessage[]> => {
    const { data: lead, error } = await context.supabase
      .from("campaign_leads")
      .select("contact_id")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    const { data: messages, error: messagesError } = await context.supabase
      .from("conversation_messages")
      .select("author, kind, text, created_at")
      .eq("contact_id", lead.contact_id)
      .order("created_at", { ascending: true })
      .limit(300);
    if (messagesError) throw new Error(messagesError.message);
    return (messages ?? []) as ThreadMessage[];
  });

// Queue a fresh AI reading now (picked up within about a minute).
export const requestLeadAnalysis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("campaign_leads")
      .update({ analysis_due_at: new Date().toISOString(), analysis_error: null })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getAnalysisStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ configured: boolean }> => {
    const { isAnalysisConfigured } = await import("@/lib/automation/insights.server");
    return { configured: isAnalysisConfigured() };
  });
