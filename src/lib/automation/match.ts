// Pure keyword matching (no server-only imports, safe for tests and client).
export type MatchMode = "contains" | "exact";

const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
const PUNCTUATION = /[\s\p{P}\p{S}]+/gu;

// Folds the spellings people actually type into one form: no diacritics or
// tatweel, hamza seats and alef forms -> ا, ة -> ه, ى -> ي, and no spaces or
// punctuation. "أبـي" / "ابي" / "اَبي" and "كم السعر؟" / "كمالسعر" compare equal.
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .replace(TASHKEEL, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLocaleLowerCase()
    .replace(PUNCTUATION, "");
}

export function matchKeywords(text: string, keywords: string[], matchMode: MatchMode): boolean {
  const keys = keywords.map(normalizeForMatch).filter((k) => k !== "");
  if (keys.length === 0) return true;
  const normalized = normalizeForMatch(text);
  if (matchMode === "exact") return keys.includes(normalized);
  return keys.some((k) => normalized.includes(k));
}
