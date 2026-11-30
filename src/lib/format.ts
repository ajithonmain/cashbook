export function formatAmount(n: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
}

export function formatDateHeading(ts: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(ts));
}

export function formatTime(ts: number): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ts));
}

export function dateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** dd/mm/yyyy, as shown in date fields. */
export function formatDateShort(ts: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(ts));
}

// Fixed names: newer ICU data renders September as "Sept", which breaks the column's even width.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "01 Jun 26", or "01 Jun 2026" with a full year, as used in PDF reports. */
export function formatDateReport(ts: number, fullYear = false): string {
  const d = new Date(ts);
  const year = String(d.getFullYear());
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${fullYear ? year : year.slice(-2)}`;
}
