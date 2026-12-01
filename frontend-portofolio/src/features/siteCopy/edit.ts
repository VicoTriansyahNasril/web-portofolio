/** Admin-side helpers: what the editor shows and what a save stores. */

export type EditableText = { key: string; def: string };

/** the text each field shows: the stored one, else its default */
export function shownTexts(
  stored: Record<string, string>,
  fields: EditableText[],
): Record<string, string> {
  return Object.fromEntries(fields.map((f) => [f.key, stored[f.key] ?? f.def]));
}

/**
 * What to save: every text that differs from its default (a text set back to
 * its default, or emptied, is dropped and the default applies again). Stored
 * keys the editor doesn't know about (e.g. a skill group whose list failed to
 * load) are kept as they are.
 */
export function textsToSave(
  stored: Record<string, string>,
  values: Record<string, string>,
  fields: EditableText[],
): Record<string, string> {
  const known = new Set(fields.map((f) => f.key));
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(stored)) if (!known.has(k)) out[k] = v;
  for (const f of fields) {
    const v = (values[f.key] ?? "").replace(/\r\n/g, "\n").trim();
    if (v && v !== f.def.trim()) out[f.key] = v;
  }
  return out;
}
