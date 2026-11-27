import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useSyncExternalStore } from "react";

import { type ConnectedAccount, listConnectedAccounts } from "@/lib/instagram.functions";

export const ACCOUNTS_QUERY_KEY = ["instagram-accounts"] as const;

// The account the dashboard works on (broadcasts, new campaigns). Per browser,
// so it lives in localStorage; storage can be blocked, so every access is guarded.
const STORAGE_KEY = "inauto.selected-account";
const listeners = new Set<() => void>();

function readSelectedId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function writeSelectedId(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Selection just won't persist.
  }
  listeners.forEach((listener) => listener());
}

export type AccountsState = {
  accounts: ConnectedAccount[];
  isPending: boolean;
  isError: boolean;
  // Chosen account; falls back to the first active one, then the first.
  selected: ConnectedAccount | null;
  setSelectedId: (id: string) => void;
};

export function useAccounts(): AccountsState {
  const fetchAccounts = useServerFn(listConnectedAccounts);
  const query = useQuery({ queryKey: ACCOUNTS_QUERY_KEY, queryFn: () => fetchAccounts() });
  const storedId = useSyncExternalStore(subscribe, readSelectedId, () => null);
  const setSelectedId = useCallback((id: string) => writeSelectedId(id), []);

  const accounts = query.data ?? [];
  const selected =
    accounts.find((a) => a.id === storedId) ??
    accounts.find((a) => a.status === "active") ??
    accounts[0] ??
    null;

  return {
    accounts,
    isPending: query.isPending,
    isError: query.isError,
    selected,
    setSelectedId,
  };
}
