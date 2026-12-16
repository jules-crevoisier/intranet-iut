/** Utilitaires de fuseau horaire (sans dépendance) : tout le module raisonne en heure locale de l'établissement. */

export const DEFAULT_TZ = "Europe/Paris";

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 1 (lundi) à 7 (dimanche). */
  weekday: number;
  /** Minutes depuis minuit. */
  minutes: number;
  /** AAAA-MM-JJ. */
  dateKey: string;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
    formatters.set(tz, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function zonedParts(date: Date, tz: string = DEFAULT_TZ): ZonedParts {
  const parts: Record<string, string> = {};
  for (const p of formatter(tz).formatToParts(date)) parts[p.type] = p.value;
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: WEEKDAYS[parts.weekday ?? "Mon"] ?? 1,
    minutes: hour * 60 + minute,
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

/** Instant UTC correspondant à une date et une heure locales (minutes depuis minuit). */
export function zonedToUtc(year: number, month: number, day: number, minutes: number, tz: string = DEFAULT_TZ): Date {
  const naive = Date.UTC(year, month - 1, day, 0, minutes, 0, 0);
  let guess = naive;
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(new Date(guess), tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0, 0);
    const diff = asUtc - naive;
    if (diff === 0) break;
    guess -= diff;
  }
  return new Date(guess);
}

/** Instant UTC depuis une clé AAAA-MM-JJ et des minutes locales. */
export function dateKeyToUtc(dateKey: string, minutes: number, tz: string = DEFAULT_TZ): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return zonedToUtc(y ?? 1970, m ?? 1, d ?? 1, minutes, tz);
}

/** Ajoute des jours calendaires à une clé AAAA-MM-JJ. */
export function addDaysKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const t = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

export function minutesLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** « jeudi 14 janvier à 9 h » (sans l'année si c'est l'année de référence). */
export function formatDateTime(date: Date, tz: string = DEFAULT_TZ, withYear = false): string {
  const day = new Intl.DateTimeFormat("fr-FR", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(date);
  return `${day} à ${minutesLabel(zonedParts(date, tz).minutes)}`;
}

export function formatDay(date: Date, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(date);
}

export function formatDayFromKey(dateKey: string, tz: string = DEFAULT_TZ): string {
  return formatDay(dateKeyToUtc(dateKey, 12 * 60, tz), tz);
}

/** « 48 h » ou « 2 jours » : durée lisible. */
export function formatDuration(hours: number): string {
  if (hours >= 24 && hours % 24 === 0) {
    const d = hours / 24;
    return d === 1 ? "1 jour" : `${d} jours`;
  }
  if (hours >= 1 && Number.isInteger(hours)) return `${hours} h`;
  const totalMin = Math.round(hours * 60);
  return `${Math.floor(totalMin / 60)} h ${String(totalMin % 60).padStart(2, "0")}`;
}

/** Délai en heures jusqu'à 48 h (« 24 h »), en jours au-delà. */
export function formatNotice(hours: number): string {
  return hours < 48 ? `${hours} h` : formatDuration(hours);
}
