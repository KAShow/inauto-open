// Minimal ar/en i18n: a context holding the language, a typed `t()` and the
// <html lang/dir> sync. The choice lives in localStorage; the inline script in
// __root sets dir before first paint so Arabic pages do not flash LTR.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { type DictKey, dictionaries } from "./i18n-dict";

export type Lang = "en" | "ar";
export const LANG_STORAGE_KEY = "inauto-lang";

// Runs in <head> before hydration (kept tiny and dependency-free).
export const LANG_BOOT_SCRIPT = `try{var l=localStorage.getItem("${LANG_STORAGE_KEY}");if(l==="ar"){document.documentElement.lang="ar";document.documentElement.dir="rtl"}}catch(e){}`;

type Vars = Record<string, string | number>;

type I18nValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: DictKey, vars?: Vars) => string;
  // For dynamic keys like `status.${row.status}`: falls back to the raw value.
  tOr: (key: string, fallback: string) => string;
  // Locale for dates/numbers (Arabic uses Latin digits for readability of ids/counts).
  locale: string;
};

const I18nContext = createContext<I18nValue | null>(null);

function readStoredLang(): Lang {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}

function format(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

function lookup(lang: Lang, key: string): string | undefined {
  const dict = dictionaries[lang] as Record<string, string>;
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // SSR renders English; the stored choice is applied on mount.
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    setLangState(readStoredLang());
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Private mode / blocked storage: the choice just won't persist.
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => format(dictionaries[lang][key], vars),
      tOr: (key, fallback) => lookup(lang, key) ?? fallback,
      locale: lang === "ar" ? "ar-u-nu-latn" : "en",
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// English fallback for trees rendered outside the provider (e.g. the root
// error boundary, which replaces the root component).
const FALLBACK: I18nValue = {
  lang: "en",
  setLang: () => {},
  t: (key, vars) => format(dictionaries.en[key], vars),
  tOr: (key, fallback) => lookup("en", key) ?? fallback,
  locale: "en",
};

export function useI18n(): I18nValue {
  return useContext(I18nContext) ?? FALLBACK;
}
