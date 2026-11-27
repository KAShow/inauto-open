import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";

import { BrandLogo } from "@/components/app-header";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Instagram Automation" },
      {
        name: "description",
        content: "Sign in or create an account to manage your Instagram Automation campaigns.",
      },
      { property: "og:title", content: "Sign in — Instagram Automation" },
      {
        property: "og:description",
        content: "Sign in or create an account to manage your Instagram Automation campaigns.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "reset";

function AuthPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);

    try {
      if (mode === "reset") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setNotice(t("auth.resetSent"));
      } else if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          navigate({ to: "/dashboard", replace: true });
        } else {
          setNotice(t("auth.confirmEmail"));
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        navigate({ to: "/dashboard", replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("auth.genericError"));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="bg-hero-glow relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <LanguageToggle className="absolute end-4 top-4" />
      <Link to="/" aria-label={t("nav.home")} className="mb-8 rounded-md">
        <BrandLogo showBeta />
      </Link>
      <Card className="w-full max-w-sm shadow-lg">
        <CardHeader className="space-y-2 pb-4">
          <CardTitle className="text-xl">
            {mode === "signin"
              ? t("auth.signIn")
              : mode === "signup"
                ? t("auth.createAccount")
                : t("auth.resetTitle")}
          </CardTitle>
          <CardDescription>
            {mode === "signin"
              ? t("auth.signInDesc")
              : mode === "signup"
                ? t("auth.signUpDesc")
                : t("auth.resetDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="email">{t("auth.email")}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                dir="ltr"
                className="h-10 text-start rtl:text-end"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {mode !== "reset" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="password">{t("auth.password")}</Label>
                  {mode === "signin" ? (
                    <button
                      type="button"
                      className="rounded-sm text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      onClick={() => {
                        setMode("reset");
                        setError(null);
                        setNotice(null);
                      }}
                    >
                      {t("auth.forgot")}
                    </button>
                  ) : null}
                </div>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                  minLength={6}
                  dir="ltr"
                  className="h-10 text-start rtl:text-end"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
            {notice ? (
              <p
                role="status"
                className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground"
              >
                {notice}
              </p>
            ) : null}

            <Button type="submit" className="h-10 w-full" disabled={pending}>
              {pending
                ? t("auth.wait")
                : mode === "signin"
                  ? t("auth.signIn")
                  : mode === "signup"
                    ? t("auth.signUp")
                    : t("auth.sendReset")}
            </Button>
          </form>

          <div className="mt-6 border-t pt-4 text-center text-sm">
            <button
              type="button"
              className="rounded-sm font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError(null);
                setNotice(null);
              }}
            >
              {mode === "signin" ? t("auth.needAccount") : t("auth.haveAccount")}
            </button>
          </div>
        </CardContent>
      </Card>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        {t("common.backHome")}
      </Link>
    </main>
  );
}
