/**
 * Règles de prêt : fonctions pures (aucun accès base, aucune horloge implicite).
 * Toutes les valeurs (durée max, délai, créneaux, limite par type) viennent des LoanRule en base ;
 * ce fichier ne contient aucun chiffre métier propre à un établissement.
 */
import { DEFAULT_TZ, addDaysKey, dateKeyToUtc, formatDateTime, formatDuration, formatNotice, zonedParts } from "./tz";

export interface Window {
  /** Jours de la semaine concernés, 1 (lundi) à 7 (dimanche). */
  weekdays: number[];
  /** Minutes depuis minuit. */
  start: number;
  end: number;
}

export interface CategoryRule {
  categoryId: string;
  categoryName: string;
  maxDurationHours: number;
  minNoticeHours: number;
  windows: Window[];
  /** Nombre maximal d'éléments de cette famille dans un même emprunt. */
  maxItemsPerLoan: number;
  /** Plafond d'éléments d'un même type (même désignation) dans un emprunt ; null = pas de plafond. */
  maxItemsPerType: number | null;
  /** Unité de réservation : demi-journées entières, créneau de retrait ou libre. */
  bookingUnit: BookingUnit;
  requiresValidation: boolean;
}

export type BookingUnit = "DEMI_JOURNEE" | "CRENEAU" | "LIBRE";

export const BOOKING_UNIT_LABELS: Record<BookingUnit, string> = {
  DEMI_JOURNEE: "Par demi-journée",
  CRENEAU: "Par créneau de retrait",
  LIBRE: "Durée libre",
};

/** Type d'un exemplaire : sa désignation sans le numéro d'ordre (« Batterie de rechange n°3 » devient « Batterie de rechange »). */
export function itemType(label: string): string {
  return label.replace(/\s*n°\s*\d+\s*$/i, "").trim() || label;
}

/** Jour fermé au prêt (fermeture, vacances, jour férié), dates AAAA-MM-JJ incluses. */
export interface Closure {
  startsOn: string;
  endsOn: string;
  title: string;
  kind: string;
}

export interface Interval {
  start: Date;
  end: Date;
}

export type ViolationCode =
  | "empty"
  | "order"
  | "past"
  | "closure"
  | "window_start"
  | "window_end"
  | "notice"
  | "duration"
  | "max_items"
  | "max_per_type"
  | "unit"
  | "overdue"
  | "conflict"
  | "unavailable";

export interface Violation {
  code: ViolationCode;
  message: string;
  /** Premier créneau possible quand le problème est un délai ou une fermeture. */
  suggestion?: Date;
}

export const STEP_MINUTES = 30;
const HOUR = 3_600_000;
const SEARCH_DAYS = 60;

/** Lit le JSON `allowedWindows` d'une règle sans jamais lever d'exception. */
export function parseWindows(json: unknown): Window[] {
  if (!Array.isArray(json)) return [];
  const out: Window[] = [];
  for (const raw of json) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const weekdays = Array.isArray(r.weekdays)
      ? r.weekdays.filter((d): d is number => typeof d === "number" && d >= 1 && d <= 7)
      : [];
    const start = typeof r.start === "number" ? r.start : NaN;
    const end = typeof r.end === "number" ? r.end : NaN;
    if (weekdays.length === 0 || !(start >= 0) || !(end > start) || end > 1440) continue;
    out.push({ weekdays, start, end });
  }
  return out;
}

/** Une liste de créneaux vide signifie « aucune restriction horaire ». */
export function isInWindows(date: Date, windows: Window[], tz: string = DEFAULT_TZ): boolean {
  if (windows.length === 0) return true;
  const p = zonedParts(date, tz);
  return windows.some((w) => w.weekdays.includes(p.weekday) && p.minutes >= w.start && p.minutes <= w.end);
}

