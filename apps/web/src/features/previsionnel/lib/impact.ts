import { fmtMinutes } from "./labels";

/** Grille horaire du département : créneaux d'une journée (minutes depuis minuit) et jours d'enseignement (1 = lundi). */
export interface GridSlot {
  label: string;
  start: number;
  end: number;
}
export interface Grid {
  slots: GridSlot[];
  days: number[];
}

export const DEFAULT_GRID: Grid = {
  slots: [
    { label: "M1", start: 480, end: 570 },
    { label: "M2", start: 585, end: 675 },
    { label: "M3", start: 690, end: 780 },
    { label: "A1", start: 840, end: 930 },
    { label: "A2", start: 945, end: 1035 },
  ],
  days: [1, 2, 3, 4, 5],
};

/** Lit le réglage « timeSlots » (tolérant) ; retombe sur la grille par défaut. */
export function parseGrid(raw: unknown): Grid {
  if (!Array.isArray(raw)) return DEFAULT_GRID;
  const slots: GridSlot[] = [];
  for (const s of raw) {
    if (s && typeof s === "object") {
      const o = s as Record<string, unknown>;
      const start = Number(o.start);
      const end = Number(o.end);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) slots.push({ label: String(o.label ?? ""), start, end });
    }
  }
  slots.sort((a, b) => a.start - b.start);
  return slots.length ? { slots, days: DEFAULT_GRID.days } : DEFAULT_GRID;
}

export interface ImpactConstraint {
  kind: string;
  recurrence: string;
  weekdays: number[];
  startMinute: number | null;
  endMinute: number | null;
  value: number | null;
  startsOn: Date | null;
  endsOn: Date | null;
}

export interface CourseLoad {
  courseId: string;
  code: string;
  title: string;
  /** Séances à placer pour cet enseignant sur la période. */
  sessions: number;
  /** Détail par type de séance, pour une contrainte restreinte à un type de séance. */
  byKind?: Partial<Record<"CM" | "TD" | "TP" | "PTUT", number>>;
}

export interface Thresholds {
  /** Mode à deux niveaux : sinon aucun seuil ne s'applique. */
  twoLevels: boolean;
  seuilHeures: number;
  seuilPourcent: number;
  seuilJoursEntiers: number;
}

export type Risk = "FAIBLE" | "MOYEN" | "ELEVE";
export const RISK_LABEL: Record<Risk, string> = { FAIBLE: "Faible", MOYEN: "Moyen", ELEVE: "Élevé" };

export interface ImpactResult {
  /** Faux pour un type de contrainte dont l'effet n'est pas calculable. */
  computable: boolean;
  slotsLostPerWeek: number;
  slotsLostTotal: number;
  hoursLostPerWeek: number;
  hoursLostTotal: number;
  /** Part des créneaux possibles de l'enseignant retirés, en pourcentage. */
  percent: number;
  fullDays: number;
  sessionsAffected: number;
  courses: { courseId: string; code: string; title: string; expectedSessions: number }[];
  risk: Risk;
  riskReasons: string[];
  overThreshold: boolean;
  thresholdReasons: string[];
  summary: string;
}

const cellKey = (day: number, slot: number) => `${day}-${slot}`;
const dayMs = 86_400_000;

function overlaps(a0: number, a1: number, b0: number, b1: number) {
  return a0 < b1 && b0 < a1;
}

interface Blocked {
  cells: Set<string>;
  /** Pertes hebdomadaires qui ne se rattachent pas à un créneau précis (plafonds de jours). */
  abstractSlots: number;
  abstractFullDays: number;
}

