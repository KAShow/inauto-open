import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  CircleDashed,
  Hash,
  Link2,
  Megaphone,
  MessagesSquare,
  PenLine,
  Rocket,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { BrandLogo } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { ContactLink } from "@/components/contact-link";
import { LanguageToggle } from "@/components/language-toggle";
import type { DictKey } from "@/lib/i18n-dict";
import { useI18n } from "@/lib/i18n";
import { CONTACT, SITE } from "@/site.config";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "InAuto — Instagram automation" },
      {
        name: "description",
        content:
          "InAuto is a lightweight ManyChat alternative for Instagram: connect your account, automate comment-to-DM replies, and track every conversation. Sign in to get started.",
      },
      { property: "og:title", content: "InAuto — Instagram automation" },
      {
        property: "og:description",
        content:
          "Connect Instagram, automate comment-to-DM replies and keyword auto-replies, and track every conversation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: MessagesSquare, title: "landing.fCommentTitle", desc: "landing.fCommentDesc" },
  { icon: CircleDashed, title: "landing.fStoryTitle", desc: "landing.fStoryDesc" },
  { icon: Hash, title: "landing.fKeywordTitle", desc: "landing.fKeywordDesc" },
  { icon: Workflow, title: "landing.fFlowsTitle", desc: "landing.fFlowsDesc" },
  { icon: Megaphone, title: "landing.fBroadcastsTitle", desc: "landing.fBroadcastsDesc" },
  { icon: Activity, title: "landing.fActivityTitle", desc: "landing.fActivityDesc" },
] as const satisfies readonly { icon: LucideIcon; title: DictKey; desc: DictKey }[];

const STEPS = [
  { icon: Link2, title: "landing.step1Title", desc: "landing.step1Desc" },
  { icon: PenLine, title: "landing.step2Title", desc: "landing.step2Desc" },
  { icon: Rocket, title: "landing.step3Title", desc: "landing.step3Desc" },
] as const satisfies readonly { icon: LucideIcon; title: DictKey; desc: DictKey }[];

