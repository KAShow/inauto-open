// Pure lead helpers (no server-only imports, safe for tests and client).
// Lead mode (comment campaigns): one private reply per person, an optional
// random delay before replying, and hand-off to the owner once the flow ends.
import { normalizeForMatch } from "./match";

export type ReplyDelay = { min: number; max: number };

export const DEFAULT_REPLY_DELAY: ReplyDelay = { min: 20, max: 60 };
export const MAX_REPLY_DELAY_SECONDS = 600;

// While a lead is this recent, the contact's DMs go to the owner instead of
// other DM campaigns.
export const HANDOFF_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// A burst of messages is analysed once: each new message pushes the AI
// reading this far into the future.
export const ANALYSIS_DEBOUNCE_MS = 90 * 1000;

// With AI replies on, a burst of messages gets one answer about this long
// after the last one, which also keeps the reply from looking instant.
export const AI_REPLY_DEBOUNCE_MS = 30 * 1000;

// Campaign "facts sheet": the only source the AI may take dates, prices and
// links from when it suggests replies.
export const MAX_FACTS = 4000;

export const LEAD_STATUSES = [
  "queued",
  "sending",
  "dm_sent",
  "dm_failed",
  "tapped",
  "needs_reply",
  "handled",
  "opted_out",
  "cancelled",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseFacts(actions: unknown): string {
  if (!isRecord(actions)) return "";
  const facts = actions["facts"];
  return typeof facts === "string" ? facts.slice(0, MAX_FACTS) : "";
}

// Lead campaigns: Claude answers the person's messages from the facts sheet
// and hands them to the owner when needed.
export function parseAiReplies(actions: unknown): boolean {
  return isRecord(actions) && actions["ai_replies"] === true;
}

export function parseLeadMode(actions: unknown): boolean {
  return isRecord(actions) && actions["lead_mode"] === true;
}

export function parseReplyDelay(actions: unknown): ReplyDelay | null {
  if (!isRecord(actions)) return null;
  const raw = actions["reply_delay"];
  if (!isRecord(raw)) return null;
  const min = Number(raw["min"]);
  const max = Number(raw["max"]);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  const lo = Math.max(0, Math.min(min, max, MAX_REPLY_DELAY_SECONDS));
  const hi = Math.max(0, Math.min(Math.max(min, max), MAX_REPLY_DELAY_SECONDS));
  return hi > 0 ? { min: lo, max: hi } : null;
}

export function randomDelayMs(
  delay: ReplyDelay | null,
  random: () => number = Math.random,
): number {
  if (!delay) return 0;
  return Math.round((delay.min + random() * (delay.max - delay.min)) * 1000);
}

// "إيقاف" anywhere, or a message that is just "لا", stops all automation for
// the contact. "لا" only as the whole message: "لا، لموظفين" is an answer.
export function isStopMessage(text: string): boolean {
  const normalized = normalizeForMatch(text);
  return normalized.includes("ايقاف") || normalized === "لا" || normalized === "stop";
}

export type AnswerKind = "personal" | "employees";

const EMPLOYEE_HINTS = ["موظف", "شرك", "فريق", "مؤسس", "جهه", "company", "team", "staff"];
const PERSONAL_WORDS = new Set(["لي", "شخصي", "شخصيا", "نفسي", "انا", "حالي", "me", "myself"]);

// Best-effort reading of the answer to "for you, or for staff?". Unknown
// answers return null and the raw text is shown instead.
export function classifyAnswer(text: string): AnswerKind | null {
  const compact = normalizeForMatch(text);
  if (EMPLOYEE_HINTS.some((hint) => compact.includes(normalizeForMatch(hint)))) {
    return "employees";
  }
  const words = text
    .split(/[\s\p{P}]+/u)
    .map(normalizeForMatch)
    .filter((w) => w !== "");
  return words.some((w) => PERSONAL_WORDS.has(w)) ? "personal" : null;
}