/** Créneaux de la semaine type retirés par une contrainte. */
export function blockedCells(c: ImpactConstraint, grid: Grid): Blocked {
  const cells = new Set<string>();
  const days = c.weekdays.length ? c.weekdays.filter((d) => grid.days.includes(d)) : grid.days;
  const out: Blocked = { cells, abstractSlots: 0, abstractFullDays: 0 };
  const add = (day: number, i: number) => cells.add(cellKey(day, i));

  switch (c.kind) {
    case "INDISPONIBILITE":
    case "AUTRE": {
      if (c.kind === "AUTRE" && c.startMinute == null && c.weekdays.length === 0) break;
      for (const d of days)
        grid.slots.forEach((s, i) => {
          if (c.startMinute == null || c.endMinute == null || overlaps(s.start, s.end, c.startMinute, c.endMinute)) add(d, i);
        });
      break;
    }
    case "PAS_DE_COURS_TARDIF": {
      if (c.startMinute == null) break;
      const end = c.endMinute ?? 24 * 60;
      for (const d of days) grid.slots.forEach((s, i) => overlaps(s.start, s.end, c.startMinute!, end) && add(d, i));
      break;
    }
    case "PLAGE_SOUHAITEE": {
      if (c.startMinute == null || c.endMinute == null) break;
      for (const d of days) grid.slots.forEach((s, i) => !overlaps(s.start, s.end, c.startMinute!, c.endMinute!) && add(d, i));
      break;
    }
    case "MAX_HEURES_JOUR": {
      if (c.value == null || c.value <= 0) break;
      let used = 0;
      const allowed = new Set<number>();
      grid.slots.forEach((s, i) => {
        const len = (s.end - s.start) / 60;
        if (used + len <= c.value! + 1e-9) {
          used += len;
          allowed.add(i);
        }
      });
      for (const d of days) grid.slots.forEach((_, i) => !allowed.has(i) && add(d, i));
      break;
    }
    case "MAX_JOURS_SEMAINE":
    case "REGROUPEMENT_JOURS": {
      if (c.value == null || c.value <= 0) break;
      const off = Math.max(0, grid.days.length - Math.floor(c.value));
      out.abstractFullDays = off;
      out.abstractSlots = off * grid.slots.length;
      break;
    }
  }
  return out;
}

function dateKeyDay(d: Date) {
  const day = d.getUTCDay();
  return day === 0 ? 7 : day;
}

/** ISO « année-semaine » approchée : lundi de la semaine en millisecondes. */
function mondayOf(d: Date): number {
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return t - (dateKeyDay(d) - 1) * dayMs;
}

/** Nombre de semaines d'enseignement : au moins un jour ouvré de la période hors évènements bloquants. */
export function countTeachingWeeks(start: Date, end: Date, blocking: { startsOn: Date; endsOn: Date }[] = []): number {
  if (end < start) return 0;
  const ranges = blocking.map((b) => [Date.UTC(b.startsOn.getUTCFullYear(), b.startsOn.getUTCMonth(), b.startsOn.getUTCDate()), Date.UTC(b.endsOn.getUTCFullYear(), b.endsOn.getUTCMonth(), b.endsOn.getUTCDate())] as const);
  const weeks = new Set<number>();
  const first = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  for (let t = first; t <= last; t += dayMs) {
    const dow = new Date(t).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (ranges.some(([a, b]) => t >= a && t <= b)) continue;
    weeks.add(mondayOf(new Date(t)));
  }
  return weeks.size;
}

