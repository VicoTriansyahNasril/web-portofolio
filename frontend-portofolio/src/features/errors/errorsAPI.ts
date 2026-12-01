import { api } from "@/lib/axios";

export interface ErrorReport {
  id: number;
  source: "client" | "server";
  message: string;
  stack: string;
  path: string;
  user_agent: string;
  count: number;
  resolved: boolean;
  first_seen: string;
  last_seen: string;
}

/** SWR keys; also the paths the backend broadcasts on change */
export const ERRORS_KEY = "/api/admin/errors";
export const UNRESOLVED_KEY = "/api/admin/errors/unresolved";

export const errorsAPI = {
  list: async (): Promise<ErrorReport[]> => {
    const { data } = await api.get<{ data?: ErrorReport[] }>(ERRORS_KEY);
    return data.data ?? [];
  },
  unresolved: async (): Promise<number> => {
    const { data } = await api.get<{ unresolved?: number }>(UNRESOLVED_KEY);
    return data.unresolved ?? 0;
  },
  setResolved: async (id: number, resolved: boolean) => {
    await api.put(`${ERRORS_KEY}/${id}/resolved`, { resolved });
  },
  remove: async (id: number) => {
    await api.delete(`${ERRORS_KEY}/${id}`);
  },
  clearResolved: async (): Promise<number> => {
    const { data } = await api.delete<{ deleted?: number }>(ERRORS_KEY);
    return data.deleted ?? 0;
  },
};
