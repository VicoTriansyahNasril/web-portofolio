import { api } from "@/lib/axios";
import { VisitorSummary, VisitorDetail, PresenceEntry } from "../types";

/** SWR key; the server broadcasts it whenever presence changes */
export const PRESENCE_KEY = "/api/admin/analytics/presence";

export const analyticsAPI = {
  getSummaries: async (): Promise<VisitorSummary[]> => {
    const { data } = await api.get<VisitorSummary[]>(
      "/api/admin/analytics/visitors",
    );
    return Array.isArray(data) ? data : [];
  },
  getPresence: async (): Promise<PresenceEntry[]> => {
    const { data } = await api.get<{ data: PresenceEntry[] }>(PRESENCE_KEY);
    return data.data ?? [];
  },
  getDetail: async (hash: string): Promise<VisitorDetail> => {
    const { data } = await api.get<VisitorDetail>(
      `/api/admin/analytics/visitors/${hash}`,
    );
    return data;
  },
};
