export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) =>
  Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** smoothstep */
export const sm = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** ease-out cubic */
export const ease = (t: number) => 1 - Math.pow(1 - t, 3);
export const prefersReducedMotion = () =>
  typeof matchMedia !== "undefined" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;
