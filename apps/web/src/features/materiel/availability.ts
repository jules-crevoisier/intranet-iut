/** Disponibilité d'une famille par jour (liste accessible, pas de grille). Fonctions pures. */
import { closureAt, overlaps, type Closure, type Interval, type Window } from "./rules";
import { DEFAULT_TZ, dateKeyToUtc, zonedParts } from "./tz";
import type { Tone } from "./states";

export type DayState = "libre" | "partiel" | "reserve" | "attente" | "ferme" | "vacances" | "ferie" | "hors_horaires" | "panne";

export interface DayAvailability {
  dateKey: string;
  state: DayState;
  /** Nombre d'exemplaires libres sur toute la plage de retrait du jour. */
  free: number;
  total: number;
  note?: string;
}

export interface BusySpan extends Interval {
  /** Demande non encore validée. */
  pending: boolean;
}

export const DAY_STATE_LABELS: Record<DayState, { label: string; tone: Tone }> = {
  libre: { label: "Libre", tone: "success" },
  partiel: { label: "Partiellement libre", tone: "info" },
  reserve: { label: "Réservé", tone: "danger" },
  attente: { label: "En attente de validation", tone: "warning" },
  ferme: { label: "Fermé", tone: "neutral" },
  vacances: { label: "Vacances", tone: "neutral" },
  ferie: { label: "Jour férié", tone: "neutral" },
  hors_horaires: { label: "Pas de retrait ce jour", tone: "neutral" },
  panne: { label: "Indisponible (panne ou maintenance)", tone: "danger" },
};

export function dayAvailability(
  dateKey: string,
  windows: Window[],
  closures: Closure[],
  busyByItem: BusySpan[][],
  tz: string = DEFAULT_TZ,
): DayAvailability {
  const total = busyByItem.length;
  const noon = dateKeyToUtc(dateKey, 12 * 60, tz);
  const closure = closureAt(noon, closures, tz);
  if (closure) {
    const state: DayState = closure.kind === "VACANCES" ? "vacances" : closure.kind === "FERIE" ? "ferie" : "ferme";
    return { dateKey, state, free: 0, total, note: closure.title };
  }
  if (total === 0) return { dateKey, state: "panne", free: 0, total };
  const weekday = zonedParts(noon, tz).weekday;
  const todays = windows.filter((w) => w.weekdays.includes(weekday));
  if (windows.length > 0 && todays.length === 0) return { dateKey, state: "hors_horaires", free: 0, total };
  const from = todays.length > 0 ? Math.min(...todays.map((w) => w.start)) : 0;
  const to = todays.length > 0 ? Math.max(...todays.map((w) => w.end)) : 1440;
  const range: Interval = { start: dateKeyToUtc(dateKey, from, tz), end: dateKeyToUtc(dateKey, to, tz) };
  let free = 0;
  let allPending = true;
  for (const busy of busyByItem) {
    const hits = busy.filter((b) => overlaps(b, range));
    if (hits.length === 0) free++;
    else if (hits.some((h) => !h.pending)) allPending = false;
  }
  if (free === total) return { dateKey, state: "libre", free, total };
  if (free > 0) return { dateKey, state: "partiel", free, total };
  return { dateKey, state: allPending ? "attente" : "reserve", free, total };
}
