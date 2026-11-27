// Pure flow-step helpers (no server-only imports, safe for tests and client).
// A campaign's actions hold an ordered list of steps; the first step is sent
// when the trigger matches, later steps are reached through quick replies.
export type FlowButton = { title: string; url: string };
export type FlowQuickReply = { title: string; next: string };
export type FlowStep = {
  id: string;
  text: string;
  buttons?: FlowButton[];
  quick_replies?: FlowQuickReply[];
};

export const MAX_STEPS = 20;
export const MAX_QUICK_REPLIES = 13;
export const MAX_BUTTONS = 3;
export const MAX_PUBLIC_REPLIES = 10;

const PAYLOAD_PREFIX = "qr";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function asButtons(value: unknown): FlowButton[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (b): b is FlowButton =>
        isRecord(b) && typeof b["title"] === "string" && typeof b["url"] === "string",
    )
    .map((b) => ({ title: b.title, url: b.url }))
    .slice(0, MAX_BUTTONS);
}

function asQuickReplies(value: unknown): FlowQuickReply[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (q): q is FlowQuickReply =>
        isRecord(q) && typeof q["title"] === "string" && typeof q["next"] === "string",
    )
    .map((q) => ({ title: q.title, next: q.next }))
    .slice(0, MAX_QUICK_REPLIES);
}

// Reads steps from actions.steps, falling back to the legacy single-message
// shape (dm_text + dm_buttons) so existing campaigns keep working.
export function parseSteps(actions: unknown): FlowStep[] {
  if (!isRecord(actions)) return [];
  const raw = actions["steps"];
  if (Array.isArray(raw)) {
    const steps = raw
      .filter(
        (s): s is Record<string, unknown> =>
          isRecord(s) && typeof s["id"] === "string" && typeof s["text"] === "string",
      )
      .map((s) => {
        const buttons = asButtons(s["buttons"]);
        const quick = asQuickReplies(s["quick_replies"]);
        return {
          id: s["id"] as string,
          text: s["text"] as string,
          ...(buttons.length ? { buttons } : {}),
          ...(quick.length ? { quick_replies: quick } : {}),
        };
      })
      .slice(0, MAX_STEPS);
    if (steps.length > 0) return steps;
  }
  const dmText = actions["dm_text"];
  if (typeof dmText !== "string" || dmText.trim() === "") return [];
  const buttons = asButtons(actions["dm_buttons"]);
  return [{ id: "start", text: dmText, ...(buttons.length ? { buttons } : {}) }];
}

export function newStep(id: string): FlowStep {
  return { id, text: "" };
}

export function findStep(steps: FlowStep[], id: string): FlowStep | undefined {
  return steps.find((s) => s.id === id);
}

export function quickReplyPayload(campaignId: string, stepId: string): string {
  return `${PAYLOAD_PREFIX}:${campaignId}:${stepId}`;
}

export function parseQuickReplyPayload(
  payload: string,
): { campaignId: string; stepId: string } | null {
  const parts = payload.split(":");
  if (parts.length !== 3 || parts[0] !== PAYLOAD_PREFIX) return null;
  const [, campaignId, stepId] = parts;
  if (!campaignId || !stepId) return null;
  return { campaignId, stepId };
}

// `{name}` / `{الاسم}` in a message becomes the contact's Instagram username.
// Without a known username the token is dropped along with the space that
// joined it to the text, so "هلا {الاسم} 👋" reads "هلا 👋".
const NAME_TOKEN = /\{(?:name|الاسم)\}/g;
const NAME_TOKEN_GAP = /^\{(?:name|الاسم)\}[ \t]*|[ \t]*\{(?:name|الاسم)\}/gm;

export function fillName(text: string, name: string | null | undefined): string {
  const value = name?.trim();
  return value ? text.replace(NAME_TOKEN, value) : text.replace(NAME_TOKEN_GAP, "");
}

// Editor input for public replies: one variant per non-empty line.
export function splitReplyVariants(input: string): string[] {
  return input
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .slice(0, MAX_PUBLIC_REPLIES);
}

// Reads public reply variants from actions.public_replies, falling back to the
// legacy single public_reply string (kept whole, even when multi-line).
export function parsePublicReplies(actions: unknown): string[] {
  if (!isRecord(actions)) return [];
  const raw = actions["public_replies"];
  if (Array.isArray(raw)) {
    const replies = raw
      .filter((r): r is string => typeof r === "string" && r.trim() !== "")
      .slice(0, MAX_PUBLIC_REPLIES);
    if (replies.length > 0) return replies;
  }
  const legacy = actions["public_reply"];
  return typeof legacy === "string" && legacy.trim() !== "" ? [legacy] : [];
}

// Rotating identical public replies keeps a busy post from looking like spam.
export function pickVariant<T>(items: T[], random: () => number = Math.random): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

// Builds the provider message for a step. Quick replies only point to steps
// that exist so a broken reference never produces a dead chip.
export function stepToMessage(
  step: FlowStep,
  steps: FlowStep[],
  campaignId: string,
): {
  text: string;
  buttons?: FlowButton[];
  quick_replies?: { title: string; payload: string }[];
} {
  const quick = (step.quick_replies ?? [])
    .filter((q) => q.title.trim() !== "" && findStep(steps, q.next))
    .map((q) => ({ title: q.title, payload: quickReplyPayload(campaignId, q.next) }));
  return {
    text: step.text,
    ...(step.buttons?.length ? { buttons: step.buttons } : {}),
    ...(quick.length ? { quick_replies: quick } : {}),
  };
}