export function closureAt(date: Date, closures: Closure[], tz: string = DEFAULT_TZ): Closure | undefined {
  const key = zonedParts(date, tz).dateKey;
  return closures.find((c) => c.startsOn <= key && key <= c.endsOn);
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function isFree(busy: Interval[], wanted: Interval): boolean {
  return !busy.some((b) => overlaps(b, wanted));
}

/** Plage occupée par un prêt : un prêt en retard occupe l'objet jusqu'à maintenant. */
export function busyInterval(
  loan: { status: string; plannedStart: Date; plannedEnd: Date; returnedAt?: Date | null },
  now: Date,
): Interval {
  const late = (loan.status === "SORTI" || loan.status === "EN_RETARD") && loan.plannedEnd < now;
  return { start: loan.plannedStart, end: late ? now : loan.plannedEnd };
}

/** Statuts qui occupent un objet. */
export const ACTIVE_STATUSES = ["DEMANDE", "VALIDE", "SORTI", "EN_RETARD"] as const;

/** Un prêt remis dont l'échéance est dépassée est en retard, même si la base n'est pas encore à jour. */
export function effectiveStatus(status: string, plannedEnd: Date, now: Date): string {
  return status === "SORTI" && plannedEnd < now ? "EN_RETARD" : status;
}

function ceilToStep(date: Date): Date {
  const step = STEP_MINUTES * 60_000;
  return new Date(Math.ceil(date.getTime() / step) * step);
}

/** Retrait possible : dans un créneau de chaque famille et hors fermeture. */
function slotAllowed(date: Date, rules: CategoryRule[], closures: Closure[], tz: string, role: "start" | "end" = "start"): boolean {
  if (closureAt(date, closures, tz)) return false;
  return rules.every((r) => isInWindows(date, r.windows, tz) && (r.bookingUnit !== "DEMI_JOURNEE" || onHalfDayBoundary(date, r.windows, role, tz)));
}

/** Réservation par demi-journée : le retrait tombe au début d'une demi-journée, le retour à sa fin. */
export function onHalfDayBoundary(date: Date, windows: Window[], role: "start" | "end", tz: string = DEFAULT_TZ): boolean {
  if (windows.length === 0) return true;
  const p = zonedParts(date, tz);
  return windows.some((w) => w.weekdays.includes(p.weekday) && p.minutes === (role === "start" ? w.start : w.end));
}

/** Premier instant de retrait qui respecte délai, créneaux et fermetures. */
export function firstPossibleStart(
  now: Date,
  rules: CategoryRule[],
  closures: Closure[],
  tz: string = DEFAULT_TZ,
): Date | null {
  const notice = Math.max(0, ...rules.map((r) => r.minNoticeHours));
  let t = ceilToStep(new Date(now.getTime() + notice * HOUR));
  const limit = t.getTime() + SEARCH_DAYS * 24 * HOUR;
  while (t.getTime() <= limit) {
    if (slotAllowed(t, rules, closures, tz)) return t;
    t = new Date(t.getTime() + STEP_MINUTES * 60_000);
  }
  return null;
}

export interface RequestInput {
  start: Date;
  end: Date;
  now: Date;
  /** Règles des familles concernées par l'emprunt. */
  rules: CategoryRule[];
  /** Nombre d'éléments demandés par famille. */
  counts: Record<string, number>;
  /** Nombre d'éléments demandés par famille puis par type (désignation sans numéro d'ordre). */
  typeCounts?: Record<string, Record<string, number>>;
  closures: Closure[];
  tz?: string;
}

/** Contrôle complet d'une demande : durée, délai, créneaux, fermetures, limite par type. */
export function validateRequest(input: RequestInput): Violation[] {
  const { start, end, now, rules, counts, closures } = input;
  const tz = input.tz ?? DEFAULT_TZ;
  const out: Violation[] = [];
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  if (total === 0 || rules.length === 0) {
    out.push({ code: "empty", message: "Choisissez au moins un matériel." });
  }
  if (!(end > start)) {
    out.push({ code: "order", message: "Le retour doit avoir lieu après le retrait." });
    return out;
  }

  const first = rules.length > 0 ? firstPossibleStart(now, rules, closures, tz) : null;

  if (start < now) {
    out.push({
      code: "past",
      message: "Le retrait ne peut pas être dans le passé.",
      ...(first ? { suggestion: first } : {}),
    });
  } else if (rules.length > 0) {
    const notice = Math.max(...rules.map((r) => r.minNoticeHours));
    if (start.getTime() < now.getTime() + notice * HOUR) {
      out.push({
        code: "notice",
        message: first
          ? `Le délai minimum est de ${formatNotice(notice)} : le premier créneau possible est ${formatDateTime(first, tz)}.`
          : `Le délai minimum est de ${formatNotice(notice)}.`,
        ...(first ? { suggestion: first } : {}),
      });
    }
  }

  const startClosure = closureAt(start, closures, tz);
  const endClosure = closureAt(end, closures, tz);
  if (startClosure) {
    out.push({
      code: "closure",
      message: `Retrait impossible : ${startClosure.title} (fermé du ${startClosure.startsOn} au ${startClosure.endsOn}).`,
      ...(first ? { suggestion: first } : {}),
    });
  }
  if (endClosure && endClosure !== startClosure) {
    out.push({
      code: "closure",
      message: `Retour impossible : ${endClosure.title} (fermé du ${endClosure.startsOn} au ${endClosure.endsOn}).`,
    });
  }

  for (const r of rules) {
    if (!isInWindows(start, r.windows, tz)) {
      out.push({ code: "window_start", message: `Retrait hors des horaires de prêt pour « ${r.categoryName} ».` });
    }
    if (!isInWindows(end, r.windows, tz)) {
      out.push({ code: "window_end", message: `Retour hors des horaires de prêt pour « ${r.categoryName} ».` });
    }
  }

  for (const r of rules) {
    if (r.bookingUnit !== "DEMI_JOURNEE") continue;
    if (!onHalfDayBoundary(start, r.windows, "start", tz)) {
      out.push({ code: "unit", message: `« ${r.categoryName} » se réserve par demi-journée : le retrait a lieu au début d’une demi-journée.` });
    }
    if (!onHalfDayBoundary(end, r.windows, "end", tz)) {
      out.push({ code: "unit", message: `« ${r.categoryName} » se réserve par demi-journée : le retour a lieu à la fin d’une demi-journée.` });
    }
  }

  const hours = (end.getTime() - start.getTime()) / HOUR;
  for (const r of rules) {
    if (hours > r.maxDurationHours + 1e-9) {
      out.push({
        code: "duration",
        message: `« ${r.categoryName} » : durée maximale de ${formatDuration(r.maxDurationHours)}, vous demandez ${formatDuration(Math.round(hours * 100) / 100)}.`,
      });
    }
  }

  for (const r of rules) {
    const n = counts[r.categoryId] ?? 0;
    if (n > r.maxItemsPerLoan) {
      out.push({
        code: "max_items",
        message:
          r.maxItemsPerLoan === 1
            ? `« ${r.categoryName} » : un seul élément par emprunt.`
            : `« ${r.categoryName} » : ${r.maxItemsPerLoan} éléments au plus par emprunt, vous en avez choisi ${n}.`,
      });
    }
  }

  for (const r of rules) {
    if (r.maxItemsPerType === null) continue;
    for (const [type, n] of Object.entries(input.typeCounts?.[r.categoryId] ?? {})) {
      if (n > r.maxItemsPerType) {
        out.push({
          code: "max_per_type",
          message:
            r.maxItemsPerType === 1
              ? `« ${r.categoryName} » : un seul « ${type} » par emprunt.`
              : `« ${r.categoryName} » : ${r.maxItemsPerType} « ${type} » au plus par emprunt, vous en avez choisi ${n}.`,
        });
      }
    }
  }

  return dedupe(out);
}

function dedupe(list: Violation[]): Violation[] {
  const seen = new Set<string>();
  return list.filter((v) => {
    if (seen.has(v.message)) return false;
    seen.add(v.message);
    return true;
  });
}

/** Cohérence d'une règle saisie par un gestionnaire (spécification : durée max supérieure au créneau minimal). */
export function checkRuleConsistency(
  rule: Pick<CategoryRule, "maxDurationHours" | "minNoticeHours" | "windows" | "maxItemsPerLoan"> & { maxItemsPerType?: number | null },
): string[] {
  const errors: string[] = [];
  if (rule.maxDurationHours < 1) errors.push("La durée maximale doit être d'au moins 1 h.");
  if (rule.maxDurationHours > 30 * 24) errors.push("La durée maximale ne peut pas dépasser 30 jours.");
  if (rule.minNoticeHours < 0 || rule.minNoticeHours > 14 * 24) errors.push("Le délai minimum doit être compris entre 0 et 14 jours.");
  if (rule.maxItemsPerLoan < 1) errors.push("Au moins un élément par emprunt doit être autorisé.");
  if (rule.maxItemsPerType != null && (rule.maxItemsPerType < 1 || rule.maxItemsPerType > rule.maxItemsPerLoan)) {
    errors.push("Le plafond par type doit être compris entre 1 et le nombre d'éléments par emprunt.");
  }
  if (rule.windows.length === 0) errors.push("Aucun créneau de retrait n'est défini.");
  return errors;
}

export interface SlotSuggestionInput {
  start: Date;
  end: Date;
  now: Date;
  rules: CategoryRule[];
  closures: Closure[];
  /** Plages occupées de chaque élément demandé. */
  busyByItem: Interval[][];
  tz?: string;
  count?: number;
}

/** Les créneaux libres les plus proches pour la même durée (cas du dernier exemplaire pris). */
export function suggestSlots(input: SlotSuggestionInput): Interval[] {
  const tz = input.tz ?? DEFAULT_TZ;
  const count = input.count ?? 2;
  const duration = input.end.getTime() - input.start.getTime();
  if (duration <= 0 || input.rules.length === 0) return [];
  const firstOk = firstPossibleStart(input.now, input.rules, input.closures, tz);
  if (!firstOk) return [];
  let t = ceilToStep(input.start.getTime() > firstOk.getTime() ? input.start : firstOk);
  const limit = t.getTime() + SEARCH_DAYS * 24 * HOUR;
  const found: Interval[] = [];
  while (t.getTime() <= limit && found.length < count) {
    const wanted = { start: t, end: new Date(t.getTime() + duration) };
    const sameAsAsked = wanted.start.getTime() === input.start.getTime();
    const ok =
      !sameAsAsked &&
      slotAllowed(wanted.start, input.rules, input.closures, tz) &&
      slotAllowed(wanted.end, input.rules, input.closures, tz, "end") &&
      input.busyByItem.every((busy) => isFree(busy, wanted));
    if (ok) {
      const last = found[found.length - 1];
      const farEnough =
        !last ||
        zonedParts(last.start, tz).dateKey !== zonedParts(wanted.start, tz).dateKey ||
        wanted.start.getTime() - last.start.getTime() >= 3 * HOUR;
      if (farEnough) found.push(wanted);
    }
    t = new Date(t.getTime() + STEP_MINUTES * 60_000);
  }
  return found;
}

/** Créneaux de retrait d'une journée (pas de 30 min) pour un ensemble de règles, utilisés par les listes d'heures. */
export function dayTimeOptions(
  dateKey: string,
  rules: CategoryRule[],
  closures: Closure[],
  tz: string = DEFAULT_TZ,
  role: "start" | "end" = "start",
  /** « all » : l'heure doit convenir à toutes les familles choisies ; « any » : à au moins une (aucun matériel choisi). */
  mode: "all" | "any" = "all",
): number[] {
  const midday = dateKeyToUtc(dateKey, 12 * 60, tz);
  if (closureAt(midday, closures, tz)) return [];
  const weekday = zonedParts(midday, tz).weekday;
  const out: number[] = [];
  for (let m = 0; m < 1440; m += STEP_MINUTES) {
    const match = (r: CategoryRule) =>
        r.windows.length === 0 ||
        r.windows.some(
          (w) =>
            w.weekdays.includes(weekday) && m >= w.start && m <= w.end && (r.bookingUnit !== "DEMI_JOURNEE" || m === (role === "start" ? w.start : w.end)),
        );
    const ok = mode === "any" ? rules.some(match) : rules.every(match);
    if (ok) out.push(m);
  }
  return out;
}

/** Prochains jours (clés AAAA-MM-JJ) à partir d'une date. */
export function nextDayKeys(fromKey: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDaysKey(fromKey, i));
}

