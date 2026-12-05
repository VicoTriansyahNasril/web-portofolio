/**
 * Page scroll lock used while a planet is being inspected: wheel, touch scrolling and scroll keys are
 * cancelled, and the scrollbar / resizes cannot move the page away from where it was locked.
 * Each lock is a token; the page is locked while any token is held. unlockAll (e.g. when leaving the page)
 * drops them all, so release functions handed out before it do nothing.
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

const tokens = new Set<symbol>();
let y = 0;

const cancel = (e: Event) => {
  if (e.cancelable) e.preventDefault();
};
const onKey = (e: Event) => {
  const t = e.target instanceof Element ? e.target : null;
  if (t?.closest("input,textarea,select,[contenteditable]")) return;
  if (SCROLL_KEYS.has((e as KeyboardEvent).key)) e.preventDefault();
};
const hold = () => {
  if (scrollY !== y) scrollTo(0, y);
};

const capture = { capture: true, passive: false } as const;
const LISTENERS: Array<
  [string, EventListener, AddEventListenerOptions | boolean]
> = [
  ["wheel", cancel, capture],
  ["touchmove", cancel, capture],
  ["keydown", onKey, capture],
  ["scroll", hold, true],
  ["resize", hold, false],
];

function attach() {
  y = scrollY;
  for (const [type, fn, o] of LISTENERS) addEventListener(type, fn, o);
}
function detach() {
  for (const [type, fn, o] of LISTENERS) removeEventListener(type, fn, o);
}

/** lock the page scroll; returns the release function (safe to call twice) */
export function lockScroll(): () => void {
  const token = Symbol("scroll-lock");
  if (tokens.size === 0) attach();
  tokens.add(token);
  return () => {
    if (tokens.delete(token) && tokens.size === 0) detach();
  };
}

export const isScrollLocked = () => tokens.size > 0;

export function unlockAll() {
  if (tokens.size > 0) detach();
  tokens.clear();
}
