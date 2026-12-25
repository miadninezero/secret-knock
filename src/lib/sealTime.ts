/** New Year 2027, 00:00 UTC — the default seal time for links that never set a custom timer. */
export const DEFAULT_UNLOCK_MS = Date.UTC(2027, 0, 1, 0, 0, 0);

/** Hard sanity bounds for a reader-chosen timer (guards against typos like year 9999). */
export const MAX_UNLOCK_AHEAD_MS = 1000 * 60 * 60 * 24 * 365 * 10;

const DAY_MS = 1000 * 60 * 60 * 24;

function parts(ms: number, timeZone?: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(new Date(ms))) out[p.type] = p.value;
  return out;
}

/** "01 Jan 2027, 00:00" in the reader's own timezone. */
export function formatLocalDateTime(ms: number): string {
  const p = parts(ms);
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

/** "01 Jan 2027, 00:00 UTC" — unambiguous across timezones. */
export function formatUtcDateTime(ms: number): string {
  const p = parts(ms, 'UTC');
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} UTC`;
}

/** Short form for cards and receipts: "01 Jan 2027". */
export function formatDateOnly(ms: number): string {
  const p = parts(ms);
  return `${p.day} ${p.month} ${p.year}`;
}

/** Local timezone label such as "UTC+05:30", for the timer editor. */
export function localTimezoneLabel(ms: number = Date.now()): string {
  const offsetMin = -new Date(ms).getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${h}:${m}`;
}

/** ms → value for <input type="datetime-local"> in local time. */
export function toDateTimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

/** value of <input type="datetime-local"> (local time) → epoch ms, or null if unparseable. */
export function fromDateTimeLocalValue(value: string): number | null {
  if (!value) return null;
  const parsed = new Date(value);
  const ms = parsed.getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** "3d 04h", "17h 42m", "08m 12s", "0s" — coarse remaining-time label. */
export function formatRemaining(ms: number): string {
  const diff = Math.max(0, ms);
  if (diff <= 0) return '0s';
  if (diff >= DAY_MS) {
    const d = Math.floor(diff / DAY_MS);
    const h = Math.floor((diff % DAY_MS) / 3600000);
    return `${d}d ${String(h).padStart(2, '0')}h`;
  }
  if (diff >= 3600000) {
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  if (diff >= 60000) {
    const m = Math.floor(diff / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }
  return `${Math.floor(diff / 1000)}s`;
}
