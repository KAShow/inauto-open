import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut, Menu, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AccountSwitcher } from "@/components/account-switcher";
import { LanguageToggle } from "@/components/language-toggle";
import { supabase } from "@/integrations/supabase/client";
import type { DictKey } from "@/lib/i18n-dict";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/dashboard", label: "nav.dashboard" },
  { to: "/dashboard/campaigns", label: "nav.campaigns" },
  { to: "/dashboard/leads", label: "nav.leads" },
  { to: "/dashboard/broadcasts", label: "nav.broadcasts" },
  { to: "/dashboard/contacts", label: "nav.contacts" },
  { to: "/dashboard/activity", label: "nav.activity" },
  { to: "/dashboard/settings/instagram", label: "nav.settings" },
] as const satisfies readonly { to: string; label: DictKey }[];

// Gradient logo tile. Decorative: pair it with the wordmark or an aria-label.
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-brand-gradient inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5",
        className,
      )}
    >
      <Zap className="size-[55%] fill-current" strokeWidth={1.5} />
    </span>
  );
}

// Mark + wordmark (+ optional Beta pill), used by the header and public pages.
export function BrandLogo({
  showBeta = false,
  className,
}: {
  showBeta?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark />
      <span className="text-[15px] font-semibold tracking-tight text-foreground" dir="ltr">
        InAuto
      </span>
      {showBeta ? (
        <span className="rounded-full border border-primary/20 bg-accent px-2 py-0.5 text-[11px] font-medium leading-none text-accent-foreground">
          {t("nav.beta")}
        </span>
      ) : null}
    </span>
  );
}

export function AppHeader() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t, lang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleSignOut() {
    setMenuOpen(false);
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-6">
        <Link to="/dashboard" aria-label={t("nav.home")} className="rounded-md">
          <BrandLogo showBeta />
        </Link>

        <nav aria-label={t("nav.main")} className="ms-4 hidden flex-1 items-center gap-1 lg:flex">
          {LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              activeOptions={{ exact: link.to === "/dashboard" }}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              activeProps={{
                className: "bg-secondary !text-foreground font-medium",
                "aria-current": "page",
              }}
            >
              {t(link.label)}
            </Link>
          ))}
        </nav>

        <div className="ms-auto hidden items-center gap-1 lg:flex">
          <AccountSwitcher />
          <LanguageToggle />
          <Button variant="ghost" size="sm" onClick={handleSignOut}>
            <LogOut className="rtl:rotate-180" aria-hidden="true" />
            {t("nav.logout")}
          </Button>
        </div>

        {/* Below lg: everything collapses into a side sheet on the inline-end side. */}
        <div className="ms-auto flex items-center gap-1 lg:hidden">
          <AccountSwitcher className="max-w-32" />
          <LanguageToggle />
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={t("nav.menu")}>
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side={lang === "ar" ? "left" : "right"}
              className="flex w-72 flex-col gap-0 p-0"
              aria-describedby={undefined}
            >
              <div className="flex h-14 items-center border-b ps-5 pe-12 rtl:ps-12 rtl:pe-5">
                <SheetTitle asChild>
                  <span>
                    <BrandLogo showBeta />
                  </span>
                </SheetTitle>
              </div>
              <nav aria-label={t("nav.main")} className="flex flex-col gap-1 p-3">
                {LINKS.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    activeOptions={{ exact: link.to === "/dashboard" }}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    activeProps={{
                      className: "bg-secondary !text-foreground font-medium",
                      "aria-current": "page",
                    }}
                  >
                    {t(link.label)}
                  </Link>
                ))}
              </nav>
              <div className="mt-auto border-t p-3">
                <Button variant="outline" className="w-full justify-start" onClick={handleSignOut}>
                  <LogOut className="rtl:rotate-180" aria-hidden="true" />
                  {t("nav.logout")}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
