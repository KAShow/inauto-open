import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Search, Users, X } from "lucide-react";
import { useState } from "react";

import { AppHeader } from "@/components/app-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { RelativeTime } from "@/components/common/relative-time";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type Contact, listContacts } from "@/lib/activity.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/dashboard/contacts")({
  head: () => ({
    meta: [{ title: "Contacts — InAuto" }],
  }),
  component: ContactsPage,
});

function ContactsPage() {
  const { t } = useI18n();
  const fetchContacts = useServerFn(listContacts);
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: () => fetchContacts() });
  const [query, setQuery] = useState("");

  const all = contacts.data ?? [];
  const needle = query.trim().toLowerCase().replace(/^@/, "");
  const filtered =
    needle === ""
      ? all
      : all.filter(
          (c) =>
            (c.username ?? "").toLowerCase().includes(needle) ||
            c.igsid.toLowerCase().includes(needle),
        );

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader title={t("contacts.title")} description={t("contacts.desc")} />

        {contacts.isPending ? (
          <ContactsSkeleton />
        ) : contacts.isError ? (
          <Card className="p-6">
            <p className="text-sm text-destructive" role="alert">
              {t("contacts.loadError")}
            </p>
          </Card>
        ) : all.length === 0 ? (
          <EmptyState
            icon={Users}
            title={t("contacts.emptyTitle")}
            description={t("contacts.empty")}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("contacts.search")}
                  aria-label={t("contacts.search")}
                  className="ps-9 pe-9"
                />
                {query !== "" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute end-1 top-1/2 size-7 -translate-y-1/2"
                    onClick={() => setQuery("")}
                    aria-label={t("contacts.clearSearch")}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
                {t("contacts.count", { count: filtered.length })}
              </p>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title={t("contacts.noResults", { query: query.trim() })}
                action={
                  <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                    {t("contacts.clearSearch")}
                  </Button>
                }
              />
            ) : (
              <Card className="overflow-hidden">
                {/* Wide screens: table. */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="ps-4">{t("contacts.username")}</TableHead>
                        <TableHead>{t("contacts.igsid")}</TableHead>
                        <TableHead>{t("contacts.account")}</TableHead>
                        <TableHead className="pe-4 text-end">{t("contacts.lastSeen")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((contact) => (
                        <TableRow key={contact.id}>
                          <TableCell className="ps-4">
                            <ContactIdentity contact={contact} />
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {contact.igsid}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {contact.account_username ? `@${contact.account_username}` : "—"}
                          </TableCell>
                          <TableCell className="pe-4 text-end text-muted-foreground">
                            <RelativeTime value={contact.last_seen_at} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile: stacked rows. */}
                <ul className="divide-y md:hidden">
                  {filtered.map((contact) => (
                    <li key={contact.id} className="flex items-start gap-3 p-4">
                      <Avatar name={contact.username} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate text-sm font-medium">
                            {contact.username ? `@${contact.username}` : "—"}
                          </p>
                          <RelativeTime
                            value={contact.last_seen_at}
                            className="shrink-0 text-xs text-muted-foreground"
                          />
                        </div>
                        <p className="truncate font-mono text-xs text-muted-foreground">
                          {contact.igsid}
                        </p>
                        {contact.account_username ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {t("contacts.via", { account: contact.account_username })}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function ContactIdentity({ contact }: { contact: Contact }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar name={contact.username} />
      <span className="truncate font-medium">
        {contact.username ? `@${contact.username}` : "—"}
      </span>
    </div>
  );
}

function Avatar({ name }: { name: string | null }) {
  const initial = name ? name.charAt(0).toUpperCase() : "?";
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground uppercase"
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

function ContactsSkeleton() {
  const { t } = useI18n();
  return (
    <div className="space-y-4" aria-busy="true">
      <span className="sr-only">{t("common.loading")}</span>
      <Skeleton className="h-9 w-full sm:max-w-xs" />
      <Card className="divide-y">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="size-8 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-48 max-w-full" />
            </div>
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </Card>
    </div>
  );
}
