import { describe, expect, it } from "vitest";

import { matchKeywords } from "../match";

describe("matchKeywords", () => {
  it("matches any keyword case-insensitively in contains mode", () => {
    expect(matchKeywords("What is the PRICE?", ["price"], "contains")).toBe(true);
    expect(matchKeywords("كم السعر؟", ["السعر", "price"], "contains")).toBe(true);
    expect(matchKeywords("مرحبا جميل", ["السعر", "price"], "contains")).toBe(false);
  });

  it("requires the whole text to equal a keyword in exact mode", () => {
    expect(matchKeywords("  Price ", ["price"], "exact")).toBe(true);
    expect(matchKeywords("price please", ["price"], "exact")).toBe(false);
  });

  it("matches everything when there are no usable keywords", () => {
    expect(matchKeywords("anything", [], "contains")).toBe(true);
    expect(matchKeywords("anything", ["  ", ""], "exact")).toBe(true);
  });
});

describe("Arabic-insensitive matching", () => {
  const keywords = [
    "مهتم",
    "مهتمة",
    "مهتمه",
    "مهتمين",
    "أبي",
    "ابغى",
    "تفاصيل",
    "التفاصيل",
    "كم السعر",
    "السعر",
    "كيف اسجل",
    "رابط",
  ];

  it("ignores diacritics, hamza forms, tatweel, spaces and punctuation", () => {
    expect(matchKeywords("مُهْتَمّ", keywords, "contains")).toBe(true);
    expect(matchKeywords("ابي اسجل", keywords, "contains")).toBe(true);
    expect(matchKeywords("إبغى", keywords, "contains")).toBe(true);
    expect(matchKeywords("ابـــي", keywords, "contains")).toBe(true);
    expect(matchKeywords("كم  السعر؟؟", keywords, "contains")).toBe(true);
    expect(matchKeywords("كيفاسجل", keywords, "contains")).toBe(true);
    expect(matchKeywords("مهتمة جداً 😍", keywords, "contains")).toBe(true);
  });

  it("finds a keyword inside a sentence", () => {
    expect(matchKeywords("والله حلو، أبغى أعرف كيف أسجل", keywords, "contains")).toBe(true);
    expect(matchKeywords("ارسل الرابط لو سمحت", keywords, "contains")).toBe(true);
  });

  it("does not match unrelated comments", () => {
    expect(matchKeywords("ما شاء الله 👏", keywords, "contains")).toBe(false);
    expect(matchKeywords("رائع", keywords, "contains")).toBe(false);
  });
});
