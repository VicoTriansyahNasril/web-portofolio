/** Parsing of the formatting allowed in site texts (see rich.tsx). */

export type Run = { t: "text" | "i" | "b"; s: string };

export function parseInline(src: string): Run[] {
  const out: Run[] = [];
  const re = /\*\*(.+?)\*\*|\*(\S(?:.*?\S)?)\*/g;
  let last = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index > last) out.push({ t: "text", s: src.slice(last, m.index) });
    out.push(m[1] !== undefined ? { t: "b", s: m[1] } : { t: "i", s: m[2] });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: "text", s: src.slice(last) });
  return out;
}

export const copyLines = (text: string) => text.split("\n");
