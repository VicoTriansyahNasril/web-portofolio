import { prefersReducedMotion } from "./math";

let shownThisSession = false;
export const markIntroShown = () => {
  shownThisSession = true;
};
/** the loading intro plays once per SPA session, and never for reduced-motion users */
export const introAlreadyShown = () =>
  shownThisSession || prefersReducedMotion();
