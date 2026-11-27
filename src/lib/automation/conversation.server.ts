// Server-only: the full DM thread per contact (conversation_messages).
// Incoming messages are stored as they arrive. Automated sends are recorded
// *before* the Graph call and confirmed with the returned message id, so the
// echo Instagram sends back for every message from the account can be told
// apart: an echo that matches an automated send is the bot; anything else is
// the owner replying from the Instagram app.
type AdminClient = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

export type MessageKind = "text" | "quick_reply" | "postback" | "attachment" | "comment" | "story";

type Thread = { userId: string; accountId: string; contactId: string };

// An automated send not yet confirmed is matched by an echo arriving this soon.
const PENDING_BOT_WINDOW_MS = 2 * 60 * 1000;

export async function recordIncoming(
  admin: AdminClient,
  thread: Thread,
  message: { kind: MessageKind; text: string; mid?: string | null | undefined },
): Promise<void> {
  const { error } = await admin.from("conversation_messages").insert({
    user_id: thread.userId,
    account_id: thread.accountId,
    contact_id: thread.contactId,
    author: "contact",
    kind: message.kind,
    text: message.text.slice(0, 4000),
    mid: message.mid ?? null,
  });
  // 23505: the same Instagram message was stored already (redelivery).
  if (error && error.code !== "23505") console.error("[conversation] incoming", error);
}

// Returns the row id to confirm (or discard) once the send settles. "ai" marks
// replies written by Claude; "bot" is scripted campaign text.
export async function recordOutgoing(
  admin: AdminClient,
  thread: Thread,
  text: string,
  author: "bot" | "ai" = "bot",
): Promise<string | null> {
  const { data, error } = await admin
    .from("conversation_messages")
    .insert({
      user_id: thread.userId,
      account_id: thread.accountId,
      contact_id: thread.contactId,
      author,
      kind: "text",
      text: text.slice(0, 4000),
    })
    .select("id")
    .single();
  if (error) {
    console.error("[conversation] outgoing", error);
    return null;
  }
  return data.id;
}

export async function confirmOutgoing(
  admin: AdminClient,
  rowId: string | null,
  messageId: string | undefined,
): Promise<void> {
  if (!rowId) return;
  // Without a Graph id the row still needs one, or a later owner echo inside
  // the pending window would be mistaken for this send.
  const mid = messageId ?? `local:${rowId}`;
  const update = () => admin.from("conversation_messages").update({ mid }).eq("id", rowId);
  let { error } = await update();
  if (error?.code === "23505") {
    // The echo got here first and was stored as the owner's: it is ours.
    await admin.from("conversation_messages").delete().eq("mid", mid).eq("author", "owner");
    ({ error } = await update());
  }
  if (error) console.error("[conversation] confirm", error);
}

export async function discardOutgoing(admin: AdminClient, rowId: string | null): Promise<void> {
  if (!rowId) return;
  const { error } = await admin.from("conversation_messages").delete().eq("id", rowId);
  if (error) console.error("[conversation] discard", error);
}

// Stores an echo of a message the account sent. Returns "owner" when it is the
// owner's own reply (not an automated send and not seen before).
export async function recordEcho(
  admin: AdminClient,
  thread: Thread,
  echo: { text: string; mid: string; kind: MessageKind },
): Promise<"owner" | "bot" | "duplicate"> {
  const { data: known, error: knownError } = await admin
    .from("conversation_messages")
    .select("id, author")
    .eq("account_id", thread.accountId)
    .eq("mid", echo.mid)
    .maybeSingle();
  if (knownError) throw new Error(knownError.message);
  if (known) return known.author === "owner" ? "duplicate" : "bot";

  // An automated send still waiting for its Graph id: this echo is that send.
  const since = new Date(Date.now() - PENDING_BOT_WINDOW_MS).toISOString();
  const { data: pending, error: pendingError } = await admin
    .from("conversation_messages")
    .select("id")
    .eq("contact_id", thread.contactId)
    .in("author", ["bot", "ai"])
    .is("mid", null)
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (pendingError) throw new Error(pendingError.message);
  if (pending) {
    await admin.from("conversation_messages").update({ mid: echo.mid }).eq("id", pending.id);
    return "bot";
  }

  const { error } = await admin.from("conversation_messages").insert({
    user_id: thread.userId,
    account_id: thread.accountId,
    contact_id: thread.contactId,
    author: "owner",
    kind: echo.kind,
    text: echo.text.slice(0, 4000),
    mid: echo.mid,
  });
  if (error) {
    if (error.code === "23505") return "duplicate";
    throw new Error(error.message);
  }
  return "owner";
}

export type ConversationMessage = {
  author: "contact" | "bot" | "owner" | "ai";
  kind: string;
  text: string;
  created_at: string;
};

export async function loadThread(
  admin: AdminClient,
  contactId: string,
  limit = 80,
): Promise<ConversationMessage[]> {
  const { data, error } = await admin
    .from("conversation_messages")
    .select("author, kind, text, created_at")
    .eq("contact_id", contactId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as ConversationMessage[]).reverse();
}
