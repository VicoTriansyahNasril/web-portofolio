import useSWR from "swr";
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
