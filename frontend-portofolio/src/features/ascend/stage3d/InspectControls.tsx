/**
 * The DOM of the planet inspection, shared by the home page and the project page: the keyboard button kept
 * over the planet, the "Klik untuk memutar" tip and the bar with the close button. FocusStage drives them;
 * the data-* attributes are how the home page's OrbitScene finds them.
 */
import type { InspectRefs } from "./inspectRefs";

export function InspectControls({
  refs,
  label,
}: {
  refs?: InspectRefs;
  /** the planet's project name, for the button label */
  label?: string;
}) {
  return (
    <>
      <button
        ref={refs?.button}
        type="button"
        className="inspect-btn"
        data-inspect
        aria-label={label ? `Putar planet ${label}` : "Putar planet"}
      />
      <div
        ref={refs?.tip}
        className="inspect-tip"
        data-inspect-tip
        aria-hidden="true"
      >
        Klik untuk memutar
      </div>
      <div
        ref={refs?.bar}
        className="inspect-bar"
        data-inspect-bar
        role="status"
      >
        <span className="k-mouse">Seret untuk memutar · Esc untuk keluar</span>
        <span className="k-touch">
          Geser untuk memutar · ketuk ✕ untuk keluar
        </span>
        <button
          ref={refs?.close}
          type="button"
          data-inspect-close
          aria-label="Tutup mode putar"
        >
          ✕
        </button>
      </div>
    </>
  );
}
