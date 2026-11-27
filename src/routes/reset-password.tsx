import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { BrandLogo } from "@/components/app-header";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

// Landing page of the password-reset email. Supabase turns the link into a
// recovery session; the user then picks a new password.
export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [{ title: "Choose a new password — InAuto" }],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data: current }) => {
      if (current.session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    navigate({ to: "/dashboard", replace: true });
  }

  return (
    <main className="bg-hero-glow relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <LanguageToggle className="absolute end-4 top-4" />
      <Link to="/" aria-label={t("nav.home")} className="mb-8 rounded-md">
        <BrandLogo showBeta />
      </Link>
      <Card className="w-full max-w-sm shadow-lg">
        <CardHeader className="space-y-2 pb-4">
          <CardTitle className="text-xl">{t("reset.title")}</CardTitle>
          <CardDescription>{ready ? t("reset.ready") : t("reset.notReady")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="new-password">{t("reset.newPassword")}</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                disabled={!ready}
                dir="ltr"
                className="h-10 text-start rtl:text-end"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {error ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-10 w-full" disabled={!ready || pending}>
              {pending ? t("common.saving") : t("reset.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
