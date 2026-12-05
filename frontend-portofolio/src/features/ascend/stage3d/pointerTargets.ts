/**
 * Which elements keep the pointer for themselves, so a click or drag on them never turns the planet behind
 * them: page controls, the project panels and nav, and overlays drawn above the page (intro, lightbox,
 * dialogs). One list for the scene, FocusStage and the inspect controller.
 */
const CONTROLS = "a,button,input,textarea,select,label,[role=button]";
const OVERLAYS = '.intro,[role=dialog],[aria-modal="true"],[data-overlay]';
const PAGE_UI = "[data-panel],.nav";

const closestTo = (target: EventTarget | null, sel: string) =>
  target instanceof Element && !!target.closest(sel);

/** a link, button or form control (it does its own job on click) */
export const isControl = (target: EventTarget | null) =>
  closestTo(target, CONTROLS);

/** anything that owns the pointer instead of the planet under it */
export const ownsPointer = (target: EventTarget | null) =>
  closestTo(target, `${CONTROLS},${OVERLAYS},${PAGE_UI}`);
