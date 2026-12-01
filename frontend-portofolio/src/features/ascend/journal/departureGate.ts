/**
 * Keeps the journal page on the hero until the van has actually driven off:
 * the departure plays at a capped pace, so a fast scroll would otherwise
 * reach the list while the camp is still being packed.
 *
 * Returns the scroll position to hold the page at, or null to let it go.
 */
export function holdAt(o: {
  scrollY: number;
  /** scroll position where the pinned hero stretch ends */
  pinEnd: number;
  /** departure progress as currently drawn (0 … 1) */
  shown: number;
}) {
  if (o.pinEnd <= 0) return null;
  if (o.shown >= 0.995) return null;
  return o.scrollY > o.pinEnd ? o.pinEnd : null;
}

/**
 * Height to cut the page root down to while the van is still leaving, so the
 * browser itself can't scroll past the end of the pinned hero. A fast flick
 * (wheel momentum, touch fling, scrollbar drag) then simply stops there:
 * nothing overshoots, so nothing has to be pulled back with a visible bounce.
 *
 * Returns null to let the page run its full length.
 */
export function holdHeight(o: {
  /** scroll position where the pinned hero stretch ends */
  pinEnd: number;
  /** viewport height */
  viewport: number;
  /** document offset of the element being cut */
  rootTop: number;
  /** departure progress as currently drawn (0 … 1) */
  shown: number;
}) {
  if (o.pinEnd <= 0) return null;
  if (o.shown >= 0.995) return null;
  return Math.ceil(o.pinEnd + o.viewport - o.rootTop);
}

/** keys that move the page down */
export const DOWN_KEYS = new Set([" ", "PageDown", "ArrowDown", "End"]);
