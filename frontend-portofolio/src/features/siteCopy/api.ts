import { api } from "@/lib/axios";

export const siteCopyAPI = {
  /** replaces every edited text; keys left out go back to their default */
  save: async (texts: Record<string, string>) => {
    const { data } = await api.put<{ texts?: Record<string, string> }>(
      "/api/admin/site-copy",
      { texts },
    );
    return data.texts ?? {};
  },
};
