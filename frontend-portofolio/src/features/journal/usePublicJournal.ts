import useSWR from "swr";
import { api } from "@/lib/axios";
import { statusOf } from "@/features/preview/preview";
import { JOURNAL_KEY, journalEntryKey } from "./api";
import type { JournalEntry, JournalListItem } from "./types";

/** published entries, newest first (live-updated via the websocket hub) */
export function useJournalList() {
  const { data, error, isLoading, mutate } = useSWR<{
    data: JournalListItem[];
  }>(JOURNAL_KEY);
  return { list: data?.data ?? [], error, isLoading, retry: () => mutate() };
}

/** one published entry with its body; `missing` = 404 */
export function useJournalEntry(slug?: string) {
  const { data, error, isLoading } = useSWR<{ data: JournalEntry }>(
    slug ? journalEntryKey(slug) : null,
    { shouldRetryOnError: false },
  );
  const status = (error as { response?: { status?: number } } | undefined)
    ?.response?.status;
  return {
    entry: data?.data,
    isLoading,
    missing: status === 404,
    error: error && status !== 404 ? error : undefined,
  };
}

/**
 * An entry by id from the admin API, drafts included (admin preview, needs
 * the admin session). `denied` = not signed in as admin.
 */
export function useJournalPreview(id: number | null) {
  const { data, error, isLoading } = useSWR<JournalEntry>(
    id ? `/api/admin/journal/${id}` : null,
    (url: string) =>
      api.get<{ data: JournalEntry }>(url).then((r) => r.data.data),
    { shouldRetryOnError: false, revalidateOnFocus: true },
  );
  const status = statusOf(error);
  return {
    entry: data,
    isLoading,
    missing: status === 404,
    denied: status === 401 || status === 403,
    error: error && status !== 404 ? error : undefined,
  };
}
