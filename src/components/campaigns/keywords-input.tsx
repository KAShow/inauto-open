import { X } from "lucide-react";
import { useState } from "react";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const MAX_KEYWORDS = 50;
const MAX_KEYWORD_LENGTH = 80;

// Tag-style input for campaign keywords. Enter or comma commits the draft;
// pasting "a, b, c" adds all three. Blurring also commits so nothing typed is
// lost when the user clicks Save straight away.
export function KeywordsInput({
  id,
  value,
  onChange,
  describedBy,
}: {
  id: string;
  value: string[];
  onChange: (keywords: string[]) => void;
  describedBy?: string;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");

  function commit(raw: string) {
    const incoming = raw
      .split(",")
      .map((k) => k.trim().slice(0, MAX_KEYWORD_LENGTH))
      .filter((k) => k !== "");
    if (incoming.length === 0) {
      setDraft("");
      return;
    }
    const next = [...value];
    for (const keyword of incoming) {
      const exists = next.some((k) => k.toLowerCase() === keyword.toLowerCase());
      if (!exists && next.length < MAX_KEYWORDS) next.push(keyword);
    }
    onChange(next);
    setDraft("");
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <div
      className={cn(
        "flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1.5 shadow-sm transition-colors",
        "focus-within:outline-none focus-within:ring-1 focus-within:ring-ring",
      )}
    >
      {value.map((keyword, index) => (
        <span
          key={`${keyword}-${index}`}
          className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary py-0.5 ps-2 pe-1 text-xs font-medium text-secondary-foreground"
        >
          <span className="truncate" dir="auto">
            {keyword}
          </span>
          <button
            type="button"
            onClick={() => removeAt(index)}
            className="rounded-sm p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label={t("editor.removeKeyword", { keyword })}
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        dir="auto"
        aria-describedby={describedBy}
        placeholder={value.length === 0 ? t("editor.keywordsPlaceholder") : undefined}
        className="min-w-[8rem] flex-1 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-muted-foreground"
        onChange={(e) => {
          const next = e.target.value;
          if (next.includes(",") || next.includes("،")) commit(next.replace(/،/g, ","));
          else setDraft(next);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
            removeAt(value.length - 1);
          }
        }}
        onBlur={() => commit(draft)}
      />
    </div>
  );
}
