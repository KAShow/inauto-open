import { Languages } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Switches between English and Arabic; the label names the other language.
export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn("gap-1.5 text-muted-foreground hover:text-foreground", className)}
      lang={lang === "ar" ? "en" : "ar"}
      onClick={() => setLang(lang === "ar" ? "en" : "ar")}
    >
      <Languages aria-hidden="true" />
      {t("common.language")}
    </Button>
  );
}