function Index() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <Hero />

        <section id="features" className="scroll-mt-16 border-t bg-muted/40 py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-6">
            <SectionHeading
              eyebrow={t("landing.featuresEyebrow")}
              title={t("landing.featuresTitle")}
              desc={t("landing.featuresDesc")}
            />
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, desc }) => (
                <li
                  key={title}
                  className="rounded-xl border bg-card p-6 shadow-xs transition-shadow hover:shadow-md"
                >
                  <span className="inline-flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold text-foreground">{t(title)}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t(desc)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how" className="scroll-mt-16 border-t py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-6">
            <SectionHeading eyebrow={t("landing.howEyebrow")} title={t("landing.howTitle")} />
            <ol className="mt-12 grid gap-8 md:grid-cols-3">
              {STEPS.map(({ icon: Icon, title, desc }, index) => (
                <li key={title} className="relative">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                      {index + 1}
                    </span>
                    <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-semibold text-foreground">{t(title)}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t(desc)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="px-6 pb-20 sm:pb-24">
          <div className="mx-auto max-w-5xl rounded-2xl border bg-border p-px shadow-sm">
            <div className="rounded-[calc(1rem-1px)] bg-card px-6 py-12 text-center sm:px-12">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {t("landing.ctaTitle")}
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-muted-foreground">{t("landing.ctaDesc")}</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Button asChild size="lg" className="px-6">
                  <Link to="/auth">
                    {t("landing.getStarted")}
                    <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-6">
        <Link to="/" aria-label={t("nav.home")} className="rounded-md">
          <BrandLogo />
        </Link>
        <nav className="ms-6 hidden items-center gap-1 text-sm md:flex">
          <a
            href="#features"
            className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("landing.navFeatures")}
          </a>
          <a
            href="#how"
            className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("landing.navHow")}
          </a>
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <LanguageToggle />
          <Button asChild variant="ghost" size="sm">
            <Link to="/auth">{t("landing.signIn")}</Link>
          </Button>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link to="/auth">{t("landing.getStarted")}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  const { t } = useI18n();
  return (
    <section className="bg-hero-glow relative overflow-hidden">
      <div className="mx-auto max-w-5xl px-6 pt-16 pb-20 text-center sm:pt-24 sm:pb-24">
        <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
          <span className="bg-brand-gradient size-1.5 rounded-full" aria-hidden="true" />
          {t("landing.badge")}
        </span>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-6xl sm:leading-[1.05]">
          {t("landing.heroTitleA")}{" "}
          <span className="text-brand-gradient">{t("landing.heroTitleB")}</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
          {t("landing.tagline")}
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" className="px-6">
            <Link to="/auth">
              {t("landing.getStarted")}
              <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="px-6">
            <Link to="/dashboard">{t("landing.dashboard")}</Link>
          </Button>
        </div>
        <p className="mt-5 text-xs text-muted-foreground">{t("landing.heroNote")}</p>

        <HeroIllustration />
      </div>
    </section>
  );
}

// Abstract, text-free sketch of a comment turning into a DM with quick replies.
function HeroIllustration() {
  return (
    <div aria-hidden="true" className="mx-auto mt-16 max-w-3xl">
      <div className="rounded-2xl border bg-card/80 p-2 shadow-lg backdrop-blur">
        <div className="flex items-center gap-1.5 px-3 py-2">
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
        </div>
        <div className="grid items-center gap-4 rounded-xl border bg-background p-5 sm:grid-cols-[1fr_auto_1fr] sm:p-8">
          <div className="rounded-xl border bg-card p-4 text-start shadow-xs">
            <div className="flex items-center gap-3">
              <span className="size-8 shrink-0 rounded-full bg-muted" />
              <div className="flex-1 space-y-2">
                <span className="block h-2 w-20 rounded-full bg-muted-foreground/30" />
                <span className="block h-2 w-full rounded-full bg-muted" />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-muted-foreground">
              <MessagesSquare className="size-4" />
              <span className="block h-2 w-16 rounded-full bg-muted" />
            </div>
          </div>

          <div className="flex justify-center">
            <span className="bg-brand-gradient inline-flex size-10 items-center justify-center rounded-full text-white shadow-md ring-4 ring-background">
              <Zap className="size-5 fill-current" strokeWidth={1.5} />
            </span>
          </div>

          <div className="space-y-2.5 text-start">
            <div className="bg-brand-gradient ms-auto w-4/5 rounded-2xl rounded-ee-md p-3.5 shadow-sm">
              <span className="block h-2 w-full rounded-full bg-white/70" />
              <span className="mt-2 block h-2 w-2/3 rounded-full bg-white/50" />
            </div>
            <div className="flex justify-end gap-2">
              <span className="h-7 w-16 rounded-full border border-primary/30 bg-accent" />
              <span className="h-7 w-20 rounded-full border border-primary/30 bg-accent" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  desc,
}: {
  eyebrow: string;
  title: string;
  desc?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
        {title}
      </h2>
      {desc ? <p className="mt-4 text-muted-foreground">{desc}</p> : null}
    </div>
  );
}

function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row">
        <BrandLogo />
        <div className="space-y-1 text-center text-xs">
          <p>{t("landing.footerRights", { year: new Date().getFullYear() })}</p>
          {CONTACT ? (
            <p>
              {t("landing.footerOwner", { operator: SITE.operatorName || "InAuto", email: "" })}
              <ContactLink />
            </p>
          ) : null}
          {SITE.sourceCodeUrl ? (
            <p>
              <a href={SITE.sourceCodeUrl} className="underline-offset-4 hover:underline">
                {t("landing.sourceCode")}
              </a>
            </p>
          ) : null}
        </div>
        <nav className="flex items-center gap-4 text-xs">
          <Link to="/privacy" className="rounded-sm transition-colors hover:text-foreground">
            {t("landing.privacy")}
          </Link>
          <Link to="/terms" className="rounded-sm transition-colors hover:text-foreground">
            {t("landing.terms")}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
