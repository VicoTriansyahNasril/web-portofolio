/**
 * The small formatting allowed in site texts: `*accent*` renders as the
 * italic highlight used in titles, `**bold**` as bold, and a new line breaks
 * a title. Everything else is plain text (no HTML is ever interpreted).
 */
import { Fragment } from "react";
import { copyLines, parseInline } from "./parse";

/** one line of a site text, with its accents */
export function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((r, i) =>
        r.t === "i" ? (
          <i key={i}>{r.s}</i>
        ) : r.t === "b" ? (
          <b key={i}>{r.s}</b>
        ) : (
          <Fragment key={i}>{r.s}</Fragment>
        ),
      )}
    </>
  );
}

/** a site text whose new lines become <br /> */
export function Lines({ text }: { text: string }) {
  const lines = copyLines(text);
  return (
    <>
      {lines.map((l, i) => (
        <Fragment key={i}>
          <Inline text={l} />
          {i < lines.length - 1 && <br />}
        </Fragment>
      ))}
    </>
  );
}
