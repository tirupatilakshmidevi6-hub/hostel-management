// Formatting helpers used across the app.
// Dates use the current language (English: "03 Dec 2026", Telugu: "03 డిసెం 2026").
// Numbers and ₹ amounts always use normal digits with Indian grouping (₹8,500).
import i18n, { dateLocale } from '../i18n';

const t = (key, options) => i18n.t(key, options);

// Month / weekday names from Intl for the current language
function monthName(monthIndex, style) {
  return new Intl.DateTimeFormat(dateLocale(), { month: style, numberingSystem: 'latn' }).format(
    new Date(2000, monthIndex, 1)
  );
}

function weekdayName(date) {
  return new Intl.DateTimeFormat(dateLocale(), { weekday: 'long' }).format(date);
}

// 12000 -> "₹12,000", 4500.5 -> "₹4,500.50" (Indian grouping, paise only when present)
export function formatINR(value) {
  const n = Number(value) || 0;
  const digits = Number.isInteger(n) ? 0 : 2;
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: 2 });
}

// Plain number with Indian grouping: 12000 -> "12,000"
export function formatNumber(value) {
  return (Number(value) || 0).toLocaleString('en-IN');
}

// "2026-12-03" or a timestamp -> { y, m, d } (timestamps use local time)
function dateParts(value) {
  const text = String(value);
  if (text.length > 10) {
    const date = new Date(text);
    if (!isNaN(date)) return { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() };
  }
  const [y, m, d] = text.slice(0, 10).split('-').map(Number);
  return { y, m, d };
}

// "2026-12-03" -> "03 Dec 2026"
export function formatDate(value) {
  if (!value) return '-';
  const { y, m, d } = dateParts(value);
  return `${String(d).padStart(2, '0')} ${monthName(m - 1, 'short')} ${y}`;
}

// "2026-12-03" -> "03 Dec"
export function formatShortDate(value) {
  if (!value) return '-';
  const { m, d } = dateParts(value);
  return `${String(d).padStart(2, '0')} ${monthName(m - 1, 'short')}`;
}

// Time since a moment, in the app language: "just now", "5 minutes ago", "2 hours ago",
// "yesterday", "3 days ago" / "2 గంటల క్రితం". Older than 4 weeks: "03 Dec 2026".
export function formatTimeAgo(value, now = new Date()) {
  if (!value) return '';
  const date = new Date(value);
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return t('notifications.justNow');
  const units = [
    ['minute', 60, 3600],
    ['hour', 3600, 86400],
    ['day', 86400, 604800],
    ['week', 604800, 2419200],
  ];
  const unit = units.find(([, , limit]) => abs < limit);
  if (!unit) {
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return formatDate(iso);
  }
  const rtf = new Intl.RelativeTimeFormat(dateLocale(), { numeric: 'auto' });
  return rtf.format(Math.round(seconds / unit[1]), unit[0]);
}

// "2026-12" -> "December 2026"
export function formatMonth(value) {
  if (!value) return '-';
  const [y, m] = value.split('-');
  return `${monthName(Number(m) - 1, 'long')} ${y}`;
}

// "2026-12" -> "Dec 2026"
export function formatMonthShort(value) {
  if (!value) return '-';
  const [y, m] = value.split('-');
  return `${monthName(Number(m) - 1, 'short')} ${y}`;
}

// ("2026-12", -1) -> "2026-11"
export function addMonths(month, count) {
  const [y, m] = month.split('-').map(Number);
  const date = new Date(y, m - 1 + count, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// Today's date as "YYYY-MM-DD" (local time, for date inputs)
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Current month as "YYYY-MM"
export function currentMonth() {
  return todayISO().slice(0, 7);
}

// How long since a date: "Today", "12 days", "2 months", "1 year 3 months"
export function durationSince(value, until = new Date()) {
  if (!value) return '';
  const { y, m, d } = dateParts(value);
  const start = new Date(y, m - 1, d);
  const end = new Date(until.getFullYear(), until.getMonth(), until.getDate());
  if (end <= start) return t('common.duration.today');

  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  if (end.getDate() < start.getDate()) months -= 1;
  if (months < 1) {
    const days = Math.round((end - start) / 86400000);
    return t('common.duration.days', { count: days });
  }
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [];
  if (years) parts.push(t('common.duration.years', { count: years }));
  if (rest) parts.push(t('common.duration.months', { count: rest }));
  return parts.join(' ');
}

// "2026-12" -> "Dec" (chart labels)
export function formatMonthName(value) {
  if (!value) return '-';
  return monthName(Number(value.split('-')[1]) - 1, 'short');
}

// "Saturday, 19 December 2026"
export function formatLongDate(date = new Date()) {
  return `${weekdayName(date)}, ${date.getDate()} ${monthName(date.getMonth(), 'long')} ${date.getFullYear()}`;
}

// Short amounts for chart axes: 1250000 -> "₹12.5L", 135000 -> "₹1.35L", 60000 -> "₹60K", 800 -> "₹800"
export function formatCompactINR(value) {
  const n = Number(value) || 0;
  const short = (x, places) => String(Math.round(x * 10 ** places) / 10 ** places);
  if (n >= 100000) return `₹${short(n / 100000, 2)}L`;
  if (n >= 1000) return `₹${short(n / 1000, 1)}K`;
  return `₹${Math.round(n)}`;
}

// 'YYYY-MM' check (for ?month= in the address bar)
export function isMonth(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ''));
}

// Payment status order for sorting: pending first, then partial, then paid
export const PAYMENT_ORDER = { pending: 0, partial: 1, paid: 2 };

// Percentage (0-100), safe when total is 0
export function percent(part, total) {
  if (!total) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

// A hostel's contents, e.g. "6 rooms, 18 residents and 40 payments" (used in delete warnings)
export function hostelContents(hostel) {
  return t('admin.hostelContents', {
    rooms: t('admin.count.rooms', { count: hostel.rooms }),
    residents: t('admin.count.residents', { count: hostel.residents }),
    payments: t('admin.count.payments', { count: hostel.payments }),
  });
}
