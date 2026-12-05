import { api } from "@/lib/axios";
import type { JournalEntry, JournalInput, JournalListItem } from "./types";

/** SWR keys (also the paths the websocket hub broadcasts on change) */
export const JOURNAL_KEY = "/api/journal";
export const journalEntryKey = (slug: string) => `/api/journal/${slug}`;

type Wrapped<T> = { data: T };

export const journalAPI = {
  getAdmin: async (): Promise<JournalEntry[]> => {
    const { data } =
      await api.get<Wrapped<JournalEntry[]>>("/api/admin/journal");
    return data.data ?? [];
  },
  create: async (payload: JournalInput): Promise<JournalEntry> => {
    const { data } = await api.post<Wrapped<JournalEntry>>(
      "/api/admin/journal",
      payload,
    );
    return data.data;
  },
  update: async (id: number, payload: JournalInput): Promise<JournalEntry> => {
    const { data } = await api.put<Wrapped<JournalEntry>>(
      `/api/admin/journal/${id}`,
      payload,
    );
    return data.data;
  },
  delete: async (id: number): Promise<void> => {
    await api.delete(`/api/admin/journal/${id}`);
  },
};

export type { JournalEntry, JournalListItem };
