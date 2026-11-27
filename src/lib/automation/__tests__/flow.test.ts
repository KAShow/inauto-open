import { describe, expect, it } from "vitest";

import {
  fillName,
  findStep,
  MAX_PUBLIC_REPLIES,
  parsePublicReplies,
  parseQuickReplyPayload,
  parseSteps,
  pickVariant,
  quickReplyPayload,
  splitReplyVariants,
  stepToMessage,
} from "../flow";

describe("parseSteps", () => {
  it("falls back to the legacy dm_text + dm_buttons shape", () => {
    const steps = parseSteps({
      dm_text: "Hi",
      dm_buttons: [{ title: "Shop", url: "https://x.test" }],
    });
    expect(steps).toEqual([
      { id: "start", text: "Hi", buttons: [{ title: "Shop", url: "https://x.test" }] },
    ]);
  });

  it("prefers explicit steps and drops malformed entries", () => {
    const steps = parseSteps({
      dm_text: "legacy",
      steps: [
        { id: "a", text: "A", quick_replies: [{ title: "Next", next: "b" }, { bad: true }] },
        { id: "b", text: "B" },
        { text: "no id" },
      ],
    });
    expect(steps.map((s) => s.id)).toEqual(["a", "b"]);
    expect(steps[0]?.quick_replies).toEqual([{ title: "Next", next: "b" }]);
  });

  it("returns nothing for empty actions", () => {
    expect(parseSteps({})).toEqual([]);
    expect(parseSteps(null)).toEqual([]);
    expect(parseSteps({ dm_text: "   " })).toEqual([]);
  });
});

describe("quick reply payloads", () => {
  it("round-trips campaign + step ids", () => {
    const payload = quickReplyPayload("camp-1", "step-2");
    expect(parseQuickReplyPayload(payload)).toEqual({ campaignId: "camp-1", stepId: "step-2" });
  });

  it("rejects foreign payloads", () => {
    expect(parseQuickReplyPayload("hello")).toBeNull();
    expect(parseQuickReplyPayload("qr:only-one")).toBeNull();
    expect(parseQuickReplyPayload("xx:a:b")).toBeNull();
  });
});

describe("stepToMessage", () => {
  const steps = parseSteps({
    steps: [
      {
        id: "start",
        text: "Pick one",
        buttons: [{ title: "Site", url: "https://x.test" }],
        quick_replies: [
          { title: "Prices", next: "prices" },
          { title: "Missing", next: "nope" },
          { title: "  ", next: "prices" },
        ],
      },
      { id: "prices", text: "From 10 BHD" },
    ],
  });

  it("only emits quick replies that point to existing steps", () => {
    const message = stepToMessage(findStep(steps, "start")!, steps, "camp");
    expect(message.text).toBe("Pick one");
    expect(message.buttons).toEqual([{ title: "Site", url: "https://x.test" }]);
    expect(message.quick_replies).toEqual([{ title: "Prices", payload: "qr:camp:prices" }]);
  });

  it("omits empty collections", () => {
    const message = stepToMessage(findStep(steps, "prices")!, steps, "camp");
    expect(message).toEqual({ text: "From 10 BHD" });
  });
});

describe("fillName", () => {
  it("replaces {name} and {الاسم} with the username", () => {
    expect(fillName("هلا {الاسم} 👋", "sara")).toBe("هلا sara 👋");
    expect(fillName("Hi {name}, and again {name}", "sara")).toBe("Hi sara, and again sara");
  });

  it("drops the token and its joining space when the name is unknown", () => {
    expect(fillName("هلا {الاسم} 👋", null)).toBe("هلا 👋");
    expect(fillName("{name} hello", undefined)).toBe("hello");
    expect(fillName("line one\n{الاسم} line two", "  ")).toBe("line one\nline two");
  });

  it("leaves text without tokens untouched", () => {
    expect(fillName("  {other} stays ", null)).toBe("  {other} stays ");
  });
});

describe("splitReplyVariants", () => {
  it("keeps one trimmed variant per non-empty line, capped", () => {
    expect(splitReplyVariants(" a \n\n b\n")).toEqual(["a", "b"]);
    const many = Array.from({ length: MAX_PUBLIC_REPLIES + 3 }, (_, i) => `r${i}`).join("\n");
    expect(splitReplyVariants(many)).toHaveLength(MAX_PUBLIC_REPLIES);
  });
});

describe("parsePublicReplies", () => {
  it("prefers public_replies and skips blanks", () => {
    expect(parsePublicReplies({ public_replies: ["a", " ", 3, "b"], public_reply: "x" })).toEqual([
      "a",
      "b",
    ]);
  });

  it("falls back to the legacy public_reply string, kept whole", () => {
    expect(parsePublicReplies({ public_reply: "one\ntwo" })).toEqual(["one\ntwo"]);
    expect(parsePublicReplies({ public_replies: [], public_reply: "x" })).toEqual(["x"]);
    expect(parsePublicReplies({})).toEqual([]);
    expect(parsePublicReplies(null)).toEqual([]);
  });
});

describe("pickVariant", () => {
  it("picks by the random draw and never runs past the end", () => {
    expect(pickVariant(["a", "b", "c"], () => 0)).toBe("a");
    expect(pickVariant(["a", "b", "c"], () => 0.5)).toBe("b");
    expect(pickVariant(["a", "b", "c"], () => 0.9999)).toBe("c");
    expect(pickVariant(["a", "b"], () => 1)).toBe("b");
    expect(pickVariant([], () => 0)).toBeUndefined();
  });
});
