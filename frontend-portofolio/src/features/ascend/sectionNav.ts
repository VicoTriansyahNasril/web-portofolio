/** Tiny bus so the nav (in the layout) can ask the home page to fly to a section. */
export type SectionId =
  | "home"
  | "projects"
  | "about"
  | "skills"
  | "achievements"
  | "testimonials"
  | "contact";

const EVT = "asc:goto";
export function requestSection(id: SectionId) {
  dispatchEvent(new CustomEvent<SectionId>(EVT, { detail: id }));
}
export function onSectionRequest(fn: (id: SectionId) => void) {
  const h = (e: Event) => fn((e as CustomEvent<SectionId>).detail);
  addEventListener(EVT, h);
  return () => removeEventListener(EVT, h);
}
/** smooth scroll to a static section, leaving room for the fixed nav */
export function scrollToElement(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  scrollTo({
    top: el.getBoundingClientRect().top + scrollY - 40,
    behavior: "smooth",
  });
}
