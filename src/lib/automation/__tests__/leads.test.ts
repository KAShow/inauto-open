import { describe, expect, it } from "vitest";

import {
  classifyAnswer,
  isStopMessage,
  parseLeadMode,
  parseReplyDelay,
  randomDelayMs,
} from "../leads";

describe("isStopMessage", () => {
  it("stops on إيقاف anywhere and on a bare لا", () => {
    expect(isStopMessage("إيقاف")).toBe(true);
    expect(isStopMessage("ابي ايقاف الرسائل")).toBe(true);
    expect(isStopMessage("لا")).toBe(true);
    expect(isStopMessage(" لا. ")).toBe(true);
    expect(isStopMessage("لاَ")).toBe(true);
  });

  it("does not treat an answer that starts with لا as a stop", () => {
    expect(isStopMessage("لا، لموظفين")).toBe(false);
    expect(isStopMessage("لي شخصياً")).toBe(false);
    expect(isStopMessage("الله")).toBe(false);
  });
});

describe("classifyAnswer", () => {
  it("reads personal and staff answers", () => {
    expect(classifyAnswer("لي شخصياً")).toBe("personal");
    expect(classifyAnswer("أنا")).toBe("personal");
    expect(classifyAnswer("لموظفين عندي")).toBe("employees");
    expect(classifyAnswer("لشركتي، 3 أشخاص")).toBe("employees");
    expect(classifyAnswer("للفريق")).toBe("employees");
  });

  it("returns null when unclear", () => {
    expect(classifyAnswer("كم المدة؟")).toBeNull();
    expect(classifyAnswer("")).toBeNull();
  });
});

describe("lead options", () => {
  it("parses lead mode and the reply delay", () => {
    expect(parseLeadMode({ lead_mode: true })).toBe(true);
    expect(parseLeadMode({ lead_mode: "yes" })).toBe(false);
    expect(parseReplyDelay({ reply_delay: { min: 20, max: 60 } })).toEqual({ min: 20, max: 60 });
    expect(parseReplyDelay({ reply_delay: { min: 60, max: 20 } })).toEqual({ min: 20, max: 60 });
    expect(parseReplyDelay({ reply_delay: { min: 0, max: 0 } })).toBeNull();
    expect(parseReplyDelay({})).toBeNull();
  });

  it("picks a delay inside the range", () => {
    const delay = { min: 20, max: 60 };
    expect(randomDelayMs(delay, () => 0)).toBe(20_000);
    expect(randomDelayMs(delay, () => 0.999999)).toBe(60_000);
    expect(randomDelayMs(null)).toBe(0);
  });
});
