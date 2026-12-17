// =========================================================
// Formatting for the Umr surfaces — one implementation, so a figure reads the
// same on the Umr page, the Today card, the triage list and settings.
// =========================================================

export function fmtMin(minutes: number): string {
  const m = Math.round(Math.abs(minutes));
  const sign = minutes < 0 ? "−" : "";
  if (m < 60) return `${sign}${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h < 24) return rest ? `${sign}${h}h ${rest}m` : `${sign}${h}h`;
  const d = Math.floor(h / 24);
  const hr = h % 24;
  return hr ? `${sign}${d}d ${hr}h` : `${sign}${d}d`;
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;