/**
 * Créneaux proposés pour une séance : retrait au plus tard 2 h avant (dans les créneaux autorisés, après le délai minimum),
 * retour au premier créneau autorisé après la séance.
 */
export function suggestAroundSession(opts: {
  sessionStart: Date;
  sessionEnd: Date;
  now: Date;
  rules: CategoryRule[];
  closures: Closure[];
  tz?: string;
}): Interval | null {
  const tz = opts.tz ?? DEFAULT_TZ;
  const earliest = firstPossibleStart(opts.now, opts.rules, opts.closures, tz);
  if (!earliest) return null;
  let start: Date | null = null;
  let t = new Date(Math.floor((opts.sessionStart.getTime() - 2 * HOUR) / (STEP_MINUTES * 60_000)) * STEP_MINUTES * 60_000);
  while (t >= earliest) {
    if (slotAllowed(t, opts.rules, opts.closures, tz)) {
      start = t;
      break;
    }
    t = new Date(t.getTime() - STEP_MINUTES * 60_000);
  }
  if (!start) return null;
  let end = ceilToStep(new Date(opts.sessionEnd.getTime() + 30 * 60_000));
  const limit = end.getTime() + 5 * 24 * HOUR;
  while (end.getTime() <= limit) {
    if (slotAllowed(end, opts.rules, opts.closures, tz, "end")) return { start, end };
    end = new Date(end.getTime() + STEP_MINUTES * 60_000);
  }
  return null;
}

