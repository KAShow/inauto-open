import { describe, expect, it } from "vitest";

import { normalizeMessaging, normalizePayload } from "../normalize";

const sender = { id: "111" };
const recipient = { id: "999" };

describe("normalizeMessaging", () => {
  it("maps a plain DM", () => {
    expect(
      normalizeMessaging({ sender, recipient, message: { mid: "m1", text: "hi" } }, "999"),
    ).toMatchObject({ trigger: "message", eventKey: "message:m1", text: "hi", fromId: "111" });
  });

  it("maps a story reply", () => {
    expect(
      normalizeMessaging(
        {
          sender,
          recipient,
          message: { mid: "m2", text: "nice!", reply_to: { story: { id: "s1", url: "u" } } },
        },
        "999",
      ),
    ).toMatchObject({ trigger: "story_reply", storyId: "s1", text: "nice!" });
  });

  it("maps a story mention (no text)", () => {
    expect(
      normalizeMessaging(
        {
          sender,
          recipient,
          message: { mid: "m3", attachments: [{ type: "story_mention", payload: { url: "u3" } }] },
        },
        "999",
      ),
    ).toMatchObject({ trigger: "story_mention", storyId: "u3", text: "" });
  });

  it("maps a quick reply tap to a postback instead of a DM", () => {
    expect(
      normalizeMessaging(
        {
          sender,
          recipient,
          message: { mid: "m4", text: "Prices", quick_reply: { payload: "qr:c:prices" } },
        },
        "999",
      ),
    ).toMatchObject({ trigger: "postback", eventKey: "postback:m4", payload: "qr:c:prices" });
  });

  it("maps a button postback", () => {
    expect(
      normalizeMessaging(
        { sender, recipient, postback: { mid: "m5", title: "Go", payload: "qr:c:b" } },
        null,
      ),
    ).toMatchObject({ trigger: "postback", accountIgUserId: "999", payload: "qr:c:b" });
  });

  it("maps an echo to the contact it was sent to", () => {
    // Echo: the account (999) sent a message to the contact (111).
    expect(
      normalizeMessaging(
        {
          sender: recipient,
          recipient: sender,
          message: { mid: "m6", is_echo: true, text: "هلا" },
        },
        "999",
      ),
    ).toEqual({
      eventKey: "echo:m6",
      trigger: "echo",
      accountIgUserId: "999",
      text: "هلا",
      fromId: "111",
      messageId: "m6",
    });
  });

  it("keeps the attachment type of a DM without text", () => {
    expect(
      normalizeMessaging(
        { sender, recipient, message: { mid: "m7", attachments: [{ type: "image" }] } },
        "999",
      ),
    ).toMatchObject({ trigger: "message", text: "", attachmentType: "image" });
  });

  it("drops incomplete items", () => {
    expect(
      normalizeMessaging({ sender: recipient, message: { is_echo: true, text: "no mid" } }, "999"),
    ).toBeNull();
    expect(normalizeMessaging({ sender, message: { text: "no mid" } }, null)).toBeNull();
  });
});

describe("normalizePayload", () => {
  it("collects comments and messages across entries", () => {
    const events = normalizePayload({
      entry: [
        {
          id: "999",
          changes: [
            {
              field: "comments",
              value: { id: "c1", text: "price?", media: { id: "med" }, from: { id: "5" } },
            },
          ],
          messaging: [{ sender, recipient, message: { mid: "m7", text: "hey" } }],
        },
      ],
    });
    expect(events.map((e) => e.trigger)).toEqual(["comment", "message"]);
    expect(events[0]).toMatchObject({ commentId: "c1", mediaId: "med" });
  });

  it("reads the comment id from Unified login payloads", () => {
    const events = normalizePayload({
      entry: [
        {
          id: "999",
          changes: [
            {
              field: "comments",
              value: { comment_id: "c2", text: "hi", from: { id: "5", username: "sara" } },
            },
          ],
        },
      ],
    });
    expect(events[0]).toMatchObject({ commentId: "c2", fromUsername: "sara" });
  });

  it("ignores garbage", () => {
    expect(normalizePayload(null)).toEqual([]);
    expect(normalizePayload({ entry: "x" })).toEqual([]);
  });
});
