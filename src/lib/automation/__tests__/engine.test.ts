import { describe, expect, it } from "vitest";

import { campaignTriggerType, isTokenError } from "../engine.server";

describe("isTokenError", () => {
  it("is true only for Meta error code 190", () => {
    expect(
      isTokenError(Object.assign(new Error("Error validating access token"), { code: 190 })),
    ).toBe(true);
  });

  it("ignores other errors, even when the text mentions expiry or OAuth", () => {
    expect(isTokenError(Object.assign(new Error("(#10) OAuthException"), { code: 10 }))).toBe(
      false,
    );
    expect(isTokenError(new Error("The reply window has expired"))).toBe(false);
    expect(isTokenError("expired")).toBe(false);
    expect(isTokenError(null)).toBe(false);
  });
});

describe("campaignTriggerType", () => {
  it("maps webhook triggers to the campaigns.trigger_type values", () => {
    expect(campaignTriggerType("comment")).toBe("comment");
    expect(campaignTriggerType("message")).toBe("dm");
    expect(campaignTriggerType("story_reply")).toBe("story_reply");
    expect(campaignTriggerType("story_mention")).toBe("story_mention");
    expect(campaignTriggerType("postback")).toBeNull();
  });
});
