import { Instagram } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { useAccounts } from "@/lib/use-accounts";
import { cn } from "@/lib/utils";

// Picks the account broadcasts and new campaigns work on. Hidden until a
// second account is linked.
export function AccountSwitcher({ className }: { className?: string }) {
  const { t } = useI18n();
  const { accounts, selected, setSelectedId } = useAccounts();
  if (accounts.length < 2 || !selected) return null;

  return (
    <Select value={selected.id} onValueChange={setSelectedId}>
      <SelectTrigger
        aria-label={t("account.switcher")}
        className={cn("h-8 w-auto max-w-44 gap-2 text-sm", className)}
      >
        <Instagram className="size-4 shrink-0" aria-hidden="true" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {accounts.map((account) => (
          <SelectItem key={account.id} value={account.id}>
            <span dir="ltr">@{account.username}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
