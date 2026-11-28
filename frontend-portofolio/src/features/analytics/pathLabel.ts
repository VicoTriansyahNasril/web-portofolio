/** human label for a tracked path ("/skills" → "Home · Skills") */
export function pathLabel(path: string): string {
  if (!path) return "—";
  const fixed: Record<string, string> = {
    "/": "Home · Hero",
    "/projects": "Home · Project",
    "/about": "Home · About",
    "/skills": "Home · Skills",
    "/contact": "Home · Kontak",
    "/journal": "Journal",
  };
  if (fixed[path]) return fixed[path];
  const [, a, b] = path.split("/");
  if (a === "projects" && b) return `Project · ${decodeURIComponent(b)}`;
  if (a === "journal" && b) return `Journal · ${decodeURIComponent(b)}`;
  return path;
}
