import { BRAND_CONFIG } from '@/config/brand';

const EAT_TZ = BRAND_CONFIG.timezone;

export const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Formats an ISO timestamp as a readable date in EAT (Africa/Addis_Ababa).
 */
export function formatEatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: EAT_TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

/**
 * Formats an ISO timestamp as date + time in EAT.
 */
export function formatEatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${new Intl.DateTimeFormat('en-US', {
    timeZone: EAT_TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)} EAT`;
}

/**
 * Formats a lesson's start and end window as `HH:mm–HH:mm EAT`.
 */
export function formatEatTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';

  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: EAT_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${fmt.format(start)}–${fmt.format(end)} EAT`;
}

/**
 * Returns tomorrow's YYYY-MM-DD date string in Africa/Addis_Ababa (UTC+3).
 */
export function getTomorrowEatDateString(): string {
  const eatTomorrow = new Date(Date.now() + 3 * 3_600_000 + 24 * 3_600_000);
  const yyyy = eatTomorrow.getUTCFullYear();
  const mm = String(eatTomorrow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(eatTomorrow.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Builds an explicit EAT (+03:00) ISO timestamp from `YYYY-MM-DD` and `HH:mm`.
 */
export function toEatIsoFromInputs(dateStr: string, timeStr: string): string {
  return `${dateStr}T${timeStr}:00+03:00`;
}

/**
 * Computes signed hours remaining until an ISO timestamp.
 */
export function getHoursUntilStart(startIso: string): number {
  return (new Date(startIso).getTime() - Date.now()) / 3_600_000;
}