export interface EstimateInput {
  constraint: ImpactConstraint;
  grid: Grid;
  /** Semaines d'enseignement couvertes par la période de validité de la contrainte. */
  weeks: number;
  /** Semaines d'enseignement de la période entière (dénominateur de la capacité). */
  periodWeeks: number;
  courses: CourseLoad[];
  /** Créneaux hebdomadaires déjà retirés par d'autres contraintes acceptées du même enseignant (clés « jour-créneau »). */
  otherCells?: string[];
  thresholds: Thresholds;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Estime ce qu'une contrainte retire à un enseignant. Calcul déterministe, sans solveur : c'est une estimation. */
export function estimateImpact(input: EstimateInput): ImpactResult {
  const { constraint: c, grid, thresholds } = input;
  const slotsPerDay = grid.slots.length;
  const cellsPerWeek = slotsPerDay * grid.days.length;
  const periodWeeks = Math.max(1, input.periodWeeks);
  const capacityTotal = cellsPerWeek * periodWeeks;
  const avgSlotHours = grid.slots.reduce((s, x) => s + (x.end - x.start) / 60, 0) / Math.max(1, slotsPerDay);
  const blocked = blockedCells(c, grid);
  const hoursOfCells = (cells: Iterable<string>) => {
    let h = 0;
    for (const k of cells) h += slotHours(grid, Number(k.split("-")[1]));
    return h;
  };

  let slotsTotal = 0;
  let hoursTotal = 0;
  let slotsPerWeek = 0;
  let fullDays = 0;
  let hoursPerWeekRef = 0;
  const fullDaysOfCells = (cells: Set<string>) => grid.days.filter((d) => grid.slots.every((_, i) => cells.has(cellKey(d, i)))).length;

  if (c.recurrence === "PONCTUELLE") {
    if (c.startsOn && c.endsOn) {
      const perWeekFull = new Map<number, number>();
      const byDay = new Map<number, string[]>();
      for (const d of grid.days) byDay.set(d, [...blocked.cells].filter((k) => k.startsWith(`${d}-`)));
      for (let t = Date.UTC(c.startsOn.getUTCFullYear(), c.startsOn.getUTCMonth(), c.startsOn.getUTCDate()); t <= Date.UTC(c.endsOn.getUTCFullYear(), c.endsOn.getUTCMonth(), c.endsOn.getUTCDate()); t += dayMs) {
        const dt = new Date(t);
        const cellsOfDay = byDay.get(dateKeyDay(dt));
        if (!cellsOfDay?.length) continue;
        slotsTotal += cellsOfDay.length;
        hoursTotal += hoursOfCells(cellsOfDay);
        if (cellsOfDay.length === slotsPerDay) perWeekFull.set(mondayOf(dt), (perWeekFull.get(mondayOf(dt)) ?? 0) + 1);
      }
      fullDays = Math.max(0, ...perWeekFull.values());
    }
    slotsPerWeek = slotsTotal / periodWeeks;
    hoursPerWeekRef = hoursTotal / periodWeeks;
  } else {
    const parity = c.recurrence === "TOUTES_LES_SEMAINES_PAIRES" || c.recurrence === "TOUTES_LES_SEMAINES_IMPAIRES" ? 0.5 : 1;
    const weeks = Math.min(input.weeks, periodWeeks) * parity;
    const cellsWeek = blocked.cells.size + blocked.abstractSlots;
    const hoursWeek = hoursOfCells(blocked.cells) + blocked.abstractSlots * avgSlotHours;
    slotsTotal = cellsWeek * weeks;
    hoursTotal = hoursWeek * weeks;
    fullDays = fullDaysOfCells(blocked.cells) + blocked.abstractFullDays;
    // Perte de référence pour les seuils : celle d'une semaine où la contrainte s'applique.
    slotsPerWeek = cellsWeek;
    hoursPerWeekRef = hoursWeek;
  }

  const computable = !(c.kind === "AUTRE" && blocked.cells.size === 0 && blocked.abstractSlots === 0);
  const hoursPerWeek = hoursPerWeekRef;
  const percent = capacityTotal ? round1((slotsTotal / capacityTotal) * 100) : 0;

  // Contraintes déjà acceptées : réunion des créneaux pour le calcul de faisabilité.
  const union = new Set<string>([...(input.otherCells ?? []), ...blocked.cells]);
  const availablePerWeek = Math.max(0, cellsPerWeek - union.size - blocked.abstractSlots - (c.recurrence === "PONCTUELLE" ? slotsTotal / periodWeeks : 0));
  const totalSessions = input.courses.reduce((s, x) => s + x.sessions, 0);
  const sessionsPerWeek = totalSessions / periodWeeks;
  const fraction = capacityTotal ? Math.min(1, slotsTotal / capacityTotal) : 0;

  const courses = input.courses
    .map((x) => ({ courseId: x.courseId, code: x.code, title: x.title, expectedSessions: round1(x.sessions * fraction) }))
    .filter((x) => x.expectedSessions >= 0.1)
    .sort((a, b) => b.expectedSessions - a.expectedSessions);
  const sessionsAffected = slotsTotal > 0 ? Math.max(1, Math.round(totalSessions * fraction)) : 0;

  // Risque d'infaisabilité : marge de créneaux par séance et part retirée.
  const riskReasons: string[] = [];
  let risk: Risk = "FAIBLE";
  const bump = (r: Risk) => {
    const order: Risk[] = ["FAIBLE", "MOYEN", "ELEVE"];
    if (order.indexOf(r) > order.indexOf(risk)) risk = r;
  };
  if (percent > 25) { bump("ELEVE"); riskReasons.push(`${fmtPct(percent)} des créneaux possibles sont retirés.`); }
  else if (percent > 10) { bump("MOYEN"); riskReasons.push(`${fmtPct(percent)} des créneaux possibles sont retirés.`); }
  if (sessionsPerWeek > 0) {
    const slack = availablePerWeek / sessionsPerWeek;
    if (slack < 1.5) { bump("ELEVE"); riskReasons.push(`Il ne reste que ${fmtNum(slack)} créneau par séance à placer en moyenne.`); }
    else if (slack < 3) { bump("MOYEN"); riskReasons.push(`Il ne reste que ${fmtNum(slack)} créneaux par séance à placer en moyenne.`); }
  }
  if (union.size > blocked.cells.size && (input.otherCells?.length ?? 0) > 0) riskReasons.push("Cumulé avec ses autres contraintes acceptées.");
  if (!riskReasons.length) riskReasons.push("La marge de créneaux reste confortable.");

  // Seuil du département.
  const thresholdReasons: string[] = [];
  if (thresholds.twoLevels) {
    if (thresholds.seuilHeures > 0 && hoursPerWeek > thresholds.seuilHeures + 1e-9)
      thresholdReasons.push(`${fmtNum(hoursPerWeek)} h retirées par semaine (seuil : ${fmtNum(thresholds.seuilHeures)} h).`);
    if (thresholds.seuilPourcent > 0 && percent > thresholds.seuilPourcent + 1e-9)
      thresholdReasons.push(`${fmtPct(percent)} des créneaux retirés (seuil : ${fmtNum(thresholds.seuilPourcent)} %).`);
    if (thresholds.seuilJoursEntiers > 0 && fullDays >= thresholds.seuilJoursEntiers)
      thresholdReasons.push(`${fullDays} jour${fullDays > 1 ? "s" : ""} entier${fullDays > 1 ? "s" : ""} sans cours (seuil : ${thresholds.seuilJoursEntiers}).`);
  }
  const overThreshold = thresholdReasons.length > 0;

  const result: ImpactResult = {
    computable,
    slotsLostPerWeek: round1(slotsPerWeek),
    slotsLostTotal: round1(slotsTotal),
    hoursLostPerWeek: round1(hoursPerWeek),
    hoursLostTotal: round1(hoursTotal),
    percent,
    fullDays,
    sessionsAffected,
    courses,
    risk,
    riskReasons,
    overThreshold,
    thresholdReasons,
    summary: "",
  };
  result.summary = describeImpact(result);
  return result;
}

function slotHours(grid: Grid, i: number): number {
  const s = grid.slots[i];
  return s ? (s.end - s.start) / 60 : 0;
}

const fmtNum = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const fmtPct = (n: number) => `${fmtNum(n)} %`;

/** Phrase d'impact lue par les lecteurs d'écran (région aria-live). */
export function describeImpact(r: ImpactResult): string {
  if (!r.computable) return "L’impact de cette contrainte ne peut pas être calculé automatiquement ; il sera apprécié lors de l’instruction.";
  if (r.slotsLostTotal === 0) return "Aucun créneau retiré. Risque d’infaisabilité faible.";
  const parts = [
    `${fmtNum(r.slotsLostPerWeek)} créneau${r.slotsLostPerWeek >= 2 ? "x" : ""} retiré${r.slotsLostPerWeek >= 2 ? "s" : ""} par semaine type (${fmtNum(r.hoursLostTotal)} h au total, ${fmtPct(r.percent)} des créneaux possibles)`,
    `environ ${r.sessionsAffected} séance${r.sessionsAffected > 1 ? "s" : ""} à déplacer`,
    `${r.courses.length} matière${r.courses.length > 1 ? "s" : ""} touchée${r.courses.length > 1 ? "s" : ""}`,
    `risque d’infaisabilité ${RISK_LABEL[r.risk].toLowerCase()}`,
  ];
  return `${parts.join(", ")}.${r.overThreshold ? " Cette demande sera instruite par le chef de département." : ""}`;
}

/** Texte de la plage pour l'affichage (utilitaire de test). */
export function slotRangeLabel(s: GridSlot): string {
  return `${s.label} ${fmtMinutes(s.start)}–${fmtMinutes(s.end)}`;
}
