/**
 * Draft preview: an admin opens a public page with `?preview=<id>`; the page
 * then loads that record from the admin API (session cookie, same origin),
 * drafts included, and shows a banner. Visitors without a session get 401.
 */
export function previewId(params: URLSearchParams): number | null {
  const raw = params.get("preview");
  if (!raw || !/^\d{1,9}$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 ? id : null;
}

export const previewHref = (path: string, id: number) =>
  `${path}?preview=${id}`;

/** HTTP status of a failed request (axios error), if any */
export const statusOf = (err: unknown) =>
  (err as { response?: { status?: number } } | undefined)?.response?.status;
