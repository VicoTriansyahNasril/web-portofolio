/** The "next scene" pill at the bottom of the home page: label, step counter, progress bar and hold state. */
import { HOLD_MS, type CinematicScroll } from "./cinematicScroll";

export interface NextHintDom {
  root: HTMLElement;
  text: HTMLElement;
  bar: HTMLElement;
  num: HTMLElement;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export class NextHint {
  /** scene labels in stop order: hero, overview, one per project, landing */
  private labels: string[];
  constructor(
    private dom: NextHintDom,
    projectTitles: string[],
  ) {
    this.labels = ["Pembuka", "Tata surya", ...projectTitles, "Pendaratan"];
  }

  update(stops: number[], vh: number, scroll: CinematicScroll) {
    const { root, text, bar, num } = this.dom,
      ctl = scroll.ctl,
      n = stops.length;
    const on = scrollY > vh * 0.2 && scrollY < stops[n - 1] + vh * 0.15;
    root.classList.toggle("on", on);
    if (!on) return;
    // nearest scene stop
    const i = stops.reduce(
      (b, v, k) =>
        Math.abs(v - scrollY) < Math.abs(stops[b] - scrollY) ? k : b,
      0,
    );
    root.classList.toggle("busy", ctl.active && Math.abs(ctl.v) > 20);
    const hl = ctl.holdUntil - performance.now();
    root.classList.toggle("hold", hl > 0);
    root.style.setProperty("--hold", String(hl > 0 ? 1 - hl / HOLD_MS : 0));
    num.textContent = `${pad2(i + 1)} / ${pad2(n)}`;
    bar.style.setProperty("--w", ((i + 1) / n) * 100 + "%");
    text.textContent =
      i < n - 1
        ? "BERIKUTNYA · " + this.labels[i + 1].toUpperCase()
        : "LANJUT KE TENTANG SAYA";
  }
}
