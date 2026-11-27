const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** Indian digit grouping, e.g. 1234567.5 -> "12,34,567.5". Returns an em dash for non-numbers. */
export function formatNumber(value, maximumFractionDigits = 2) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '\u2014';
  return Number(value).toLocaleString('en-IN', { maximumFractionDigits });
}

export function formatRupees(value, maximumFractionDigits = 2) {
  const n = formatNumber(value, maximumFractionDigits);
  return n === '\u2014' ? n : `\u20B9${n}`;
}

/** Compact open-interest style numbers: 1250000 -> "12.5L", 25000000 -> "2.5Cr". */
export function formatCompact(value) {
  if (!Number.isFinite(Number(value))) return '\u2014';
  const n = Number(value);
  const abs = Math.abs(n);
  if (abs >= 1e7) return `${(n / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${(n / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

export function signed(value, digits = 2) {
  if (!Number.isFinite(Number(value))) return '\u2014';
  const n = Number(value);
  return `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;
}

/**
 * NSE timestamps look like "27-Nov-2026 15:30:00" and are in IST (UTC+05:30).
 * Returns a Date, or null if the string can't be parsed.
 */
export function parseNseTimestamp(text) {
  if (typeof text !== 'string') return null;
  const m = text.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const month = MONTHS[m[2].toLowerCase()];
  if (month === undefined) return null;
  const pad = n => String(n).padStart(2, '0');
  const iso = `${m[3]}-${pad(month + 1)}-${pad(m[1])}T${pad(m[4])}:${m[5]}:${m[6]}+05:30`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "5s ago", "3m ago", "2h ago". */
export function timeAgo(date, now = Date.now()) {
  if (!date) return '';
  const seconds = Math.max(0, Math.round((now - date.getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function formatIstTime(date) {
  if (!date) return '\u2014';
  return date.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false });
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
