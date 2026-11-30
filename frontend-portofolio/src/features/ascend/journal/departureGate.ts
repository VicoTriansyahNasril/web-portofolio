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

/** keys that move the page down */
export const DOWN_KEYS = new Set([" ", "PageDown", "ArrowDown", "End"]);
