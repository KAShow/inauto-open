// Pure lead-insight helpers (no server-only imports, safe for tests and client).
// The AI reads a lead's whole conversation and suggests how the owner should
// follow up. It never sends anything; the owner does.
import { z } from "zod";

export const HEATS = ["cold", "warm", "hot"] as const;
export const STAGES = ["exploring", "tried_gift", "asking_price", "ready_to_register"] as const;
export const CONCERNS = ["price", "time", "experience", "trust", "value", "other"] as const;
export const NEXT_STEPS = ["send_snoonu_link", "send_gift", "offer_call", "wait"] as const;

export type Heat = (typeof HEATS)[number];

export const insightSchema = z.object({
  heat: z.enum(HEATS),
  heat_reason: z.string().trim().min(1).max(400),
  stage: z.enum(STAGES),
  concerns: z.array(z.enum(CONCERNS)).max(CONCERNS.length),
  suggested_replies: z.array(z.string().trim().min(1).max(1500)).min(1).max(3),
  next_step: z.enum(NEXT_STEPS),
});
export type LeadInsight = z.infer<typeof insightSchema>;

// JSON schema for structured outputs (mirrors insightSchema).
export const INSIGHT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["heat", "heat_reason", "stage", "concerns", "suggested_replies", "next_step"],
  properties: {
    heat: { type: "string", enum: [...HEATS] },
    heat_reason: { type: "string" },
    stage: { type: "string", enum: [...STAGES] },
    concerns: { type: "array", items: { type: "string", enum: [...CONCERNS] } },
    suggested_replies: { type: "array", items: { type: "string" } },
    next_step: { type: "string", enum: [...NEXT_STEPS] },
  },
} as const;

// Hottest first; leads never analysed sort last.
export function heatRank(heat: string | null | undefined): number {
  return heat === "hot" ? 3 : heat === "warm" ? 2 : heat === "cold" ? 1 : 0;
}

export type TranscriptMessage = {
  author: "contact" | "bot" | "owner" | "ai";
  kind: string;
  text: string;
  created_at: string;
};

const AUTHOR_LABEL = {
  contact: "العميل",
  bot: "الأداة (رسالة آلية)",
  owner: "صاحب الحساب",
  ai: "المساعد الذكي (أنت)",
};

function qatarTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Qatar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function describeMessage(message: TranscriptMessage): string {
  const text = message.text.trim();
  switch (message.kind) {
    case "comment":
      return `[تعليق على المنشور] ${text}`;
    case "quick_reply":
    case "postback":
      return `[ضغط زر] ${text}`;
    case "story":
      return `[رد على ستوري] ${text}`;
    case "attachment":
      return `[مرفق${text ? `: ${text}` : ""}]`;
    default:
      return text;
  }
}

export function buildTranscript(messages: TranscriptMessage[]): string {
  if (messages.length === 0) return "(no messages stored yet)";
  return messages
    .map((m) => `[${qatarTime(m.created_at)}] ${AUTHOR_LABEL[m.author]}: ${describeMessage(m)}`)
    .join("\n");
}

export function buildLeadPrompt(input: {
  campaignName: string;
  facts: string;
  commentText: string | null;
  commentedAt: string;
  tappedAt: string | null;
  answerText: string | null;
  messages: TranscriptMessage[];
}): string {
  const facts = input.facts.trim();
  return [
    `<campaign>${input.campaignName}</campaign>`,
    facts
      ? `<facts>\n${facts}\n</facts>`
      : "<facts>(empty: state no date, time, place, price or link in any reply)</facts>",
    "<lead>",
    `comment: ${input.commentText ?? "(none)"} (${qatarTime(input.commentedAt)}, Qatar time)`,
    `tapped a button in the flow: ${input.tappedAt ? "yes" : "no"}`,
    `answer to the qualifying question: ${input.answerText ?? "(none)"}`,
    "</lead>",
    `<conversation>\n${buildTranscript(input.messages)}\n</conversation>`,
  ].join("\n");
}

// AI replies: the same reading plus a decision to answer or hand over.
export const agentSchema = insightSchema.extend({
  action: z.enum(["reply", "handoff"]),
  reply_text: z.string().max(1500),
  handoff_reason: z.string().max(400),
});
export type AgentOutput = z.infer<typeof agentSchema>;

export const AGENT_JSON_SCHEMA = {
  ...INSIGHT_JSON_SCHEMA,
  required: [...INSIGHT_JSON_SCHEMA.required, "action", "reply_text", "handoff_reason"],
  properties: {
    ...INSIGHT_JSON_SCHEMA.properties,
    action: { type: "string", enum: ["reply", "handoff"] },
    reply_text: { type: "string" },
    handoff_reason: { type: "string" },
  },
} as const;

// After this many AI messages to one person the owner takes over.
export const MAX_AI_REPLIES_PER_LEAD = 6;

export type AiDecision = { send: string } | { handoff: string };

// Code-level guard rails on top of the model's own choice: a hot lead always
// goes to the owner, and so does anyone past the per-person or daily cap.
export function decideAiAction(
  output: AgentOutput,
  context: { aiRepliesSoFar: number; dailyUsed: number; dailyLimit: number },
): AiDecision {
  if (output.action === "handoff") {
    return { handoff: output.handoff_reason.trim() || output.heat_reason };
  }
  if (output.heat === "hot") return { handoff: output.heat_reason };
  const text = output.reply_text.trim();
  if (text === "") return { handoff: "empty_reply" };
  if (context.aiRepliesSoFar >= MAX_AI_REPLIES_PER_LEAD) return { handoff: "ai_reply_limit" };
  if (context.dailyUsed >= context.dailyLimit) return { handoff: "ai_daily_limit" };
  return { send: text };
}
