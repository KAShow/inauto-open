// Models selectable for AI replies (pure, shared by client + server).

// AI replies are built but hidden until the owner decides to launch them.
// Before turning this on: restore the "AI replies" section and the Anthropic
// sub-processor line in src/routes/privacy.tsx (see git history), and set
// ANTHROPIC_API_KEY on the server.
export const AI_REPLIES_ENABLED = false;
export const AI_MODELS = [
  { id: "claude-opus-5", label: "Claude Opus 5 (best quality)" },
  { id: "claude-sonnet-5", label: "Claude Sonnet 5 (balanced)" },
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 (fastest, cheapest)" },
] as const;

export type AiModelId = (typeof AI_MODELS)[number]["id"];

export const DEFAULT_AI_MODEL: AiModelId = "claude-opus-5";

export function isAiModel(value: unknown): value is AiModelId {
  return AI_MODELS.some((m) => m.id === value);
}

// Lead insights (heat, concerns, suggested replies) on the Leads page.
// Suggestions only: nothing is sent automatically.
export const LEAD_ANALYSIS_MODEL = "claude-sonnet-5-5";

export const MAX_SYSTEM_PROMPT = 4000;

// Free beta: AI replies per connected account per UTC day.
export const AI_DAILY_LIMIT = 100;
