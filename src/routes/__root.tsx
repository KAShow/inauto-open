import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  type ErrorComponentProps,
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { ArrowLeft, RotateCw, TriangleAlert, Zap } from "lucide-react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { I18nProvider, LANG_BOOT_SCRIPT, useI18n } from "../lib/i18n";

// Small inline brand tile (kept local so the root bundle does not pull in the app header).
function RootBrandMark() {
  return (
    <span
      aria-hidden="true"
      className="bg-brand-gradient inline-flex size-12 items-center justify-center rounded-xl text-white shadow-md"
    >
      <Zap className="size-6 fill-current" strokeWidth={1.5} />
    </span>
  );
}

const primaryBtn =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const outlineBtn =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-input bg-background px-5 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <main className="bg-hero-glow flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md text-center">
        <RootBrandMark />
        <p className="text-brand-gradient mt-8 text-7xl font-semibold tracking-tight">404</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
          {t("notFound.title")}
        </h1>
        <p className="mt-2 text-muted-foreground">{t("notFound.desc")}</p>
        <div className="mt-8">
          <Link to="/" className={primaryBtn}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("common.goHome")}
          </Link>
        </div>
      </div>
    </main>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const { t } = useI18n();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main className="bg-hero-glow flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <TriangleAlert className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">
          {t("error.title")}
        </h1>
        <p className="mt-2 text-muted-foreground">{t("error.desc")}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className={primaryBtn}
          >
            <RotateCw className="size-4" aria-hidden="true" />
            {t("common.tryAgain")}
          </button>
          <a href="/" className={outlineBtn}>
            {t("common.goHome")}
          </a>
        </div>
      </div>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "InAuto" },
      { name: "description", content: "InAuto — Instagram automation" },
      { name: "author", content: "InAuto" },
      { property: "og:title", content: "InAuto" },
      { property: "og:description", content: "InAuto — Instagram automation" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      // Inter for Latin text, IBM Plex Sans Arabic for Arabic (see styles.css).
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets lang/dir from the saved language before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: LANG_BOOT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <I18nProvider>
        <Outlet />
      </I18nProvider>
    </QueryClientProvider>
  );
}