/** Résumé lisible d'une règle de prêt (tout vient de la base). */
export function ruleSummary(
  rule: Pick<CategoryRule, "maxDurationHours" | "minNoticeHours" | "maxItemsPerLoan"> & Partial<Pick<CategoryRule, "maxItemsPerType" | "bookingUnit">>,
): string {
  const items = rule.maxItemsPerLoan === 1 ? "1 élément au plus par emprunt" : `${rule.maxItemsPerLoan} éléments au plus par emprunt`;
  const perType = rule.maxItemsPerType ? ` · ${rule.maxItemsPerType} au plus d’un même type` : "";
  const unit = rule.bookingUnit ? ` · ${BOOKING_UNIT_LABELS[rule.bookingUnit]}` : "";
  return `Durée maximale : ${formatDuration(rule.maxDurationHours)} · Demande ${formatNotice(rule.minNoticeHours)} à l’avance · ${items}${perType}${unit}`;
}

/** Résumé des créneaux de retrait : « du lundi au vendredi, de 9 h à 17 h ». */
export function windowsSummary(windows: Window[]): string {
  if (windows.length === 0) return "Retrait à tout moment";
  const names = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
  const h = (m: number) => (m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);
  return windows
    .map((w) => {
      const days = [...w.weekdays].sort((a, b) => a - b);
      const contiguous = days.every((d, i) => i === 0 || d === days[i - 1]! + 1);
      const label =
        days.length === 1
          ? names[days[0]! - 1]
          : contiguous
            ? `du ${names[days[0]! - 1]} au ${names[days[days.length - 1]! - 1]}`
            : days.map((d) => names[d - 1]).join(", ");
      return `${label}, de ${h(w.start)} à ${h(w.end)}`;
    })
    .join(" ; ");
}

