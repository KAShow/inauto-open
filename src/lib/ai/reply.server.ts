// Server-only: generates an AI reply for a DM that matched no campaign.
// Reads ANTHROPIC_API_KEY from the environment (Lovable Cloud secret / .env.local).
import Anthropic from "@anthropic-ai/sdk";

import { type AiModelId, DEFAULT_AI_MODEL, isAiModel } from "./models";

export type AiHistoryTurn = { role: "user" | "assistant"; text: string };

export interface AiReplyInput {
  model?: string | null;
  systemPrompt?: string | null;
  accountUsername: string;
  history: AiHistoryTurn[];
  text: string;
}

const MAX_OUTPUT_TOKENS = 1024;

function defaultSystemPrompt(username: string): string {
  return [
    `You reply to Instagram direct messages on behalf of the account @${username}.`,
    "Answer briefly (1-3 sentences), in the same language the person wrote in.",
    "Be friendly and concrete. If you do not know something, say so and offer to have a human follow up.",
    "Never invent prices, dates or promises.",
  ].join(" ");
}

export function isAiConfigured(): boolean {
  return Boolean(process.env["ANTHROPIC_API_KEY"]);
}

// Returns the reply text, or null when the model produced no usable text
// (e.g. a refusal). Throws on API errors so the caller can log `failed`.
export async function generateAiReply(input: AiReplyInput): Promise<string | null> {
  const client = new Anthropic();
  const model: AiModelId = isAiModel(input.model) ? input.model : DEFAULT_AI_MODEL;
  const system =
    input.systemPrompt && input.systemPrompt.trim() !== ""
      ? input.systemPrompt.trim()
      : defaultSystemPrompt(input.accountUsername);

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...input.history
      .filter((turn) => turn.text.trim() !== "")
      .map((turn) => ({ role: turn.role, content: turn.text })),
    { role: "user", content: input.text },
  ];

  // Haiku 4.5 does not accept `effort`; the 5-family runs adaptive thinking
  // and a low effort keeps DM replies fast and cheap.
  const isOpus = model === "claude-opus-5";
  const response = await client.beta.messages.create({
    model,
    max_tokens: MAX_OUTPUT_TOKENS,
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages,
    ...(model === "claude-haiku-4-5" ? {} : { output_config: { effort: "low" } }),
    // Server-side refusal fallback: if Opus declines for policy reasons the API
    // re-runs the request on a fallback model inside the same call.
    ...(isOpus ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
  });

  if (response.stop_reason === "refusal") return null;
  const text = response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
  return text === "" ? null : text;
}
