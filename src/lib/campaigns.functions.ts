import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  type FlowButton,
  type FlowStep,
  MAX_BUTTONS,
  MAX_PUBLIC_REPLIES,
  MAX_QUICK_REPLIES,
  MAX_STEPS,
  parsePublicReplies,
  parseSteps,
} from "@/lib/automation/flow";
import {
  MAX_FACTS,
  MAX_REPLY_DELAY_SECONDS,
  parseAiReplies,
  parseFacts,
  parseLeadMode,
  parseReplyDelay,
  type ReplyDelay,
} from "@/lib/automation/leads";

export type CampaignButton = FlowButton;
export type CampaignStep = FlowStep;

export const CAMPAIGN_TRIGGERS = ["comment", "dm", "story_reply", "story_mention"] as const;
export type CampaignTrigger = (typeof CAMPAIGN_TRIGGERS)[number];

export function asCampaignTrigger(value: unknown): CampaignTrigger {
  return CAMPAIGN_TRIGGERS.includes(value as CampaignTrigger)
    ? (value as CampaignTrigger)
    : "comment";
}

// `steps` is the flow (first step = entry message). `dm_text`/`dm_buttons`
// are kept in sync with step 0 so older readers keep working. `public_replies`
// are rotated per comment; `public_reply` mirrors the first one.
export type CampaignActions = {
  dm_text?: string;
  public_reply?: string;
  public_replies?: string[];
  dm_buttons?: CampaignButton[];
  steps?: CampaignStep[];
  // Comment campaigns: one private reply per person, hand-off after the flow.
  lead_mode?: boolean;
  // Comment campaigns: wait a random number of seconds before replying.
  reply_delay?: ReplyDelay;
  // Lead campaigns: dates, prices and links the AI may use in suggestions.
  facts?: string;
  // Lead campaigns: Claude answers the person's messages, hands over when needed.
  ai_replies?: boolean;
};

export type Campaign = {
  id: string;
  name: string;
  created_at: string;
  account_id: string | null;
  trigger_type: string;
  keywords: string[];
  match_mode: string;
  media_ids: string[];
  actions: CampaignActions;
  is_active: boolean;
  ends_at: string | null;
  updated_at: string;
};

const CAMPAIGN_COLUMNS =
  "id, name, created_at, account_id, trigger_type, keywords, match_mode, media_ids, actions, is_active, ends_at, updated_at";

type CampaignRow = {
  id: string;
  name: string;
  created_at: string;
  account_id: string | null;
  trigger_type: string;
  keywords: string[];
  match_mode: string;
  media_ids: string[];
  actions: unknown;
  is_active: boolean;
  ends_at: string | null;
  updated_at: string;
};

function toCampaign(row: CampaignRow): Campaign {
  const raw = (row.actions ?? {}) as Record<string, unknown>;
  const actions: CampaignActions = {};
  const steps = parseSteps(raw);
  const entry = steps[0];
  if (entry) {
    actions.steps = steps;
    actions.dm_text = entry.text;
    if (entry.buttons?.length) actions.dm_buttons = entry.buttons;
  }
  const replies = parsePublicReplies(raw);
  const firstReply = replies[0];
  if (firstReply !== undefined) {
    actions.public_replies = replies;
    actions.public_reply = firstReply;
  }
  if (parseLeadMode(raw)) actions.lead_mode = true;
  const delay = parseReplyDelay(raw);
  if (delay) actions.reply_delay = delay;
  const facts = parseFacts(raw);
  if (facts.trim() !== "") actions.facts = facts;
  if (parseAiReplies(raw)) actions.ai_replies = true;
  return { ...row, actions };
}

export const listCampaigns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Campaign[]> => {
    const { data, error } = await context.supabase
      .from("campaigns")
      .select(CAMPAIGN_COLUMNS)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    return ((data ?? []) as CampaignRow[]).map(toCampaign);
  });

export const createCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ name: z.string().trim().min(1).max(120) }).parse(data),
  )
  .handler(async ({ data, context }): Promise<Campaign> => {
    const { data: created, error } = await context.supabase
      .from("campaigns")
      .insert({ name: data.name, user_id: context.userId })
      .select(CAMPAIGN_COLUMNS)
      .single();

    if (error) throw new Error(error.message);
    return toCampaign(created as CampaignRow);
  });

export const getCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<Campaign> => {
    const { data: campaign, error } = await context.supabase
      .from("campaigns")
      .select(CAMPAIGN_COLUMNS)
      .eq("id", data.id)
      .single();

    if (error) throw new Error(error.message);
    return toCampaign(campaign as CampaignRow);
  });

