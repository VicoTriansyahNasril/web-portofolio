import { api } from "@/lib/axios";

export type EmailStatus = "pending" | "sent" | "failed" | "off";

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  message: string;
  read: boolean;
  email_status: EmailStatus;
  created_at: string;
}

/** SWR keys; also the paths the backend broadcasts when messages change */
export const INBOX_KEY = "/api/admin/messages";
export const UNREAD_KEY = "/api/admin/messages/unread";

export const inboxAPI = {
  list: async (): Promise<ContactMessage[]> => {
    const { data } = await api.get<{ data?: ContactMessage[] }>(INBOX_KEY);
    return data.data ?? [];
  },
  unread: async (): Promise<number> => {
    const { data } = await api.get<{ unread?: number }>(UNREAD_KEY);
    return data.unread ?? 0;
  },
  setRead: async (id: number, read: boolean) => {
    await api.put(`/api/admin/messages/${id}/read`, { read });
  },
  remove: async (id: number) => {
    await api.delete(`/api/admin/messages/${id}`);
  },
};

/** mailto link that answers a message, quoting it */
export function replyLink(m: ContactMessage) {
  const quoted = m.message
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
  const body = `\n\n---\n${m.name} menulis:\n${quoted}`;
  return `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(
    "Re: pesan Anda di portofolio",
  )}&body=${encodeURIComponent(body)}`;
}
