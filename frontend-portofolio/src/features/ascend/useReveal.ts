import { useEffect, type RefObject } from "react";
import { prefersReducedMotion } from "./engine/math";

/** fade/slide-in for every `.reveal` element under root once it enters the viewport */
export function useReveal(
  root: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  useEffect(() => {
    const el = root.current;
    if (!enabled || !el) return;
    const targets = [...el.querySelectorAll<HTMLElement>(".reveal")];
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      targets.forEach((t) => t.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.12 },
    );
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  });
}