const buttonSchema = z.object({
  title: z.string().trim().min(1).max(20),
  url: z.string().trim().url().max(500),
});

const stepSchema = z.object({
  id: z.string().trim().min(1).max(40),
  // Empty text is allowed only for drafts (inactive); see campaignUpdateSchema.
  text: z.string().trim().max(1000),
  buttons: z.array(buttonSchema).max(MAX_BUTTONS).optional(),
  quick_replies: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(20),
        next: z.string().trim().min(1).max(40),
      }),
    )
    .max(MAX_QUICK_REPLIES)
    .optional(),
});

const stepsSchema = z
  .array(stepSchema)
  .min(1)
  .max(MAX_STEPS)
  .superRefine((steps, ctx) => {
    const ids = new Set(steps.map((s) => s.id));
    if (ids.size !== steps.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Step ids must be unique." });
    }
    for (const step of steps) {
      for (const q of step.quick_replies ?? []) {
        if (!ids.has(q.next)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Quick reply "${q.title}" points to a missing step.`,
          });
        }
      }
    }
  });

const campaignUpdateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  account_id: z.string().uuid().nullable(),
  trigger_type: z.enum(CAMPAIGN_TRIGGERS),
  keywords: z.array(z.string().trim().max(80)).max(50),
  match_mode: z.enum(["contains", "exact"]),
  media_ids: z.array(z.string().max(120)).max(50),
  actions: z.object({
    steps: stepsSchema,
    public_replies: z.array(z.string().trim().min(1).max(1000)).max(MAX_PUBLIC_REPLIES).optional(),
    lead_mode: z.boolean().optional(),
    facts: z.string().trim().max(MAX_FACTS).optional(),
    ai_replies: z.boolean().optional(),
    reply_delay: z
      .object({
        min: z.number().int().min(0).max(MAX_REPLY_DELAY_SECONDS),
        max: z.number().int().min(0).max(MAX_REPLY_DELAY_SECONDS),
      })
      .refine((d) => d.min <= d.max, { message: "Delay min must not exceed max." })
      .optional(),
  }),
  is_active: z.boolean(),
  ends_at: z.string().datetime({ offset: true }).nullable(),
}).superRefine((data, ctx) => {
  // A draft (inactive) may be incomplete; an active campaign needs every message.
  if (data.is_active && data.actions.steps.some((s) => s.text === "")) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Every message needs text before the campaign can run.",
    });
  }
});

export const updateCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => campaignUpdateSchema.parse(data))
  .handler(async ({ data, context }): Promise<Campaign> => {
    const { id, actions, ...fields } = data;
    const entry = actions.steps[0]!;
    // Strip undefined optionals so the stored JSON stays compact.
    const steps: CampaignStep[] = actions.steps.map((step) => ({
      id: step.id,
      text: step.text,
      ...(step.buttons?.length ? { buttons: step.buttons } : {}),
      ...(step.quick_replies?.length ? { quick_replies: step.quick_replies } : {}),
    }));
    const storedActions: CampaignActions = {
      steps,
      dm_text: entry.text,
      ...(entry.buttons?.length ? { dm_buttons: entry.buttons } : {}),
      ...(actions.public_replies?.length
        ? { public_replies: actions.public_replies, public_reply: actions.public_replies[0] }
        : {}),
      // Lead mode and the delay only apply to comment campaigns.
      ...(fields.trigger_type === "comment" && actions.lead_mode ? { lead_mode: true } : {}),
      ...(actions.facts ? { facts: actions.facts } : {}),
      ...(fields.trigger_type === "comment" && actions.lead_mode && actions.ai_replies
        ? { ai_replies: true }
        : {}),
      ...(fields.trigger_type === "comment" && actions.reply_delay && actions.reply_delay.max > 0
        ? { reply_delay: actions.reply_delay }
        : {}),
    };
    const { data: updated, error } = await context.supabase
      .from("campaigns")
      .update({ ...fields, actions: storedActions, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select(CAMPAIGN_COLUMNS)
      .single();

    if (error) throw new Error(error.message);
    return toCampaign(updated as CampaignRow);
  });

export const deleteCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { error } = await context.supabase.from("campaigns").delete().eq("id", data.id);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), is_active: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }): Promise<Campaign> => {
    const { data: updated, error } = await context.supabase
      .from("campaigns")
      .update({ is_active: data.is_active, updated_at: new Date().toISOString() })
      .eq("id", data.id)
      .select(CAMPAIGN_COLUMNS)
      .single();

    if (error) throw new Error(error.message);
    return toCampaign(updated as CampaignRow);
  });
