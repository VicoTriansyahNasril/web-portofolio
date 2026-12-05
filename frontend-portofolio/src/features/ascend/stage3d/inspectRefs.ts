/** Refs to the inspect controls (see InspectControls), for pages that drive them through FocusStage. */
import { createRef, useRef, type RefObject } from "react";

export interface InspectRefs {
  button: RefObject<HTMLButtonElement | null>;
  tip: RefObject<HTMLDivElement | null>;
  bar: RefObject<HTMLDivElement | null>;
  close: RefObject<HTMLButtonElement | null>;
}

/** one stable set of refs for the component's lifetime */
export function useInspectRefs(): InspectRefs {
  const refs = useRef<InspectRefs | null>(null);
  refs.current ??= {
    button: createRef(),
    tip: createRef(),
    bar: createRef(),
    close: createRef(),
  };
  return refs.current;
}
