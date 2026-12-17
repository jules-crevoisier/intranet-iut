/**
 * Calculs de dates du module Emploi du temps.
 * Les jours sont des chaînes « AAAA-MM-JJ » (jour calendaire à Paris), les heures des minutes depuis minuit.
 * Aucune dépendance au fuseau de la machine : tout passe par Intl avec le fuseau Europe/Paris.
 */

export const TIMEZONE = "Europe/Paris";

const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Jour calendaire et minute de la journée d'un instant, à Paris. */
export function parisParts(date: Date): { ymd: string; minute: number } {
  const p: Record<string, string> = {};
  for (const part of partsFormat.formatToParts(date)) p[part.type] = part.value;
  return { ymd: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}

export function isValidYmd(value: string | undefined | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Minuit UTC du jour : sert uniquement à l'arithmétique de dates. */
export function ymdToUtc(ymd: string): Date {
  return new Date(`${ymd}T00:00:00Z`);
}

export function addDays(ymd: string, n: number): string {
  return new Date(ymdToUtc(ymd).getTime() + n * 86_400_000).toISOString().slice(0, 10);
}

/** Jour de la semaine : 1 = lundi … 7 = dimanche. */
export function weekdayOf(ymd: string): number {
  const d = ymdToUtc(ymd).getUTCDay();
  return d === 0 ? 7 : d;
}

export function weekStart(ymd: string): string {
  return addDays(ymd, 1 - weekdayOf(ymd));
}

/** Numéro de semaine ISO 8601 (semaine civile) et année ISO. */
export function isoWeek(ymd: string): { year: number; week: number } {
  const d = ymdToUtc(ymd);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return { year: d.getUTCFullYear(), week: Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7) };
}

/** Nombre de semaines entières entre deux lundis (b - a). */
export function weeksBetween(mondayA: string, mondayB: string): number {
  return Math.round((ymdToUtc(mondayB).getTime() - ymdToUtc(mondayA).getTime()) / (7 * 86_400_000));
}

/** Instant correspondant à un jour et une minute de la journée à Paris (gère l'heure d'été). */
export function parisToInstant(ymd: string, minute: number): Date {
  const base = Date.parse(`${ymd}T00:00:00Z`) + minute * 60_000;
  let guess = base;
  for (let i = 0; i < 2; i++) {
    const p = parisParts(new Date(guess));
    const asUtc = Date.parse(`${p.ymd}T00:00:00Z`) + p.minute * 60_000;
    guess -= asUtc - base;
  }
  return new Date(guess);
}

export function parseTime(value: string): number | null {
  const m = /^(\d{1,2})[:h](\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** « 10 h » ou « 10 h 30 ». */
export function formatTime(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** « HH:MM » pour les champs de saisie. */
export function formatClock(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

export function formatRange(startMinute: number, endMinute: number): string {
  return `${formatTime(startMinute)} à ${formatTime(endMinute)}`;
}

const dayLong = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const dayLongYear = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const weekdayName = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long" });
const dayShort = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });

/** « mardi 12 janvier ». */
export function formatDayLong(ymd: string, withYear = false): string {
  return (withYear ? dayLongYear : dayLong).format(ymdToUtc(ymd));
}

export function formatWeekday(ymd: string): string {
  const s = weekdayName.format(ymdToUtc(ymd));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatDayShort(ymd: string): string {
  return dayShort.format(ymdToUtc(ymd));
}

/** Date et heure d'un instant, en toutes lettres, à Paris. */
export function formatInstant(date: Date): string {
  const p = parisParts(date);
  return `${formatDayLong(p.ymd, true)}, ${formatTime(p.minute)}`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}
