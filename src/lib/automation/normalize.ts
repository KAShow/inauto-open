// Pure Meta webhook payload -> NormalizedInstagramEvent mapping (no server-only
// imports, safe for tests). Handles comments, DMs, story replies/mentions,
// quick-reply taps and button postbacks.
import type { NormalizedInstagramEvent } from "./engine.server";

export type MetaMessaging = {
  sender?: { id?: unknown };
  recipient?: { id?: unknown };
  message?: {
    mid?: unknown;
    text?: unknown;
    is_echo?: unknown;
    quick_reply?: { payload?: unknown };
    reply_to?: { story?: { id?: unknown; url?: unknown } };
    attachments?: Array<{ type?: unknown; payload?: { url?: unknown } }>;
  };
  postback?: { mid?: unknown; title?: unknown; payload?: unknown };
};

type MetaEntry = {
  id?: unknown;
  changes?: Array<{ field?: unknown; value?: unknown }>;
  messaging?: MetaMessaging[];
};

type CommentValue = {
  id?: unknown;
  // Unified login / Facebook Login send the comment id here instead of `id`.
  comment_id?: unknown;
  text?: unknown;
  media?: { id?: unknown };
  from?: { id?: unknown; username?: unknown };
};

function asString(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

// Maps one `messaging[]` item to a normalized event. Exported for tests.
export function normalizeMessaging(
  item: MetaMessaging,
  entryId: string | null,
): NormalizedInstagramEvent | null {
  // Echo of a message the account sent (automation or the owner typing in the
  // Instagram app): the contact is the recipient, not the sender.
  if (item.message?.is_echo === true) {
    const contactId = asString(item.recipient?.id);
    const accountId = entryId ?? asString(item.sender?.id);
    const mid = asString(item.message.mid);
    if (!contactId || !accountId || !mid) return null;
    const attachment = asString(item.message.attachments?.[0]?.type);
    return {
      eventKey: `echo:${mid}`,
      trigger: "echo",
      accountIgUserId: accountId,
      text: asString(item.message.text) ?? "",
      fromId: contactId,
      messageId: mid,
      ...(attachment ? { attachmentType: attachment } : {}),
    };
  }

  const fromId = asString(item.sender?.id);
  const accountId = entryId ?? asString(item.recipient?.id);
  if (!fromId || !accountId) return null;

  // Button postback (no `message` object).
  if (item.postback) {
    const mid = asString(item.postback.mid);
    const payload = asString(item.postback.payload);
    if (!mid || !payload) return null;
    return {
      eventKey: `postback:${mid}`,
      trigger: "postback",
      accountIgUserId: accountId,
      text: asString(item.postback.title) ?? "",
      fromId,
      messageId: mid,
      payload,
    };
  }

  const message = item.message;
  if (!message) return null;
  const mid = asString(message.mid);
  if (!mid) return null;
  const text = asString(message.text) ?? "";

  // Quick reply tap: the text is the chip title, the payload drives the flow.
  const quickPayload = asString(message.quick_reply?.payload);
  if (quickPayload) {
    return {
      eventKey: `postback:${mid}`,
      trigger: "postback",
      accountIgUserId: accountId,
      text,
      fromId,
      messageId: mid,
      payload: quickPayload,
    };
  }

  const storyReplyId = asString(message.reply_to?.story?.id);
  if (message.reply_to?.story) {
    return {
      eventKey: `message:${mid}`,
      trigger: "story_reply",
      accountIgUserId: accountId,
      text,
      fromId,
      messageId: mid,
      ...(storyReplyId ? { storyId: storyReplyId } : {}),
    };
  }

  const mention = (message.attachments ?? []).find((a) => a.type === "story_mention");
  if (mention) {
    const url = asString(mention.payload?.url);
    return {
      eventKey: `message:${mid}`,
      trigger: "story_mention",
      accountIgUserId: accountId,
      text,
      fromId,
      messageId: mid,
      ...(url ? { storyId: url } : {}),
    };
  }

  const attachment = asString(message.attachments?.[0]?.type);
  return {
    eventKey: `message:${mid}`,
    trigger: "message",
    accountIgUserId: accountId,
    text,
    fromId,
    messageId: mid,
    ...(attachment ? { attachmentType: attachment } : {}),
  };
}

export function normalizePayload(payload: unknown): NormalizedInstagramEvent[] {
  if (typeof payload !== "object" || payload === null) return [];
  const entries = (payload as { entry?: unknown }).entry;
  if (!Array.isArray(entries)) return [];

  const events: NormalizedInstagramEvent[] = [];
  for (const rawEntry of entries) {
    const entry = rawEntry as MetaEntry;
    const entryId = asString(entry.id);

    for (const change of entry.changes ?? []) {
      if (change.field !== "comments") continue;
      const value = change.value as CommentValue;
      const commentId = asString(value.id) ?? asString(value.comment_id);
      const fromId = asString(value.from?.id);
      if (!commentId || !fromId || !entryId) continue;
      events.push({
        eventKey: `comment:${commentId}`,
        trigger: "comment",
        accountIgUserId: entryId,
        text: asString(value.text) ?? "",
        fromId,
        ...(asString(value.from?.username) ? { fromUsername: value.from?.username as string } : {}),
        commentId,
        ...(asString(value.media?.id) ? { mediaId: value.media?.id as string } : {}),
      });
    }

    for (const item of entry.messaging ?? []) {
      const event = normalizeMessaging(item, entryId);
      if (event) events.push(event);
    }
  }
  return events;
}
