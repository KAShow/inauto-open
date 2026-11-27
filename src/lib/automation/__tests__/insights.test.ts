import { describe, expect, it } from "vitest";

import { mockInstagramProvider } from "../../instagram/mock.server";
import {
  agentSchema,
  buildLeadPrompt,
  buildTranscript,
  decideAiAction,
  heatRank,
  insightSchema,
} from "../insights";

describe("heatRank", () => {
  it("orders hot, warm, cold, then not analysed", () => {
    const heats = [null, "cold", "hot", "warm"];
    expect([...heats].sort((a, b) => heatRank(b) - heatRank(a))).toEqual([
      "hot",
      "warm",
      "cold",
      null,
    ]);
  });
});

describe("buildTranscript", () => {
  it("labels each author and message kind in Qatar time", () => {
    const transcript = buildTranscript([
      { author: "contact", kind: "comment", text: "PROMPT", created_at: "2026-10-09T09:00:00Z" },
      { author: "bot", kind: "text", text: "هلا 👋", created_at: "2026-10-09T09:00:40Z" },
      {
        author: "contact",
        kind: "quick_reply",
        text: "صانع محتوى",
        created_at: "2026-10-09T09:01:00Z",
      },
      { author: "contact", kind: "text", text: "كم السعر؟", created_at: "2026-10-09T09:02:00Z" },
      { author: "owner", kind: "text", text: "أرسل لك", created_at: "2026-10-09T09:05:00Z" },
    ]);
    const lines = transcript.split("\n");
    expect(lines[0]).toBe("[09/10/2026, 12:00] العميل: [تعليق على المنشور] PROMPT");
    expect(lines[1]).toContain("الأداة (رسالة آلية): هلا 👋");
    expect(lines[2]).toContain("العميل: [ضغط زر] صانع محتوى");
    expect(lines[4]).toContain("صاحب الحساب: أرسل لك");
  });

  it("says so when nothing is stored", () => {
    expect(buildTranscript([])).toBe("(no messages stored yet)");
  });
});

describe("buildLeadPrompt", () => {
  const base = {
    campaignName: "PROMPT",
    commentText: "PROMPT",
    commentedAt: "2026-10-09T09:00:00Z",
    tappedAt: null,
    answerText: null,
    messages: [],
  };

  it("includes the facts sheet verbatim", () => {
    const prompt = buildLeadPrompt({ ...base, facts: "السعر: 1200 ريال" });
    expect(prompt).toContain("<facts>\nالسعر: 1200 ريال\n</facts>");
    expect(prompt).toContain("tapped a button in the flow: no");
  });

  it("forbids specifics when the facts sheet is empty", () => {
    expect(buildLeadPrompt({ ...base, facts: "  " })).toContain(
      "<facts>(empty: state no date, time, place, price or link in any reply)</facts>",
    );
  });
});

describe("insightSchema", () => {
  const valid = {
    heat: "hot",
    heat_reason: "سأل عن السعر وموعد البداية",
    stage: "asking_price",
    concerns: ["price"],
    suggested_replies: ["هلا! السعر 1200 ريال", "حياك، أرسل لك الرابط"],
    next_step: "send_snoonu_link",
  };

  it("accepts a well-formed reading", () => {
    expect(insightSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects unknown values and empty suggestions", () => {
    expect(insightSchema.safeParse({ ...valid, heat: "boiling" }).success).toBe(false);
    expect(insightSchema.safeParse({ ...valid, suggested_replies: [] }).success).toBe(false);
    expect(insightSchema.safeParse({ ...valid, concerns: ["money"] }).success).toBe(false);
  });
});

describe("mock provider", () => {
  it("returns a message id for sends, like the Graph API", async () => {
    const dm = await mockInstagramProvider.sendDm("t", "ig", "user", { text: "hi" });
    const reply = await mockInstagramProvider.sendPrivateReplyToComment("t", "ig", "c1", {
      text: "hi",
    });
    expect(dm.messageId).toMatch(/^mock-mid-/);
    expect(reply.messageId).not.toBe(dm.messageId);
  });
});

describe("decideAiAction", () => {
  const output = {
    heat: "warm" as const,
    heat_reason: "سأل إذا الورشة تناسب المبتدئين",
    stage: "exploring" as const,
    concerns: ["experience" as const],
    suggested_replies: ["أكيد تناسبك"],
    next_step: "send_gift" as const,
    action: "reply" as const,
    reply_text: "أكيد تناسبك حتى لو تبدأ من الصفر 🙌",
    handoff_reason: "",
  };
  const room = { aiRepliesSoFar: 0, dailyUsed: 0, dailyLimit: 100 };

  it("sends the reply when the model answers a warm lead", () => {
    expect(decideAiAction(output, room)).toEqual({ send: "أكيد تناسبك حتى لو تبدأ من الصفر 🙌" });
  });

  it("follows the model's hand-off", () => {
    expect(
      decideAiAction({ ...output, action: "handoff", handoff_reason: "طلب خصم" }, room),
    ).toEqual({ handoff: "طلب خصم" });
  });

  it("always hands a hot lead to the owner, even if the model wrote a reply", () => {
    expect(decideAiAction({ ...output, heat: "hot", heat_reason: "يبي يسجّل" }, room)).toEqual({
      handoff: "يبي يسجّل",
    });
  });

  it("hands over on an empty reply or when a limit is reached", () => {
    expect(decideAiAction({ ...output, reply_text: "  " }, room)).toEqual({
      handoff: "empty_reply",
    });
    expect(decideAiAction(output, { ...room, aiRepliesSoFar: 6 })).toEqual({
      handoff: "ai_reply_limit",
    });
    expect(decideAiAction(output, { ...room, dailyUsed: 100 })).toEqual({
      handoff: "ai_daily_limit",
    });
  });
});

describe("agentSchema", () => {
  it("requires the action fields on top of the reading", () => {
    const reading = {
      heat: "cold",
      heat_reason: "مدح فقط",
      stage: "exploring",
      concerns: [],
      suggested_replies: ["شكراً لك"],
      next_step: "wait",
    };
    expect(agentSchema.safeParse(reading).success).toBe(false);
    expect(
      agentSchema.safeParse({ ...reading, action: "reply", reply_text: "حياك", handoff_reason: "" })
        .success,
    ).toBe(true);
  });
});
