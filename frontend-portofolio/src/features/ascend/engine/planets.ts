/**
 * Planet drawing for the 2D scene: realistic solar-system bodies (see realPlanets.ts).
 * Textures load in the background; until they arrive a shaded disk in the body's colour is drawn.
 * The admin world picker still uses the engraved "atlas" worlds (atlasPlanets.ts).
 */
import {
  BODY_KEYS,
  DEFAULT_LIGHT,
  drawRealPlanet,
  drawRealSun,
  prepareRealPlanets,
  realPlanetsReady,
  type BodyKey,
} from "./realPlanets";

export function acquireWorlds(): Promise<void> {
  return prepareRealPlanets(BODY_KEYS);
}
export function releaseWorlds() {}
export const worldsReady = () => realPlanetsReady(BODY_KEYS);

export function drawPlanet(
  ctx: CanvasRenderingContext2D,
  key: BodyKey,
  x: number,
  y: number,
  r: number,
  t: number,
  light: readonly [number, number, number] = DEFAULT_LIGHT,
) {
  drawRealPlanet(ctx, key, x, y, r, t, light);
}

export function drawSun(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sr: number,
  alpha = 1,
  t = performance.now() / 1000,
) {
  drawRealSun(ctx, x, y, sr, t, alpha);
}
