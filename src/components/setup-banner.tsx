import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { getSetupStatus } from "@/lib/setup.functions";

// Shown to the instance owner until the Setup page reports everything done.
export function SetupBanner() {
  const { t } = useI18n();
  const fetchStatus = useServerFn(getSetupStatus);
  const status = useQuery({ queryKey: ["setup-status"], queryFn: () => fetchStatus() });

  // A failed check still links to Setup, which explains the error.
  const incomplete = status.data?.isOwner === true && !status.data.complete;
  if (!incomplete && !status.isError) return null;

  return (
    <div
      role="status"
      className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
    >
      <TriangleAlert className="size-5 shrink-0 text-amber-600" aria-hidden="true" />
      <p className="flex-1 font-medium">{t("setup.bannerTitle")}</p>
      <Button asChild size="sm">
        <Link to="/dashboard/setup">{t("setup.bannerAction")}</Link>
      </Button>
    </div>
  );
}
