/**
 * Month-precision dates (experiences). New records are stored as the 1st of
 * the month 00:00 UTC; older ones were saved at local midnight in UTC+7
 * (e.g. Jan 2024 → 2023-12-31T17:00Z). Shifting by +12 h before reading the
 * UTC month resolves both to the intended month in every time zone.
 */
const HALF_DAY = 12 * 3600 * 1000;

export function monthOf(iso?: string | null): Date | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : new Date(t + HALF_DAY);
}

/** the intended { year, month (0-11) } of a stored month date */
export function monthParts(iso?: string | null) {
  const d = monthOf(iso);
  return d ? { year: d.getUTCFullYear(), month: d.getUTCMonth() } : null;
}
