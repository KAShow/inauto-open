import { describe, expect, it } from "vitest";

import {
  HEARTBEAT_MAX_AGE_MS,
  isRecentRun,
  lovableJobsMessage,
  scheduledJobsSql,
} from "../scheduled-jobs";

describe("lovableJobsMessage", () => {
  it("lists every cron route at this instance's address", () => {
    const text = lovableJobsMessage("https://my-app.lovable.app");
    for (const path of ["send-queued", "analyze", "refresh-tokens", "cleanup"]) {
      expect(text).toContain(`https://my-app.lovable.app/api/public/cron/${path}`);
    }
    expect(() => lovableJobsMessage("https://x.app/evil")).toThrow();
  });
});

describe("scheduledJobsSql", () => {
  it("schedules the three jobs against this instance", () => {
    const sql = scheduledJobsSql("https://my-app.example.com");
    expect(sql).toContain("'inauto-send-queued'");
    expect(sql).toContain("'inauto-refresh-instagram-tokens'");
    expect(sql).toContain("'inauto-cleanup'");
    expect(sql).toContain("url := 'https://my-app.example.com/api/public/cron/send-queued'");
    expect(sql).toContain("url := 'https://my-app.example.com/api/public/cron/refresh-tokens'");
  });

  it("refuses anything that is not a bare https origin", () => {
    for (const bad of [
      "http://example.com",
      "https://example.com/",
      "https://example.com/path",
      "https://example.com'; DROP TABLE x; --",
      "",
    ]) {
      expect(() => scheduledJobsSql(bad)).toThrow();
    }
  });
});

describe("isRecentRun", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");

  it("is true only for a run inside the window", () => {
    expect(isRecentRun(new Date(now - 60_000).toISOString(), now)).toBe(true);
    expect(isRecentRun(new Date(now - HEARTBEAT_MAX_AGE_MS - 1).toISOString(), now)).toBe(false);
    expect(isRecentRun(null, now)).toBe(false);
  });
});
