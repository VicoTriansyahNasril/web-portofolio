/**
 * Page scroll lock used while a planet is being inspected: wheel, touch scrolling and scroll keys are
 * cancelled, and the scrollbar / resizes cannot move the page away from where it was locked.
 * Locks stack; the page unlocks when every holder released (or on unlockAll, e.g. when leaving the page).
 */
const SCROLL_KEYS = new Set([
  " ",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  "ArrowUp",
  "ArrowDown",
]);

let holders = 0;
let y = 0;
/** bumped by unlockAll so release functions handed out before it do nothing */
let generation = 0;

const cancel = (e: Event) => {
  if (e.cancelable) e.preventDefault();
};
const onKey = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  if (t?.closest?.("input,textarea,select,[contenteditable]")) return;
  if (SCROLL_KEYS.has(e.key)) e.preventDefault();
};
const hold = () => {
  if (scrollY !== y) scrollTo(0, y);
};
const opts = { capture: true, passive: false } as const;

function attach() {
  y = scrollY;
  addEventListener("wheel", cancel, opts);
  addEventListener("touchmove", cancel, opts);
  addEventListener("keydown", onKey, opts);
  addEventListener("scroll", hold, true);
  addEventListener("resize", hold);
}
function detach() {
  removeEventListener("wheel", cancel, opts);
  removeEventListener("touchmove", cancel, opts);
  removeEventListener("keydown", onKey, opts);
  removeEventListener("scroll", hold, true);
  removeEventListener("resize", hold);
}

/** lock the page scroll; returns the release function (safe to call twice) */
export function lockScroll(): () => void {
  if (holders++ === 0) attach();
  const gen = generation;
  let released = false;
  return () => {
    if (released || gen !== generation || holders === 0) return;
    released = true;
    if (--holders === 0) detach();
  };
}

export const isScrollLocked = () => holders > 0;

export function unlockAll() {
  if (holders > 0) detach();
  holders = 0;
  generation++;
}