/**
 * Accessoires liés à un appareil : un article d'une famille « compagne » (une batterie, une carte SD) ne part
 * qu'avec au moins un article d'une des familles qu'elle accompagne (une caméra, un micro).
 */
export function companionViolations(
  selectedCategoryIds: string[],
  categories: { id: string; name: string; companionCategoryIds: string[] }[],
): { code: string; message: string }[] {
  const chosen = new Set(selectedCategoryIds);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const out: { code: string; message: string }[] = [];
  for (const id of chosen) {
    const c = byId.get(id);
    if (!c || c.companionCategoryIds.length === 0) continue;
    if (c.companionCategoryIds.some((x) => chosen.has(x))) continue;
    const noms = c.companionCategoryIds.map((x) => byId.get(x)?.name).filter(Boolean) as string[];
    out.push({ code: "companion", message: `« ${c.name} » s’emprunte avec un appareil${noms.length ? ` (${noms.join(", ").toLowerCase()})` : ""} : ajoutez-le à la demande.` });
  }
  return out;
}

/** Règles d'une famille en repères courts, affichés à côté du matériel (« 1 jour au plus », « 24 h à l'avance »). */
export function ruleFacts(rule: Pick<CategoryRule, "maxDurationHours" | "minNoticeHours" | "maxItemsPerLoan" | "requiresValidation"> & Partial<Pick<CategoryRule, "maxItemsPerType">>): string[] {
  return [
    `${formatDuration(rule.maxDurationHours)} au plus`,
    rule.minNoticeHours > 0 ? `demande ${formatNotice(rule.minNoticeHours)} à l’avance` : "sans délai",
    `${rule.maxItemsPerLoan} par emprunt`,
    ...(rule.maxItemsPerType ? [`${rule.maxItemsPerType} du même type`] : []),
    rule.requiresValidation ? "validé par le gestionnaire" : "confirmé tout de suite",
  ];
}
