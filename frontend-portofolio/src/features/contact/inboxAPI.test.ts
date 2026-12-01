import { describe, expect, it } from "vitest";
import { replyLink, type ContactMessage } from "./inboxAPI";

const msg: ContactMessage = {
  id: 1,
  name: "Budi",
  email: "budi+kerja@example.com",
  message: "Halo,\napa kabar? & salam",
  read: false,
  email_status: "sent",
  created_at: "2026-12-01T10:00:00Z",
};

describe("replyLink", () => {
  it("addresses the sender and quotes the message, fully encoded", () => {
    const link = replyLink(msg);
    expect(link.startsWith("mailto:budi%2Bkerja%40example.com?subject=")).toBe(
      true,
    );
    const body = new URL(link).searchParams.get("body") ?? "";
    expect(body).toContain("Budi menulis:\n> Halo,\n> apa kabar? & salam");
  });
});
