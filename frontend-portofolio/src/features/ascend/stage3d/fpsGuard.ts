/**
 * Watches the frame rate of the 3D stage; trips (for good) when the average over a window falls below the
 * floor, so the page can go back to the cheaper 2D planets. Long frames (tab switches) are ignored.
 */
export class FpsGuard {
  private time = 0;
  private frames = 0;
  private tripped = false;
  constructor(
    private minFps = 45,
    private windowS = 3,
  ) {}

  /** feed one frame's duration (s); true = too slow */
  frame(dt: number): boolean {
    if (this.tripped) return true;
    if (dt > 0.25 || dt <= 0) return false;
    this.time += dt;
    this.frames++;
    if (this.time >= this.windowS) {
      if (this.frames / this.time < this.minFps) this.tripped = true;
      this.time = this.frames = 0;
    }
    return this.tripped;
  }
}
